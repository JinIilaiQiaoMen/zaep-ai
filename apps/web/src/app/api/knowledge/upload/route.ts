import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { documentManager, knowledgeBaseManager } from "@/storage/database";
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
import { EmbeddingUnavailableError, embedText } from "@/lib/rag/embedding-service";
import {
  buildKnowledgeVectorId,
  createKnowledgeVector,
  createKnowledgeVectorStore,
  splitKnowledgeTextIntoChunks,
} from "@/lib/rag/knowledge-store";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function failureStatusOf(error: unknown): number {
  if (error instanceof S3ConfigError) return 503;
  if (error instanceof S3UploadError) return 502;
  if (error instanceof EmbeddingUnavailableError) return 503;
  return 500;
}

async function parseTextFile(filePath: string): Promise<string> {
  return fs.promises.readFile(filePath, "utf-8");
}

async function parsePDF(filePath: string): Promise<string> {
  try {
    const pdfParse = await import("pdf-parse");
    const dataBuffer = await fs.promises.readFile(filePath);
    const parseFunc = (pdfParse as any).default || pdfParse;
    const data = await parseFunc(dataBuffer);
    return data.text || "";
  } catch (error) {
    console.error("[Knowledge] PDF 解析失败:", error);
    return "";
  }
}

async function parseWord(filePath: string): Promise<string> {
  try {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value || "";
  } catch (error) {
    console.error("[Knowledge] Word 解析失败:", error);
    return "";
  }
}

async function parseExcel(filePath: string): Promise<string> {
  try {
    const xlsx = await import("xlsx");
    const workbook = xlsx.readFile(filePath);
    let content = "";
    workbook.SheetNames.forEach((sheetName: string) => {
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = xlsx.utils.sheet_to_json(worksheet, { header: 1 });
      content += "\n=== Sheet: " + sheetName + " ===\n";
      jsonData.forEach((row: any) => {
        if (Array.isArray(row)) {
          content += row.join("\t") + "\n";
        }
      });
    });
    return content;
  } catch (error) {
    console.error("[Knowledge] Excel 解析失败:", error);
    return "";
  }
}

/** 按扩展名解析临时文件内容（只读取临时文件，不写任何本地持久文件） */
async function parseFile(filePath: string, fileType: string): Promise<string> {
  switch (fileType.toLowerCase()) {
    case "pdf":
      return await parsePDF(filePath);
    case "docx":
    case "doc":
      return await parseWord(filePath);
    case "xlsx":
    case "xls":
    case "csv":
      return await parseExcel(filePath);
    case "txt":
    case "md":
    case "json":
    case "html":
    case "xml":
    default:
      return await parseTextFile(filePath);
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    let files = formData.getAll("files") as File[];
    if (files.length === 0) {
      const singleFile = formData.get("file") as File | null;
      if (singleFile) {
        files = [singleFile];
      }
    }
    const knowledgeBaseId = (formData.get("knowledgeBaseId") as string) || "kb_default";
    const tableName = (formData.get("tableName") as string) || "coze_doc_knowledge";
    const uploadedBy = (formData.get("uploadedBy") as string) || "user";
    const documentName = (formData.get("documentName") as string) || "";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "请上传文件" }, { status: 400 });
    }

    let storage: S3ObjectStorage;
    try {
      storage = createS3ObjectStorageFromEnv();
    } catch (error) {
      console.error("[Knowledge Upload] 对象存储配置不可用:", errorMessage(error));
      return NextResponse.json(
        { error: "对象存储未配置或不可用", details: errorMessage(error) },
        { status: failureStatusOf(error) },
      );
    }

    const results: Array<Record<string, unknown>> = [];
    const errors: Array<{ fileName: string; error: string }> = [];
    const totalFiles = files.length;
    let failureStatus = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileName = file.name;
      const fileExtension = fileName.split(".").pop()?.toLowerCase() || "";
      let stored: StoredObject | null = null;
      let createdDocumentId: string | null = null;

      console.log(
        "[Knowledge Upload] 处理文件 " +
          String(i + 1) +
          "/" +
          String(totalFiles) +
          ": " +
          fileName,
      );

      try {
        // 1. 持久文件写入 S3
        const buffer = Buffer.from(await file.arrayBuffer());
        stored = await storage.uploadObject({
          data: buffer,
          originalName: fileName,
          contentType: file.type || undefined,
          prefix: "knowledge",
          metadata: {
            "knowledge-base-id": knowledgeBaseId,
            "uploaded-by": uploadedBy,
          },
        });

        // 2. 解析：只在 os.tmpdir() 写临时文件，finally 清理
        const content = await withTempFileFromBuffer(buffer, fileName, (tempPath) =>
          parseFile(tempPath, fileExtension),
        );

        if (!content || content.trim().length === 0) {
          await rollbackStoredObject(storage, stored.key);
          stored = null;
          errors.push({ fileName, error: "无法提取文件内容，文件可能为空或已加密" });
          continue;
        }

        const chunks = splitKnowledgeTextIntoChunks(content);

        // 3. 业务记录落 PostgreSQL（引用 S3 对象），后续失败会补偿删除
        const document = await documentManager.createDocument({
          fileName,
          filePath: toStorageUri(stored.bucket, stored.key),
          fileType: fileExtension || "unknown",
          fileSize: buffer.length,
          content,
          status: "analyzed",
          knowledgeBaseId,
          uploadedBy,
          metadata: {
            name: documentName || fileName.replace(/\.[^/.]+$/, ""),
            tableName,
            storageBucket: stored.bucket,
            storageKey: stored.key,
            storageSha256: stored.sha256,
            storageContentType: stored.contentType,
            chunkCount: chunks.length,
            vectorCollection: "knowledge",
          },
        });

        createdDocumentId = document.id;

        // 4. 回填 storage_objects 业务引用
        await attachStorageBusinessRef(stored, "knowledge-document", document.id);

        // 5. 向量化并写 PostgreSQL；失败则回滚文档/对象
        const vectorStore = createKnowledgeVectorStore();
        const vectors = [];
        for (let j = 0; j < chunks.length; j++) {
          const chunk = chunks[j];
          const values = await embedText(chunk);
          vectors.push(
            createKnowledgeVector({
              id: buildKnowledgeVectorId(document.id, j),
              content: chunk,
              values,
              documentId: document.id,
              documentName: fileName,
              chunkIndex: j,
              totalChunks: chunks.length,
              knowledgeBaseId,
              fileType: fileExtension,
              extraMetadata: {
                fileSize: buffer.length,
                uploadedBy,
                tableName,
                createdAt: new Date().toISOString(),
              },
            }),
          );
        }
        await vectorStore.addAll(vectors);

        // 6. 更新知识库文档计数；失败同样补偿
        await knowledgeBaseManager.updateDocumentCount(knowledgeBaseId, 1);

        stored = null;
        results.push({
          success: true,
          fileName,
          documentId: document.id,
          totalChunks: chunks.length,
          vectorizedChunks: vectors.length,
          document,
        });
      } catch (error) {
        // 补偿：已写入的文档/向量/对象不留下半截记录
        if (createdDocumentId) {
          await createKnowledgeVectorStore()
            .deleteByDocumentId(createdDocumentId)
            .catch((cleanupError) => {
              console.error("[Knowledge Upload] 补偿删除向量失败:", cleanupError);
            });
          await documentManager.deleteDocument(createdDocumentId).catch((cleanupError) => {
            console.error("[Knowledge Upload] 补偿删除文档记录失败:", cleanupError);
          });
        }
        if (stored) {
          await rollbackStoredObject(storage, stored.key);
        }
        console.error("[Knowledge Upload] 处理 " + fileName + " 失败:", error);
        failureStatus = Math.max(failureStatus, failureStatusOf(error));
        errors.push({ fileName, error: errorMessage(error) });
      }
    }

    // 全部文件失败时返回 5xx，不再以 success:true 掩盖存储故障
    if (results.length === 0 && errors.length > 0 && failureStatus > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "上传失败",
          data: {
            totalFiles,
            successCount: 0,
            errorCount: errors.length,
            results,
            errors,
          },
        },
        { status: failureStatus },
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        totalFiles,
        successCount: results.length,
        errorCount: errors.length,
        results,
        errors,
      },
    });
  } catch (error) {
    console.error("[Knowledge Upload] 整体失败:", error);
    return NextResponse.json(
      { error: "上传失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}