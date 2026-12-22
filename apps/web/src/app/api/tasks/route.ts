import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { taskManager, type InsertTask } from "@/storage/database";
import { withCache, deleteCachePattern } from "@/lib/cache/redis-client";
import { withApiMetrics } from "@/lib/api-metrics";
import { parseBody, createErrorResponse } from "@/lib/api-utils";

/** 创建任务入参校验（looseObject：校验已知字段，保留未知键以兼容既有调用方） */
const createTaskSchema = z.looseObject({
  title: z.string().trim().min(1, "任务标题不能为空").max(200),
  description: z.string().max(10000).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  status: z.enum(["pending", "assigned", "in_progress", "completed", "failed"]).optional(),
  assignedAgentId: z.string().max(128).optional(),
  createdBy: z.string().max(128).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const CACHE_KEY_PREFIX = "tasks";
const CACHE_TTL = 60; // 任务列表缓存60秒

/**
 * GET /api/tasks - 获取所有任务
 */
export const GET = withApiMetrics(async () => {
  try {
    let cleanedCount = 0;
    try {
      cleanedCount = await taskManager.cleanupStuckTasks();
      if (cleanedCount > 0) {
        console.log(`[Tasks API] 清理了 ${cleanedCount} 个超时任务`);
      }
    } catch (cleanupError) {
      console.error("[Tasks API] 清理超时任务失败:", cleanupError);
    }

    const result = await withCache(
      "list",
      async () => {
        const tasks = await taskManager.getTasks();
        let stats = null;
        try {
          stats = await taskManager.getTaskStats();
        } catch (statsError) {
          console.error("[Tasks API] 获取任务统计失败:", statsError);
        }
        return {
          data: tasks,
          total: tasks.length,
          stats,
          cleanedCount,
        };
      },
      { keyPrefix: CACHE_KEY_PREFIX, ttl: CACHE_TTL }
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to get tasks:", error);
    return NextResponse.json({ error: "获取任务列表失败", details: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
});

/**
 * POST /api/tasks - 创建任务
 */
export const POST = withApiMetrics(async (request: NextRequest) => {
  try {
    const body = await parseBody(request, createTaskSchema) as Record<string, any>;

    // 如果没有分配智能体，尝试自动分配
    if (!body.assignedAgentId) {
      const availableAgents = await taskManager.getAvailableAgents();
      if (availableAgents.length > 0) {
        // 简单的智能分配逻辑：基于任务描述匹配智能体能力
        // 匹配文本要包含标题，否则只填标题的任务永远匹配不到智能体
        const taskDescription = `${body.title || ""} ${body.description || ""}`.toLowerCase();
        let bestMatch: any = null;
        let maxScore = 0;

        for (const agent of availableAgents) {
          const capabilities = (agent.capabilities as string[]) || [];
          let score = 0;

          // 匹配部门关键词
          if (taskDescription.includes("技术") || taskDescription.includes("开发") || taskDescription.includes("代码")) {
            if (agent.role?.toLowerCase().includes("cto") || agent.role?.toLowerCase().includes("技术")) score += 3;
            if (agent.department?.toLowerCase().includes("研发") || agent.department?.toLowerCase().includes("技术")) score += 2;
          }

          if (taskDescription.includes("产品") || taskDescription.includes("需求")) {
            if (agent.role?.toLowerCase().includes("cpo") || agent.role?.toLowerCase().includes("产品")) score += 3;
            if (agent.department?.toLowerCase().includes("产品")) score += 2;
          }

          if (taskDescription.includes("市场") || taskDescription.includes("推广")) {
            if (agent.role?.toLowerCase().includes("cmo") || agent.role?.toLowerCase().includes("市场")) score += 3;
            if (agent.department?.toLowerCase().includes("市场")) score += 2;
          }

          if (taskDescription.includes("运营") || taskDescription.includes("用户")) {
            if (agent.role?.toLowerCase().includes("coo") || agent.role?.toLowerCase().includes("运营")) score += 3;
            if (agent.department?.toLowerCase().includes("运营")) score += 2;
          }

          if (taskDescription.includes("财务") || taskDescription.includes("预算")) {
            if (agent.role?.toLowerCase().includes("cfo") || agent.role?.toLowerCase().includes("财务")) score += 3;
            if (agent.department?.toLowerCase().includes("财务")) score += 2;
          }

          // 匹配能力标签
          for (const capability of capabilities) {
            if (taskDescription.includes(capability.toLowerCase())) {
              score += 1;
            }
          }

          if (score > maxScore) {
            maxScore = score;
            bestMatch = agent;
          }
        }

        if (bestMatch && maxScore > 0) {
          body.assignedAgentId = bestMatch.id;
          body.status = "assigned";
        } else {
          // 兜底：没有关键词命中时也要分配一个默认智能体，
          // 否则任务会停在"未分配"状态无法推进
          const fallback =
            availableAgents.find((a: any) => (a.role || "").toLowerCase().includes("ceo")) ||
            availableAgents[0];
          if (fallback) {
            body.assignedAgentId = fallback.id;
            body.status = "assigned";
          }
        }
      }
    }

    // body 已通过 looseObject 校验；可缺省字段（description/createdBy 等）由 Manager 补齐默认值，
    // 因此这里按 InsertTask 契约交给真实 PostgreSQL 实现。
    const task = await taskManager.createTask(body as InsertTask);

    // 清除任务列表缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);

    return NextResponse.json({ data: task }, { status: 201 });
  } catch (error) {
    console.error("Failed to create task:", error);
    return createErrorResponse(error, "创建任务失败");
  }
});
