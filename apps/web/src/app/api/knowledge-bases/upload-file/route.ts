import { NextRequest, NextResponse } from "next/server";
import { knowledgeBaseManager, documentManager } from "@/storage/database";
import {
  S3ConfigError,
  S3UploadError,
  attachStorageBusinessRef,
  createS3ObjectStorageFromEnv,
  rollbackStoredObject,
  toStorageUri,
  type StoredObject,
} from "@/lib/storage";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function failureStatusOf(error: unknown): number {
  if (error instanceof S3ConfigError) return 503;
  if (error instanceof S3UploadError) return 502;
  return 500;
}

// 从文件中提取文本内容（文本类型直接解码；其他类型仅返回元数据描述）
function extractTextContent(fileName: string, buffer: Buffer): string {
  const ext = fileName.split(".").pop()?.toLowerCase();

  const textExts = [
    "txt", "md", "csv", "json", "xml", "html", "css", "js", "ts", "py", "java", "cpp", "c", "h",
  ];
  if (ext && textExts.includes(ext)) {
    return buffer.toString("utf-8");
  }

  return (
    "文件名称: " +
    fileName +
    "\n文件类型: " +
    (ext || "未知") +
    "\n文件大小: " +
    String(buffer.length) +
    " 字节\n\n（此文件类型暂不支持内容提取，仅保存文件元数据）"
  );
}

/**
 * POST /api/knowledge-bases/upload-file - 上传文件到知识库
 *
 * 迁移后：持久文件写 S3，documents/storage_objects 落 PostgreSQL，
 * 不再写 data/uploads 本地目录；任何存储/落库失败返回 5xx 并补偿已写对象。
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const knowledgeBaseId = formData.get("knowledgeBaseId") as string;

    if (!file) {
      return NextResponse.json({ error: "请选择文件" }, { status: 400 });
    }

    if (!knowledgeBaseId) {
      return NextResponse.json({ error: "缺少知识库ID" }, { status: 400 });
    }

    const kb = await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId);
    if (!kb) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "文件大小不能超过50MB" }, { status: 400 });
    }

    const fileExtension = file.name.split(".").pop()?.toLowerCase();
    const supportedExtensions = [
      "txt", "md", "pdf", "docx", "xlsx", "doc", "xls", "csv",
      "jpg", "jpeg", "png", "gif", "webp", "bmp",
      "mp4", "avi", "mov", "wmv", "mkv", "flv",
      "mp3", "wav", "flac", "aac", "m4a",
    ];
    if (!fileExtension || !supportedExtensions.includes(fileExtension)) {
      return NextResponse.json(
        { error: "不支持的文件类型。支持的类型：txt, md, pdf, docx, xlsx, csv, jpg, png, mp4, mp3等" },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const documentContent = extractTextContent(file.name, buffer);

    // 1. 持久文件写入 S3
    let storage;
    try {
      storage = createS3ObjectStorageFromEnv();
    } catch (error) {
      return NextResponse.json(
        { error: "对象存储未配置或不可用", details: errorMessage(error) },
        { status: failureStatusOf(error) },
      );
    }

    let stored: StoredObject | null = null;
    let createdDocumentId: string | null = null;
    try {
      stored = await storage.uploadObject({
        data: buffer,
        originalName: file.name,
        contentType: file.type || undefined,
        prefix: "knowledge",
        metadata: { "knowledge-base-id": knowledgeBaseId, "uploaded-by": "CEO" },
      });

      // 2. 文档记录写 PostgreSQL 并引用 S3 对象
      const createdDoc = await documentManager.createDocument({
        fileName: file.name,
        filePath: toStorageUri(stored.bucket, stored.key),
        fileType: file.type || fileExtension,
        fileSize: file.size,
        content: documentContent.substring(0, 5000),
        status: "analyzed",
        knowledgeBaseId,
        uploadedBy: "CEO",
        metadata: {
          matchScore: 80,
          matchReason: "上传文档",
          recommendation: "建议添加",
          storageBucket: stored.bucket,
          storageKey: stored.key,
          storageSha256: stored.sha256,
        },
      });

      createdDocumentId = createdDoc.id;

      // 3. storage_objects 回填业务引用
      await attachStorageBusinessRef(stored, "knowledge-document", createdDoc.id);

      // 4. 更新文档计数（失败必须向上抛错，避免计数与文档不一致却返回成功）
      await knowledgeBaseManager.updateDocumentCount(knowledgeBaseId, 1);

      return NextResponse.json({
        success: true,
        data: {
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type,
          fileKey: stored.key,
          storageBucket: stored.bucket,
          docId: createdDoc.id,
          matchAnalysis: {
            matchScore: 80,
            matchReason: "上传文档",
            analysis: documentContent.substring(0, 200),
            recommendation: "建议添加",
          },
        },
      });
    } catch (error) {
      if (createdDocumentId) {
        await documentManager.deleteDocument(createdDocumentId).catch((cleanupError) => {
          console.error("[KB Upload] 补偿删除文档记录失败:", cleanupError);
        });
      }
      if (stored) {
        await rollbackStoredObject(storage, stored.key);
      }
      console.error("[KB Upload] 上传文件失败:", error);
      return NextResponse.json(
        { success: false, error: "上传文件失败", details: errorMessage(error) },
        { status: failureStatusOf(error) },
      );
    }
  } catch (error: any) {
    console.error("[KB Upload] 请求处理失败:", error);
    return NextResponse.json(
      { error: "上传文件失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}