import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
import { parseFile, getFileType, isFileTypeSupported } from "@/utils/fileParser";
import {
  S3ConfigError,
  S3UploadError,
  attachStorageBusinessRef,
  createS3ObjectStorageFromEnv,
  rollbackStoredObject,
  toStorageUri,
  withTempFileFromBuffer,
  type S3ObjectStorage,
  type StoredObject,
} from "@/lib/storage";

// 文件大小限制：50MB
const MAX_FILE_SIZE = 50 * 1024 * 1024;

// 验证文件内容类型（魔数检查）
function validateFileContent(buffer: Buffer, expectedType: string): boolean {
  const magicNumbers: Record<string, number[]> = {
    pdf: [0x25, 0x50, 0x44, 0x46],
    docx: [0x50, 0x4b, 0x03, 0x04],
    xlsx: [0x50, 0x4b, 0x03, 0x04],
    pptx: [0x50, 0x4b, 0x03, 0x04],
    txt: [],
    md: [],
    csv: [],
    json: [],
  };
  const expected = magicNumbers[expectedType];
  if (!expected || expected.length === 0) return true;
  return expected.every((byte, i) => buffer[i] === byte);
}

/**
 * 展示/元数据文件名：去掉路径分隔符与控制字符，保留原始 Unicode 名称。
 * 对象 key 由服务端生成，不再需要为本地文件系统做 ASCII 化处理。
 */
function sanitizeFileName(name: string): string {
  const baseName = (name.split(/[\\/]/).pop() ?? name).trim();
  const cleaned = baseName.replace(/[\u0000-\u001f\u007f]/g, "").replace(/^\.+/, "");
  return cleaned.slice(0, 200) || "未命名文件";
}

/** 把存储类错误映射为 5xx（S3 未配置 503 / S3 写入失败 502 / 其他 500） */
function storageFailureStatus(error: unknown): number {
  if (error instanceof S3ConfigError) return 503;
  if (error instanceof S3UploadError) return 502;
  return 500;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// POST: 上传并解析文档
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const knowledgeBaseId = (formData.get("knowledgeBaseId") as string | null) || undefined;
    const uploadedBy = (formData.get("uploadedBy") as string) || "CEO";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "没有上传文件" }, { status: 400 });
    }

    // 对象存储未配置时直接 503：不允许回退到本地文件（假成功）
    let storage: S3ObjectStorage;
    try {
      storage = createS3ObjectStorageFromEnv();
    } catch (error) {
      console.error("[Documents Upload] 对象存储配置不可用:", errorMessage(error));
      return NextResponse.json(
        { error: "对象存储未配置或不可用", details: errorMessage(error) },
        { status: storageFailureStatus(error) },
      );
    }

    const results: Array<{ success: true; document: unknown }> = [];
    const errors: Array<{ fileName: string; error: string }> = [];
    let failureStatus = 0;

    for (const file of files) {
      const fileName = sanitizeFileName(file.name);
      let stored: StoredObject | null = null;
      try {
        if (file.size > MAX_FILE_SIZE) {
          errors.push({
            fileName,
            error: "文件大小超过限制（最大 " + String(MAX_FILE_SIZE / 1024 / 1024) + "MB）",
          });
          continue;
        }

        if (!isFileTypeSupported(fileName)) {
          errors.push({
            fileName,
            error:
              "不支持的文件类型。支持的类型: " +
              ["pdf", "docx", "xlsx", "txt", "md", "csv", "json", "pptx"].join(", "),
          });
          continue;
        }

        const fileType = getFileType(fileName);
        if (!fileType) {
          errors.push({ fileName, error: "无法识别文件类型" });
          continue;
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        if (!validateFileContent(buffer, fileType)) {
          errors.push({ fileName, error: "文件内容类型与扩展名不匹配" });
          continue;
        }

        // 1. 持久文件写入 S3（业务引用在文档记录落库后回填）
        stored = await storage.uploadObject({
          data: buffer,
          originalName: fileName,
          contentType: file.type || undefined,
          prefix: "documents",
          metadata: { "uploaded-by": uploadedBy },
        });

        // 2. 解析：只在 os.tmpdir() 写临时文件，且 finally 清理
        let content = "";
        let status = "parsing";
        try {
          content = await withTempFileFromBuffer(buffer, fileName, (tempPath) =>
            parseFile(tempPath, fileType),
          );
          status = "analyzed";
        } catch (parseError) {
          console.error("[Documents Upload] 解析文件 " + fileName + " 失败:", parseError);
          status = "failed";
          content = "解析失败: " + errorMessage(parseError);
        }

        // 3. 业务表引用 S3 对象（PostgreSQL 为权威来源，失败必须抛错）
        const document = await documentManager.createDocument({
          fileName,
          filePath: toStorageUri(stored.bucket, stored.key),
          fileType,
          fileSize: buffer.length,
          content,
          status,
          knowledgeBaseId,
          uploadedBy,
          metadata: {
            originalName: file.name,
            parseTime: new Date().toISOString(),
            storageBucket: stored.bucket,
            storageKey: stored.key,
            storageSha256: stored.sha256,
            storageContentType: stored.contentType,
          },
        });

        // 4. storage_objects 回填业务引用；失败则补偿文档记录与对象
        try {
          await attachStorageBusinessRef(stored, "document", document.id);
        } catch (refError) {
          await documentManager.deleteDocument(document.id).catch(() => undefined);
          throw refError;
        }

        stored = null; // 已提交，不再回滚
        results.push({ success: true, document });
      } catch (error) {
        if (stored) {
          await rollbackStoredObject(storage, stored.key);
        }
        console.error("[Documents Upload] 处理文件 " + file.name + " 失败:", error);
        failureStatus = Math.max(failureStatus, storageFailureStatus(error));
        errors.push({ fileName, error: errorMessage(error) });
      }
    }

    // 全部文件都因存储/落库失败时返回 5xx，不再返回 success:true
    if (results.length === 0 && errors.length > 0 && failureStatus > 0) {
      return NextResponse.json(
        { success: false, error: "上传文档失败", data: { uploaded: 0, failed: errors.length, results, errors } },
        { status: failureStatus },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        uploaded: results.length,
        failed: errors.length,
        results,
        errors,
      },
    });
  } catch (error) {
    console.error("[Documents Upload] 上传文档失败:", error);
    return NextResponse.json(
      { error: "上传文档失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}

// GET: 获取文档列表（PostgreSQL 权威）
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const knowledgeBaseId = searchParams.get("knowledgeBaseId");
    const status = searchParams.get("status");

    let documents;
    if (knowledgeBaseId) {
      documents = await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId);
    } else if (status) {
      documents = await documentManager.getDocumentsByStatus(status);
    } else {
      documents = await documentManager.getAllDocuments();
    }

    return NextResponse.json({
      success: true,
      data: documents,
    });
  } catch (error) {
    console.error("[Documents Upload] 获取文档列表失败:", error);
    return NextResponse.json(
      { error: "获取文档列表失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}
