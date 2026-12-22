import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  knowledgeBaseManager,
  documentManager,
  type KnowledgeBase,
} from "@/storage/database";

/**
 * 知识库路由（/api/knowledge/bases）
 *
 * 迁移后 PostgreSQL 是唯一权威来源：不再读写 data 目录下的知识库与文档 JSON；
 * 文档数量从 documents 表实时统计。
 * 任何数据库错误直接返回 5xx，不再出现"写失败仍返回 success"的假成功。
 */

interface LegacyKnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  type: "general" | "specific";
  createdAt: string;
  updatedAt?: string;
}

function toLegacyKnowledgeBase(
  base: KnowledgeBase,
  documentCount: number,
): LegacyKnowledgeBase {
  return {
    id: base.id,
    name: base.name,
    description: base.description ?? "",
    documentCount,
    type: base.type === "specific" ? "specific" : "general",
    createdAt: base.createdAt.toISOString(),
    updatedAt: base.updatedAt ? base.updatedAt.toISOString() : undefined,
  };
}

/** 从 documents 表实时统计每个知识库的文档数量 */
async function getDocumentCounts(): Promise<Map<string, number>> {
  const documents = await documentManager.getAllDocuments();
  const counts = new Map<string, number>();
  for (const document of documents) {
    const key = document.knowledgeBaseId || "kb_default";
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

// GET: 获取所有知识库
export async function GET() {
  try {
    let bases = await knowledgeBaseManager.getKnowledgeBases();

    if (bases.length === 0) {
      const created = await knowledgeBaseManager.createKnowledgeBase({
        name: "默认知识库",
        description: "系统默认知识库",
        type: "general",
      });
      bases = [created];
    }

    const counts = await getDocumentCounts();
    const knowledgeBases = bases.map((base) =>
      toLegacyKnowledgeBase(base, counts.get(base.id) || 0),
    );

    return NextResponse.json({
      success: true,
      knowledgeBases,
      total: knowledgeBases.length,
    });
  } catch (error) {
    console.error("[Knowledge Bases] 获取知识库列表失败:", error);
    return NextResponse.json({ success: false, error: "获取知识库列表失败" }, { status: 500 });
  }
}

// POST: 创建新知识库
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { name, description, type } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: "知识库名称不能为空" }, { status: 400 });
    }

    const normalizedName = String(name).trim();
    const existing = await knowledgeBaseManager.getKnowledgeBases();
    if (existing.some((base) => base.name === normalizedName)) {
      return NextResponse.json({ error: "知识库名称已存在" }, { status: 400 });
    }

    const created = await knowledgeBaseManager.createKnowledgeBase({
      name: normalizedName,
      description: description ? String(description).trim() : "",
      type: type === "specific" ? "specific" : "general",
      modifiedBy: body.modifiedBy ? String(body.modifiedBy) : undefined,
    });

    return NextResponse.json({
      success: true,
      knowledgeBase: toLegacyKnowledgeBase(created, 0),
      message: "知识库创建成功",
    });
  } catch (error) {
    console.error("[Knowledge Bases] 创建知识库失败:", error);
    return NextResponse.json({ success: false, error: "创建知识库失败" }, { status: 500 });
  }
}

// PUT: 更新知识库
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, name, description, type } = body;

    if (!id) {
      return NextResponse.json({ error: "缺少知识库ID" }, { status: 400 });
    }

    const existing = await knowledgeBaseManager.getKnowledgeBaseById(String(id));
    if (!existing) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    const normalizedName = name ? String(name).trim() : undefined;
    if (normalizedName) {
      const bases = await knowledgeBaseManager.getKnowledgeBases();
      if (bases.some((base) => base.id !== String(id) && base.name === normalizedName)) {
        return NextResponse.json({ error: "知识库名称已存在" }, { status: 400 });
      }
    }

    const updated = await knowledgeBaseManager.updateKnowledgeBase(String(id), {
      ...(normalizedName ? { name: normalizedName } : {}),
      ...(description !== undefined ? { description: String(description).trim() } : {}),
      ...(type !== undefined ? { type: String(type) } : {}),
    });

    if (!updated) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    const counts = await getDocumentCounts();
    return NextResponse.json({
      success: true,
      knowledgeBase: toLegacyKnowledgeBase(updated, counts.get(updated.id) || 0),
      message: "知识库更新成功",
    });
  } catch (error) {
    console.error("[Knowledge Bases] 更新知识库失败:", error);
    return NextResponse.json({ success: false, error: "更新知识库失败" }, { status: 500 });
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

    const existing = await knowledgeBaseManager.getKnowledgeBaseById(id);
    if (!existing) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    await knowledgeBaseManager.deleteKnowledgeBase(id);

    return NextResponse.json({ success: true, message: "知识库删除成功" });
  } catch (error) {
    console.error("[Knowledge Bases] 删除知识库失败:", error);
    return NextResponse.json({ success: false, error: "删除知识库失败" }, { status: 500 });
  }
}
