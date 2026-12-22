import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { knowledgeBaseManager, agentManager, documentManager } from "@/storage/database";
import { withCache, deleteCachePattern } from "@/lib/cache/redis-client";
import { withApiMetrics } from "@/lib/api-metrics";
import { parseBody, createErrorResponse } from "@/lib/api-utils";

/** 创建知识库入参校验（looseObject：校验已知字段，保留未知键） */
const createKnowledgeBaseSchema = z.looseObject({
  name: z.string().trim().min(1, "知识库名称不能为空").max(200),
  description: z.string().max(5000).optional(),
  type: z.string().max(50).optional(),
});

const CACHE_KEY_PREFIX = "knowledge-bases";
const CACHE_TTL = 600; // 知识库列表缓存10分钟

/**
 * 文档数量从 PostgreSQL documents 表实时统计。
 * 迁移后不再读 data/knowledge_documents.json（本地 JSON 不再是权威来源）。
 */
async function getDocumentCounts(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const documents = await documentManager.getAllDocuments();
  for (const document of documents) {
    const kbId = document.knowledgeBaseId;
    if (kbId) {
      counts[kbId] = (counts[kbId] || 0) + 1;
    }
  }
  return counts;
}

/**
 * 解析智能体绑定的知识库（唯一事实来源：agents.knowledgeBaseId + knowledge_bases）。
 * 数据库无记录时返回 null，不再回退本地 JSON。
 */
async function resolveAgentKnowledgeBase(agentId: string) {
  try {
    const agent = await agentManager.getAgentById(agentId);
    const kbId = (agent as any)?.knowledgeBaseId;
    if (!kbId) return null;

    const kb = await knowledgeBaseManager.getKnowledgeBaseById(kbId);
    if (!kb) return null;

    const docCounts = await getDocumentCounts();
    return {
      ...kb,
      documentCount: docCounts[kb.id] || kb.documentCount || 0,
      agentId,
    };
  } catch (e) {
    console.error("解析智能体知识库失败:", e);
    return null;
  }
}

/**
 * GET /api/knowledge-bases - 获取所有知识库
 * 传 ?agentId= 时仅返回该智能体绑定的知识库
 */
export const GET = withApiMetrics(async (request: NextRequest) => {
  try {
    const agentId = new URL(request.url).searchParams.get("agentId");
    if (agentId) {
      const bound = await withCache(
        "list:agent:" + agentId,
        async () => {
          const kb = await resolveAgentKnowledgeBase(agentId);
          return kb ? [kb] : [];
        },
        { keyPrefix: CACHE_KEY_PREFIX, ttl: CACHE_TTL },
      );
      return NextResponse.json({ success: true, data: bound });
    }

    const result = await withCache(
      "list",
      async () => {
        const knowledgeBases = await knowledgeBaseManager.getKnowledgeBases();
        const docCounts = await getDocumentCounts();
        return knowledgeBases.map((kb: any) => ({
          ...kb,
          documentCount: docCounts[kb.id] || kb.documentCount || 0,
        }));
      },
      { keyPrefix: CACHE_KEY_PREFIX, ttl: CACHE_TTL },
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
    const body = await parseBody(request, createKnowledgeBaseSchema);
    const kb = await knowledgeBaseManager.createKnowledgeBase(body as any);
    const boundAgentId = (body as any).agentId;
    if (boundAgentId) {
      await agentManager.updateAgent(boundAgentId, { knowledgeBaseId: kb.id } as any);
    }

    // 清除知识库缓存
    await deleteCachePattern(CACHE_KEY_PREFIX + ":*");

    return NextResponse.json(kb, { status: 201 });
  } catch (error) {
    console.error("Failed to create knowledge base:", error);
    return createErrorResponse(error, "创建知识库失败");
  }
});
