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
    console.error("[Knowledge Stream] PDF 解析失败:", error);
    return "";
  }
}

async function parseWord(filePath: string): Promise<string> {
  try {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value || "";
  } catch (error) {
    console.error("[Knowledge Stream] Word 解析失败:", error);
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
    console.error("[Knowledge Stream] Excel 解析失败:", error);
    return "";
  }
}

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
    default:
      return await parseTextFile(filePath);
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const knowledgeBaseId = (formData.get("knowledgeBaseId") as string) || "kb_default";
    const uploadedBy = (formData.get("uploadedBy") as string) || "user";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "请上传文件" }, { status: 400 });
    }

    // 对象存储未配置时直接 503（流式响应尚未开始，可返回真实状态码）
    let storage: S3ObjectStorage;
    try {
      storage = createS3ObjectStorageFromEnv();
    } catch (error) {
      return NextResponse.json(
        { error: "对象存储未配置或不可用", details: errorMessage(error) },
        { status: error instanceof S3ConfigError ? 503 : 500 },
      );
    }

    const totalFiles = files.length;
    const results: Array<Record<string, unknown>> = [];
    const errors: Array<{ fileName: string; error: string }> = [];

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        const sendProgress = (data: Record<string, unknown>) => {
          controller.enqueue(encoder.encode("data: " + JSON.stringify(data) + "\n\n"));
        };

        try {
          for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileName = file.name;
            const fileExtension = fileName.split(".").pop()?.toLowerCase() || "";

            sendProgress({
              type: "file_start",
              fileIndex: i,
              totalFiles,
              fileName,
              status: "uploading",
            });

            let documentId: string | null = null;
            let storedKey: string | null = null;

            try {
              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "saving",
                progress: 10,
                message: "正在保存文件 " + fileName + "...",
              });

              // 1. 原始文件写入 S3
              const buffer = Buffer.from(await file.arrayBuffer());
              const stored = await storage.uploadObject({
                data: buffer,
                originalName: fileName,
                contentType: file.type || undefined,
                prefix: "knowledge",
                metadata: {
                  "knowledge-base-id": knowledgeBaseId,
                  "uploaded-by": uploadedBy,
                },
              });
              storedKey = stored.key;

              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "parsing",
                progress: 30,
                message: "正在解析 " + fileExtension.toUpperCase() + " 文件...",
              });

              // 2. 解析：os.tmpdir() 临时文件 + finally 清理
              const content = await withTempFileFromBuffer(buffer, fileName, (tempPath) =>
                parseFile(tempPath, fileExtension),
              );

              if (!content || content.trim().length === 0) {
                await rollbackStoredObject(storage, stored.key);
                storedKey = null;
                throw new Error("无法提取文件内容");
              }

              const chunks = splitKnowledgeTextIntoChunks(content);

              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "chunking",
                progress: 50,
                message: "正在分块处理 (" + String(content.length) + " 字符)...",
              });

              // 3. 文档记录落 PostgreSQL 并引用 S3 对象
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
                  tableName: "coze_doc_knowledge",
                  storageBucket: stored.bucket,
                  storageKey: stored.key,
                  storageSha256: stored.sha256,
                  chunkCount: chunks.length,
                  vectorCollection: "knowledge",
                },
              });
              documentId = document.id;
              await attachStorageBusinessRef(stored, "knowledge-document", document.id);

              // 4. 向量化并写 PostgreSQL
              const vectorStore = createKnowledgeVectorStore();
              const vectors = [];
              for (let j = 0; j < chunks.length; j++) {
                sendProgress({
                  type: "progress",
                  fileIndex: i,
                  totalFiles,
                  fileName,
                  phase: "vectorizing",
                  progress: 50 + Math.floor((j / chunks.length) * 40),
                  message:
                    "正在向量化 " + fileName + ": " + String(j + 1) + "/" + String(chunks.length),
                  currentChunk: j + 1,
                  totalChunks: chunks.length,
                });
                const values = await embedText(chunks[j]);
                vectors.push(
                  createKnowledgeVector({
                    id: buildKnowledgeVectorId(document.id, j),
                    content: chunks[j],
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
                      createdAt: new Date().toISOString(),
                    },
                  }),
                );
              }
              await vectorStore.addAll(vectors);
              await knowledgeBaseManager.updateDocumentCount(knowledgeBaseId, 1);
              storedKey = null;

              results.push({
                success: true,
                fileName,
                documentId: document.id,
                totalChunks: chunks.length,
                vectorizedChunks: vectors.length,
              });

              sendProgress({
                type: "file_complete",
                fileIndex: i,
                totalFiles,
                fileName,
                success: true,
                documentId: document.id,
                totalChunks: chunks.length,
                vectorizedChunks: vectors.length,
              });
            } catch (error) {
              console.error("[Knowledge Stream] 处理 " + fileName + " 失败:", error);
              // 补偿：向量/文档/对象不留下半截记录
              if (documentId) {
                await createKnowledgeVectorStore()
                  .deleteByDocumentId(documentId)
                  .catch((cleanupError) => {
                    console.error("[Knowledge Stream] 补偿删除向量失败:", cleanupError);
                  });
                await documentManager.deleteDocument(documentId).catch((cleanupError) => {
                  console.error("[Knowledge Stream] 补偿删除文档记录失败:", cleanupError);
                });
              }
              if (storedKey) {
                await rollbackStoredObject(storage, storedKey);
              }
              errors.push({ fileName, error: errorMessage(error) });
              sendProgress({
                type: "file_error",
                fileIndex: i,
                totalFiles,
                fileName,
                error: errorMessage(error),
              });
            }
          }

          sendProgress({
            type: "complete",
            successCount: results.length,
            errorCount: errors.length,
            totalFiles,
            message:
              "处理完成！成功 " + String(results.length) + " 个文件，失败 " + String(errors.length) + " 个",
          });
        } catch (error) {
          console.error("[Knowledge Stream] 整体失败:", error);
          sendProgress({ type: "error", error: errorMessage(error) });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("[Knowledge Stream] 请求处理失败:", error);
    return NextResponse.json(
      { error: "上传失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}
