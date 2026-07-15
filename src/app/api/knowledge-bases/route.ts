import { NextRequest, NextResponse } from "next/server";
import { knowledgeBaseManager } from "@/storage/database";
import { withCache, deleteCachePattern } from "@/lib/cache/redis-client";
import { withApiMetrics } from "@/lib/api-metrics";
import fs from "fs";
import path from "path";

const CACHE_KEY_PREFIX = "knowledge-bases";
const CACHE_TTL = 600; // 知识库列表缓存10分钟

function getDocumentCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  try {
    const docsFile = path.join(process.cwd(), "data", "knowledge_documents.json");
    if (fs.existsSync(docsFile)) {
      const docs = JSON.parse(fs.readFileSync(docsFile, "utf-8"));
      if (Array.isArray(docs)) {
        for (const doc of docs) {
          const kbId = (doc as any).knowledgeBaseId || (doc as any).tableName || (doc as any).kbId;
          if (kbId) {
            counts[kbId] = (counts[kbId] || 0) + 1;
          }
        }
      }
    }
  } catch (e) {
    console.error("统计文档数量失败:", e);
  }
  return counts;
}

async function loadJsonKnowledgeBases() {
  try {
    const kbFile = path.join(process.cwd(), "data", "knowledge_bases.json");
    if (fs.existsSync(kbFile)) {
      const data = JSON.parse(fs.readFileSync(kbFile, "utf-8"));
      const docCounts = getDocumentCounts();
      if (Array.isArray(data) && data.length > 0) {
        return data.map((kb: any) => {
          const id = kb.id || kb.tableName;
          return {
            id,
            name: kb.name,
            description: kb.description || "",
            documentCount: docCounts[id] || kb.documentCount || kb.docCount || 0,
            type: kb.type === "general" ? "common" : (kb.type || "common"),
            isActive: kb.isActive !== false,
            createdAt: kb.createdAt ? new Date(kb.createdAt) : new Date(),
            updatedAt: kb.updatedAt ? new Date(kb.updatedAt) : null,
          };
        });
      }
    }
  } catch (e) {
    console.error("加载JSON知识库失败:", e);
  }
  return [];
}

/**
 * GET /api/knowledge-bases - 获取所有知识库
 */
export const GET = withApiMetrics(async () => {
  try {
    const result = await withCache(
      "list",
      async () => {
        let knowledgeBases = await knowledgeBaseManager.getKnowledgeBases();

        if (!knowledgeBases || knowledgeBases.length === 0) {
          const jsonKbs = await loadJsonKnowledgeBases();
          if (jsonKbs.length > 0) {
            for (const kb of jsonKbs) {
              try {
                await knowledgeBaseManager.createKnowledgeBase(kb);
              } catch {}
            }
            knowledgeBases = await knowledgeBaseManager.getKnowledgeBases();
          }
        }

        const docCounts = getDocumentCounts();
        return knowledgeBases.map((kb: any) => ({
          ...kb,
          documentCount: docCounts[kb.id] || kb.documentCount || 0,
        }));
      },
      { keyPrefix: CACHE_KEY_PREFIX, ttl: CACHE_TTL }
    );

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Failed to get knowledge bases:", error);
    return NextResponse.json({ success: false, error: "获取知识库列表失败" }, { status: 500 });
  }
});

/**
 * POST /api/knowledge-bases - 创建知识库
 */
export const POST = withApiMetrics(async (request: NextRequest) => {
  try {
    const body = await request.json();
    const kb = await knowledgeBaseManager.createKnowledgeBase(body);

    // 清除知识库缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);

    return NextResponse.json(kb, { status: 201 });
  } catch (error) {
    console.error("Failed to create knowledge base:", error);
    return NextResponse.json({ error: "创建知识库失败" }, { status: 500 });
  }
});
