import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "knowledge_documents.json");

// 读取文档列表
function readDocuments(): any[] {
  try {
    const dataDir = path.dirname(DOCUMENTS_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Knowledge Document] Read error:", error);
  }
  return [];
}

// 保存文档列表
function saveDocuments(documents: any[]) {
  try {
    const dataDir = path.dirname(DOCUMENTS_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify(documents, null, 2));
  } catch (error) {
    console.error("[Knowledge Document] Save error:", error);
  }
}

// GET: 获取单个文档详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documents = readDocuments();
    const doc = documents.find(d => d.id === id);

    if (!doc) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      document: doc,
    });
  } catch (error) {
    console.error("[Knowledge Document] GET error:", error);
    return NextResponse.json({ error: "获取文档失败" }, { status: 500 });
  }
}

// PUT: 更新文档内容
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, content } = body;

    const documents = readDocuments();
    const index = documents.findIndex(d => d.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    // 更新文档
    if (name) {
      documents[index].name = name;
    }
    if (content !== undefined) {
      documents[index].content = content;
      documents[index].size = new Blob([content]).size;
    }
    documents[index].updatedAt = new Date().toISOString();

    saveDocuments(documents);

    return NextResponse.json({
      success: true,
      message: "文档已更新",
      document: documents[index],
    });
  } catch (error) {
    console.error("[Knowledge Document] PUT error:", error);
    return NextResponse.json({ error: "更新文档失败" }, { status: 500 });
  }
}

// DELETE: 删除文档
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const documents = readDocuments();
    const filteredDocs = documents.filter(d => d.id !== id);
    
    if (filteredDocs.length === documents.length) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    saveDocuments(filteredDocs);

    return NextResponse.json({
      success: true,
      message: "文档已删除",
    });
  } catch (error) {
    console.error("[Knowledge Document] DELETE error:", error);
    return NextResponse.json({ error: "删除文档失败" }, { status: 500 });
  }
}
