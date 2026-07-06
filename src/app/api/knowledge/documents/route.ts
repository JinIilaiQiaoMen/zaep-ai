import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(DOCUMENTS_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 读取文档列表
function readDocuments(): any[] {
  try {
    ensureDataDir();
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Knowledge Documents] Read error:", error);
  }
  return [];
}

// 保存文档列表
function saveDocuments(documents: any[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify(documents, null, 2));
  } catch (error) {
    console.error("[Knowledge Documents] Save error:", error);
  }
}

// GET: 获取文档列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tableName = searchParams.get("tableName");
    const knowledgeBaseId = searchParams.get("knowledgeBaseId");

    const documents = readDocuments();
    
    let filteredDocs = documents;
    
    if (tableName) {
      filteredDocs = filteredDocs.filter(doc => doc.tableName === tableName);
    }
    
    if (knowledgeBaseId) {
      filteredDocs = filteredDocs.filter(doc => doc.knowledgeBaseId === knowledgeBaseId);
    }

    return NextResponse.json({
      success: true,
      documents: filteredDocs,
      total: filteredDocs.length,
    });
  } catch (error) {
    console.error("[Knowledge Documents] GET error:", error);
    return NextResponse.json({ error: "获取文档列表失败" }, { status: 500 });
  }
}

// POST: 添加文档记录
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, name, fileName, fileType, size, tableName } = body;

    if (!name || !fileName) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    const documents = readDocuments();
    
    const newDoc = {
      id: id || Date.now().toString(),
      name,
      fileName,
      fileType: fileType || "unknown",
      size: size || 0,
      tableName: tableName || "coze_doc_knowledge",
      createdAt: new Date().toISOString(),
    };

    documents.unshift(newDoc);
    saveDocuments(documents);

    return NextResponse.json({
      success: true,
      document: newDoc,
    });
  } catch (error) {
    console.error("[Knowledge Documents] POST error:", error);
    return NextResponse.json({ error: "添加文档记录失败" }, { status: 500 });
  }
}

// DELETE: 删除文档记录
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const docId = searchParams.get("id");

    if (!docId) {
      return NextResponse.json({ error: "缺少文档ID" }, { status: 400 });
    }

    const documents = readDocuments();
    const filteredDocs = documents.filter(doc => doc.id !== docId);
    saveDocuments(filteredDocs);

    return NextResponse.json({
      success: true,
      message: "文档记录已删除",
    });
  } catch (error) {
    console.error("[Knowledge Documents] DELETE error:", error);
    return NextResponse.json({ error: "删除文档记录失败" }, { status: 500 });
  }
}
