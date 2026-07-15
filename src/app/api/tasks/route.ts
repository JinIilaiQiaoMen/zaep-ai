import { NextRequest, NextResponse } from "next/server";
import { taskManager } from "@/storage/database";
import { withCache, deleteCachePattern } from "@/lib/cache/redis-client";
import { withApiMetrics } from "@/lib/api-metrics";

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
    const body = await request.json();

    // 如果没有分配智能体，尝试自动分配
    if (!body.assignedAgentId) {
      const availableAgents = await taskManager.getAvailableAgents();
      if (availableAgents.length > 0) {
        // 简单的智能分配逻辑：基于任务描述匹配智能体能力
        const taskDescription = body.description?.toLowerCase() || "";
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
        }
      }
    }

    const task = await taskManager.createTask(body);

    // 清除任务列表缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);

    return NextResponse.json({ data: task }, { status: 201 });
  } catch (error) {
    console.error("Failed to create task:", error);
    return NextResponse.json({ error: "创建任务失败" }, { status: 500 });
  }
});
