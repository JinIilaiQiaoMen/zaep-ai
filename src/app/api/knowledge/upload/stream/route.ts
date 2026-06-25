import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

const UPLOAD_DIR = path.join(process.cwd(), "tmp", "uploads");
const VECTOR_STORE_FILE = path.join(process.cwd(), "data", "knowledge_vectors.json");
const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");

function ensureDataDir() {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  const dataDir = path.dirname(VECTOR_STORE_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

function loadVectorStore(): any[] {
  try {
    if (fs.existsSync(VECTOR_STORE_FILE)) {
      const data = fs.readFileSync(VECTOR_STORE_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Knowledge] Load vector store error:", error);
  }
  return [];
}

function saveVectorStore(vectors: any[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(VECTOR_STORE_FILE, JSON.stringify(vectors, null, 2));
  } catch (error) {
    console.error("[Knowledge] Save vector store error:", error);
  }
}

function saveDocumentRecord(doc: any) {
  try {
    ensureDataDir();
    let documents: any[] = [];
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      documents = JSON.parse(data);
    }
    documents.unshift(doc);
    fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify(documents, null, 2));
  } catch (error) {
    console.error("[Knowledge] Save document record error:", error);
  }
}

async function getEmbedding(text: string): Promise<number[] | null> {
  const embeddingApiUrl = process.env.EMBEDDING_API_URL || "http://localhost:11434";
  const embeddingModel = process.env.EMBEDDING_MODEL || "nomic-embed-text";
  
  try {
    const response = await fetch(`${embeddingApiUrl}/api/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: embeddingModel,
        prompt: text,
      }),
    });
    
    if (response.ok) {
      const data = await response.json();
      return data.embedding || null;
    } else {
      console.error("[Knowledge] Embedding API error:", response.status);
      return null;
    }
  } catch (error) {
    console.error("[Knowledge] Get embedding error:", error);
    return null;
  }
}

async function parseTextFile(filePath: string): Promise<string> {
  const content = await fs.promises.readFile(filePath, "utf-8");
  return content;
}

async function parsePDF(filePath: string): Promise<string> {
  try {
    const pdfParse = await import("pdf-parse");
    const dataBuffer = await fs.promises.readFile(filePath);
    const parseFunc = (pdfParse as any).default || pdfParse;
    const data = await parseFunc(dataBuffer);
    return data.text || "";
  } catch (error) {
    console.error("[Knowledge] PDF parse error:", error);
    return "";
  }
}

async function parseWord(filePath: string): Promise<string> {
  try {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ path: filePath });
    return result.value || "";
  } catch (error) {
    console.error("[Knowledge] Word parse error:", error);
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
      content += `\n=== Sheet: ${sheetName} ===\n`;
      jsonData.forEach((row: any) => {
        if (Array.isArray(row)) {
          content += row.join("\t") + "\n";
        }
      });
    });
    return content;
  } catch (error) {
    console.error("[Knowledge] Excel parse error:", error);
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
    case "txt":
    case "md":
    case "json":
    case "html":
    case "xml":
    default:
      return await parseTextFile(filePath);
  }
}

function splitTextIntoChunks(text: string, maxLength: number = 2000): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?。！？\n])\s+/);
  let currentChunk = "";
  
  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length <= maxLength) {
      currentChunk += (currentChunk ? " " : "") + sentence;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      currentChunk = sentence;
    }
  }
  
  if (currentChunk) {
    chunks.push(currentChunk);
  }
  
  return chunks.filter(chunk => chunk.trim().length > 0);
}

export async function POST(request: NextRequest) {
  try {
    ensureDataDir();
    
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const knowledgeBaseId = formData.get("knowledgeBaseId") as string || "kb_default";
    const uploadedBy = formData.get("uploadedBy") as string || "user";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "请上传文件" }, { status: 400 });
    }

    const totalFiles = files.length;
    const results = [];
    const errors = [];
    const allVectorStore = loadVectorStore();
    let globalChunkIndex = allVectorStore.length;

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        const sendProgress = (data: any) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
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
              status: "uploading"
            });

            try {
              // 1. 保存文件
              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "saving",
                progress: 10,
                message: `正在保存文件 ${fileName}...`
              });

              const fileId = randomUUID();
              const filePath = path.join(UPLOAD_DIR, `${fileId}-${fileName}`);
              const bytes = await file.arrayBuffer();
              const buffer = Buffer.from(bytes);
              await fs.promises.writeFile(filePath, buffer);

              // 2. 解析内容
              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "parsing",
                progress: 30,
                message: `正在解析 ${fileExtension.toUpperCase()} 文件...`
              });

              const content = await parseFile(filePath, fileExtension);
              
              if (!content || content.trim().length === 0) {
                sendProgress({
                  type: "file_error",
                  fileIndex: i,
                  totalFiles,
                  fileName,
                  error: "无法提取文件内容"
                });
                errors.push({ fileName, error: "无法提取文件内容" });
                continue;
              }

              // 3. 分块处理
              sendProgress({
                type: "progress",
                fileIndex: i,
                totalFiles,
                fileName,
                phase: "chunking",
                progress: 50,
                message: `正在分块处理 (${content.length} 字符)...`
              });

              const chunks = splitTextIntoChunks(content);

              // 4. 向量化
              let vectorizedCount = 0;
              const totalChunks = chunks.length;

              for (let j = 0; j < chunks.length; j++) {
                const chunk = chunks[j];
                
                sendProgress({
                  type: "progress",
                  fileIndex: i,
                  totalFiles,
                  fileName,
                  phase: "vectorizing",
                  progress: 50 + Math.floor((j / totalChunks) * 40),
                  message: `正在向量化 ${fileName}: ${j + 1}/${totalChunks}`,
                  currentChunk: j + 1,
                  totalChunks
                });

                const embedding = await getEmbedding(chunk);
                
                if (embedding) {
                  const docId = `${fileId}-chunk-${j}`;
                  allVectorStore.push({
                    docId,
                    content: chunk,
                    documentName: fileName,
                    documentId: fileId,
                    vector: embedding,
                    fileType: fileExtension,
                    fileSize: file.size,
                    chunkIndex: j,
                    totalChunks,
                    knowledgeBaseId,
                    uploadedBy,
                    createdAt: new Date().toISOString(),
                  });
                  vectorizedCount++;
                  globalChunkIndex++;
                }

                // 每10个chunk保存一次
                if ((j + 1) % 10 === 0) {
                  saveVectorStore(allVectorStore);
                }
              }

              // 保存文档记录
              const docRecord = {
                id: fileId,
                name: fileName.replace(/\.[^/.]+$/, ""),
                fileName,
                filePath,
                fileType: fileExtension,
                fileSize: file.size,
                content: content.substring(0, 1000),
                fullContent: content,
                totalChunks,
                vectorizedChunks: vectorizedCount,
                knowledgeBaseId,
                uploadedBy,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              
              saveDocumentRecord(docRecord);

              sendProgress({
                type: "file_complete",
                fileIndex: i,
                totalFiles,
                fileName,
                success: true,
                documentId: fileId,
                totalChunks,
                vectorizedChunks: vectorizedCount
              });

              results.push({
                success: true,
                fileName,
                documentId: fileId,
                totalChunks,
                vectorizedChunks: vectorizedCount
              });

            } catch (error) {
              console.error(`[Knowledge Stream] Error processing ${fileName}:`, error);
              sendProgress({
                type: "file_error",
                fileIndex: i,
                totalFiles,
                fileName,
                error: error instanceof Error ? error.message : "处理失败"
              });
              errors.push({
                fileName,
                error: error instanceof Error ? error.message : "处理失败"
              });
            }
          }

          // 保存所有向量
          saveVectorStore(allVectorStore);

          sendProgress({
            type: "complete",
            successCount: results.length,
            errorCount: errors.length,
            totalFiles,
            message: `处理完成！成功 ${results.length} 个文件，失败 ${errors.length} 个`
          });

        } catch (error) {
          console.error("[Knowledge Stream] Overall error:", error);
          sendProgress({
            type: "error",
            error: error instanceof Error ? error.message : "处理失败"
          });
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });

  } catch (error) {
    console.error("[Knowledge Stream] Overall error:", error);
    return NextResponse.json({
      error: "上传失败",
      details: error instanceof Error ? error.message : "未知错误"
    }, { status: 500 });
  }
}
