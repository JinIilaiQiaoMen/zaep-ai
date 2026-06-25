import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const KNOWLEDGE_BASES_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "knowledge_bases.json");
const DOCUMENTS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "knowledge_documents.json");

interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  type: "general" | "specific";
  createdAt: string;
  updatedAt?: string;
}

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(KNOWLEDGE_BASES_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 读取知识库列表
function readKnowledgeBases(): KnowledgeBase[] {
  try {
    ensureDataDir();
    if (fs.existsSync(KNOWLEDGE_BASES_FILE)) {
      const data = fs.readFileSync(KNOWLEDGE_BASES_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Knowledge Bases] Read error:", error);
  }
  return [];
}

// 保存知识库列表
function saveKnowledgeBases(bases: KnowledgeBase[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(KNOWLEDGE_BASES_FILE, JSON.stringify(bases, null, 2));
  } catch (error) {
    console.error("[Knowledge Bases] Save error:", error);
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
    console.error("[Knowledge Bases] Read documents error:", error);
  }
  return [];
}

// 计算每个知识库的文档数量
function calculateDocumentCounts(bases: KnowledgeBase[]): KnowledgeBase[] {
  const documents = readDocuments();
  const countMap = new Map<string, number>();
  
  // 统计每个知识库的文档数量
  documents.forEach(doc => {
    const kbId = doc.knowledgeBaseId || "kb_default";
    countMap.set(kbId, (countMap.get(kbId) || 0) + 1);
  });
  
  // 更新知识库的文档数量
  return bases.map(base => ({
    ...base,
    documentCount: countMap.get(base.id) || 0,
  }));
}

// GET: 获取所有知识库
export async function GET() {
  try {
    let bases = readKnowledgeBases();
    
    // 如果没有数据，返回默认示例
    if (bases.length === 0) {
      bases = [
        {
          id: "kb_default",
          name: "默认知识库",
          description: "系统默认知识库",
          documentCount: 0,
          type: "general",
          createdAt: new Date().toISOString(),
        },
      ];
      saveKnowledgeBases(bases);
    }
    
    // 实时计算文档数量
    bases = calculateDocumentCounts(bases);

    return NextResponse.json({
      success: true,
      knowledgeBases: bases,
      total: bases.length,
    });
  } catch (error) {
    console.error("[Knowledge Bases] GET error:", error);
    return NextResponse.json({ error: "获取知识库列表失败" }, { status: 500 });
  }
}

// POST: 创建新知识库
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description, type } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "知识库名称不能为空" }, { status: 400 });
    }

    const bases = readKnowledgeBases();
    
    // 检查名称是否重复
    if (bases.some(b => b.name === name.trim())) {
      return NextResponse.json({ error: "知识库名称已存在" }, { status: 400 });
    }

    const newBase: KnowledgeBase = {
      id: `kb_${Date.now()}`,
      name: name.trim(),
      description: description?.trim() || "",
      documentCount: 0,
      type: type === "specific" ? "specific" : "general",
      createdAt: new Date().toISOString(),
    };

    bases.unshift(newBase);
    saveKnowledgeBases(bases);

    return NextResponse.json({
      success: true,
      knowledgeBase: newBase,
      message: "知识库创建成功",
    });
  } catch (error) {
    console.error("[Knowledge Bases] POST error:", error);
    return NextResponse.json({ error: "创建知识库失败" }, { status: 500 });
  }
}

// PUT: 更新知识库
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, name, description, type } = body;

    if (!id) {
      return NextResponse.json({ error: "缺少知识库ID" }, { status: 400 });
    }

    const bases = readKnowledgeBases();
    const index = bases.findIndex(b => b.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    // 检查名称是否与其他知识库重复
    if (name && bases.some(b => b.id !== id && b.name === name.trim())) {
      return NextResponse.json({ error: "知识库名称已存在" }, { status: 400 });
    }

    // 更新知识库
    if (name) bases[index].name = name.trim();
    if (description !== undefined) bases[index].description = description.trim();
    if (type) bases[index].type = type;
    bases[index].updatedAt = new Date().toISOString();

    saveKnowledgeBases(bases);

    return NextResponse.json({
      success: true,
      knowledgeBase: bases[index],
      message: "知识库更新成功",
    });
  } catch (error) {
    console.error("[Knowledge Bases] PUT error:", error);
    return NextResponse.json({ error: "更新知识库失败" }, { status: 500 });
  }
}

// DELETE: 删除知识库
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "缺少知识库ID" }, { status: 400 });
    }

    const bases = readKnowledgeBases();
    const filteredBases = bases.filter(b => b.id !== id);

    if (filteredBases.length === bases.length) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    saveKnowledgeBases(filteredBases);

    return NextResponse.json({
      success: true,
      message: "知识库删除成功",
    });
  } catch (error) {
    console.error("[Knowledge Bases] DELETE error:", error);
    return NextResponse.json({ error: "删除知识库失败" }, { status: 500 });
  }
}
