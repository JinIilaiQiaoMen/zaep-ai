import { NextRequest, NextResponse } from "next/server";
import { knowledgeBaseManager, documentManager } from "@/storage/database";
import { rateLimitStrategies, getClientIP } from "@/lib/rate-limit";
import fs from "fs";
import path from "path";

const VECTOR_STORE_FILE = path.join(process.cwd(), "data", "knowledge_vectors.json");
const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");
const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

function ensureDataDir() {
  const dataDir = path.dirname(VECTOR_STORE_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

function loadJSONFile(filePath: string): any[] {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[KB Upload] Load JSON error:", error);
  }
  return [];
}

function saveJSONFile(filePath: string, data: any[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("[KB Upload] Save JSON error:", error);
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

// 检查是否为文本文件类型
function isTextFile(fileName: string): boolean {
  const textExtensions = ["txt", "md", "csv", "json", "xml", "html", "css", "js", "ts", "py", "java", "cpp", "c", "h"];
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext ? textExtensions.includes(ext) : false;
}

// 从文件中提取文本内容
function extractTextContent(fileName: string, buffer: Buffer): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  
  // 文本类型直接读取
  const textExts = ["txt", "md", "csv", "json", "xml", "html", "css", "js", "ts", "py", "java", "cpp", "c", "h"];
  if (ext && textExts.includes(ext)) {
    return buffer.toString("utf-8");
  }
  
  // 其他类型返回文件名和描述
  return `文件名称: ${fileName}\n文件类型: ${ext || '未知'}\n文件大小: ${buffer.length} 字节\n\n（此文件类型暂不支持内容提取，仅保存文件元数据）`;
}

/**
 * POST /api/knowledge-bases/upload-file - 上传文件到知识库
 * 支持的文件类型：
 * - 文档：.txt, .md, .pdf, .docx, .xlsx, .doc, .xls, .csv
 * - 图片：.jpg, .jpeg, .png, .gif, .webp, .bmp
 * - 视频：.mp4, .avi, .mov, .wmv, .mkv, .flv
 * - 音频：.mp3, .wav, .flac, .aac, .m4a
 */
export async function POST(request: NextRequest) {
  const ip = getClientIP(request);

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

    // 获取知识库信息
    const kb = await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId);
    if (!kb) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    // 文件大小限制（50MB）
    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "文件大小不能超过50MB" },
        { status: 400 }
      );
    }

    // 检查文件类型
    const fileExtension = file.name.split(".").pop()?.toLowerCase();
    const supportedExtensions = [
      "txt", "md", "pdf", "docx", "xlsx", "doc", "xls", "csv",
      "jpg", "jpeg", "png", "gif", "webp", "bmp",
      "mp4", "avi", "mov", "wmv", "mkv", "flv",
      "mp3", "wav", "flac", "aac", "m4a"
    ];

    if (!fileExtension || !supportedExtensions.includes(fileExtension)) {
      return NextResponse.json(
        { error: "不支持的文件类型。支持的类型：txt, md, pdf, docx, xlsx, csv, jpg, png, mp4, mp3等" },
        { status: 400 }
      );
    }

    // 读取文件内容
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 提取文本内容
    const documentContent = extractTextContent(file.name, buffer);
    const isText = isTextFile(file.name);

    // 保存文件到本地
    ensureDataDir();
    const kbUploadDir = path.join(UPLOAD_DIR, knowledgeBaseId);
    if (!fs.existsSync(kbUploadDir)) {
      fs.mkdirSync(kbUploadDir, { recursive: true });
    }

    const timestamp = Date.now();
    const safeFileName = `${timestamp}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const filePath = path.join(kbUploadDir, safeFileName);
    const fileRelativePath = `uploads/${knowledgeBaseId}/${safeFileName}`;

    fs.writeFileSync(filePath, buffer);

    console.log("[KB Upload] File saved locally:", {
      fileName: file.name,
      filePath: fileRelativePath,
      fileSize: file.size,
      knowledgeBaseId,
    });

    // 保存文档记录到数据库
    let newDocId = "";
    try {
      const createdDoc = await documentManager.createDocument({
        fileName: file.name,
        filePath: fileRelativePath,
        fileType: file.type,
        fileSize: file.size,
        content: documentContent.substring(0, 5000),
        status: "analyzed",
        knowledgeBaseId,
        uploadedBy: "CEO",
        metadata: {
          matchScore: 80,
          matchReason: "本地上传文档",
          recommendation: "建议添加"
        }
      });
      newDocId = (createdDoc as any)?.id || "";
    } catch (dbError) {
      console.error("[KB Upload] DB save error:", dbError);
      newDocId = `doc-${timestamp}`;
    }

    // 同步保存到 JSON 文件（原文 + 向量分块）
    try {
      const docId = newDocId || `doc-${timestamp}`;
      const chunks = isText ? splitTextIntoChunks(documentContent) : [documentContent];

      // 保存文档原文到 knowledge_documents.json
      const docs = loadJSONFile(DOCUMENTS_FILE);
      const docRecord = {
        id: docId,
        name: file.name.replace(/\.[^/.]+$/, ""),
        fileName: file.name,
        filePath: fileRelativePath,
        fileType: fileExtension,
        fileSize: file.size,
        size: file.size,
        tableName: `kb_${knowledgeBaseId.replace(/-/g, '')}`,
        content: documentContent.substring(0, 1000),
        fullContent: documentContent,
        totalChunks: chunks.length,
        vectorizedChunks: chunks.length,
        knowledgeBaseId,
        uploadedBy: "CEO",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      docs.unshift(docRecord);
      saveJSONFile(DOCUMENTS_FILE, docs);

      // 保存向量分块到 knowledge_vectors.json
      const vectors = loadJSONFile(VECTOR_STORE_FILE);
      chunks.forEach((chunk, index) => {
        vectors.push({
          docId: `${docId}-chunk-${index}`,
          content: chunk,
          documentName: file.name,
          documentId: docId,
          vector: [],
          embedding: [],
          fileType: fileExtension,
          fileSize: file.size,
          chunkIndex: index,
          totalChunks: chunks.length,
          knowledgeBaseId,
          uploadedBy: "CEO",
          createdAt: new Date().toISOString(),
        });
      });
      saveJSONFile(VECTOR_STORE_FILE, vectors);

      console.log("[KB Upload] Synced to JSON files:", {
        docId,
        chunkCount: chunks.length,
        docTotal: docs.length,
        vectorTotal: vectors.length,
      });
    } catch (syncError) {
      console.error("[KB Upload] Sync to JSON error:", syncError);
    }

    // 更新文档数量
    try {
      await knowledgeBaseManager.updateDocumentCount(knowledgeBaseId, 1);
    } catch (countError) {
      console.error("[KB Upload] Update count error:", countError);
    }

    return NextResponse.json({
      success: true,
      data: {
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        fileKey: fileRelativePath,
        docId: newDocId,
        matchAnalysis: {
          matchScore: 80,
          matchReason: "本地上传文档",
          analysis: documentContent.substring(0, 200),
          recommendation: "建议添加"
        }
      }
    });
  } catch (error: any) {
    console.error("[KB Upload] Failed to upload file:", error);
    return NextResponse.json(
      { error: "上传文件失败", details: error.message },
      { status: 500 }
    );
  }
}
