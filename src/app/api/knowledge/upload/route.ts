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

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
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
    let files = formData.getAll("files") as File[];
    if (files.length === 0) {
      const singleFile = formData.get("file") as File | null;
      if (singleFile) {
        files = [singleFile];
      }
    }
    const knowledgeBaseId = formData.get("knowledgeBaseId") as string || "kb_default";
    const tableName = formData.get("tableName") as string || "coze_doc_knowledge";
    const uploadedBy = formData.get("uploadedBy") as string || "user";
    const documentName = formData.get("documentName") as string || "";

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "请上传文件" }, { status: 400 });
    }

    const results = [];
    const errors = [];
    const totalFiles = files.length;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileName = file.name;
      const fileExtension = fileName.split(".").pop()?.toLowerCase() || "";
      
      console.log(`[Knowledge Upload] Processing file ${i + 1}/${totalFiles}: ${fileName}`);

      try {
        // 保存文件到临时目录
        const fileId = randomUUID();
        const filePath = path.join(UPLOAD_DIR, `${fileId}-${fileName}`);
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        await fs.promises.writeFile(filePath, buffer);

        // 解析文件内容
        const content = await parseFile(filePath, fileExtension);
        
        if (!content || content.trim().length === 0) {
          errors.push({
            fileName,
            error: "无法提取文件内容，文件可能为空或已加密"
          });
          continue;
        }

        // 分块处理
        const chunks = splitTextIntoChunks(content);
        console.log(`[Knowledge Upload] Split into ${chunks.length} chunks`);

        // 向量化并存储
        const vectorStore = loadVectorStore();
        let vectorizedCount = 0;
        
        for (let j = 0; j < chunks.length; j++) {
          const chunk = chunks[j];
          const embedding = await getEmbedding(chunk);
          
          if (embedding) {
            const docId = `${fileId}-chunk-${j}`;
            vectorStore.push({
              docId,
              content: chunk,
              documentName: fileName,
              documentId: fileId,
              vector: embedding,
              fileType: fileExtension,
              fileSize: file.size,
              chunkIndex: j,
              totalChunks: chunks.length,
              knowledgeBaseId,
              uploadedBy,
              createdAt: new Date().toISOString(),
            });
            vectorizedCount++;
            
            // 每处理10个chunk保存一次，避免内存溢出
            if ((j + 1) % 10 === 0 || j === chunks.length - 1) {
              saveVectorStore(vectorStore);
            }
          }
        }

        // 保存文档记录
        const totalChunks = chunks.length;
        const docRecord = {
          id: fileId,
          name: documentName || fileName.replace(/\.[^/.]+$/, ""),
          fileName,
          filePath,
          fileType: fileExtension,
          fileSize: file.size,
          size: file.size,
          tableName,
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
        
        results.push({
          success: true,
          fileName,
          documentId: fileId,
          totalChunks,
          vectorizedChunks: vectorizedCount,
          document: docRecord,
        });

      } catch (error) {
        console.error(`[Knowledge Upload] Error processing ${fileName}:`, error);
        errors.push({
          fileName,
          error: error instanceof Error ? error.message : "处理失败"
        });
      }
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
    console.error("[Knowledge Upload] Overall error:", error);
    return NextResponse.json({
      error: "上传失败",
      details: error instanceof Error ? error.message : "未知错误"
    }, { status: 500 });
  }
}
