import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { parseBody } from "@/lib/api-utils";
import { db } from "@/lib/db";
import {
  agents,
  tasks,
  workflowExecutions,
  workflows,
} from "@/storage/database/shared/schema";
import {
  publishContentQueue,
  tradeCustomers,
} from "@/storage/database/shared/persistence-schema";
import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";

/** 最近使用功能（活动流）权威存储：PostgreSQL app_state_records */
const ACTIVITIES_COLLECTION = APP_STATE_COLLECTIONS.DASHBOARD_ACTIVITIES;
const ACTIVITIES_RECORD_ID = "main";

/**
 * 仪表盘统计与最近活动。
 *
 * 数据源统一为 PostgreSQL：
 *   - 活跃智能体 → agents.is_active
 *   - 待处理任务 → tasks.status ∈ (pending, in_progress)
 *   - 客户总数   → trade_customers
 *   - 待审核     → publish_content_queue.status = 'pending'
 *   - 最近活动   → workflow_executions（关联 workflows 取名称）
 * 不再读取 apps/web/data/*.json。
 */
/** 单项查询失败时降级为默认值，避免单个数据源异常导致整个仪表盘 500 */
async function safeQuery<T>(label: string, fn: () => Promise<T>, fallback: T, failures: string[]): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`${label}: ${message}`);
    console.error(`[Dashboard Stats] ${label} failed:`, error);
    return fallback;
  }
}

export async function GET(_request: NextRequest) {
  try {
    const countExpr = sql<number>`count(*)::int`;
    const failures: string[] = [];

    type ActivityItem = {
      id: string;
      title: string;
      href: string;
      timestamp: string;
      type: string;
      details?: unknown;
    };

    const [
      activeAgentRows,
      pendingTaskRows,
      customerRows,
      pendingContentRows,
      recentWorkflowRows,
      activitiesRec,
    ] = await Promise.all([
      safeQuery(
        "activeAgents",
        () =>
          db
            .select({ count: countExpr })
            .from(agents)
            .where(eq(agents.isActive, true)),
        [] as Array<{ count: number }>,
        failures,
      ),
      safeQuery(
        "pendingTasks",
        () =>
          db
            .select({ count: countExpr })
            .from(tasks)
            .where(inArray(tasks.status, ["pending", "in_progress"])),
        [] as Array<{ count: number }>,
        failures,
      ),
      safeQuery(
        "totalCustomers",
        () => db.select({ count: countExpr }).from(tradeCustomers),
        [] as Array<{ count: number }>,
        failures,
      ),
      safeQuery(
        "pendingReview",
        () =>
          db
            .select({ count: countExpr })
            .from(publishContentQueue)
            .where(eq(publishContentQueue.status, "pending")),
        [] as Array<{ count: number }>,
        failures,
      ),
      safeQuery(
        "recentWorkflowRows",
        () =>
          db
            .select({
              id: workflowExecutions.id,
              workflowName: workflows.name,
              triggerBy: workflowExecutions.triggerBy,
              status: workflowExecutions.status,
              startedAt: workflowExecutions.startedAt,
              completedAt: workflowExecutions.completedAt,
              duration: workflowExecutions.duration,
              createdAt: workflowExecutions.createdAt,
            })
            .from(workflowExecutions)
            .leftJoin(workflows, eq(workflowExecutions.workflowId, workflows.id))
            .orderBy(desc(workflowExecutions.startedAt))
            .limit(5),
        [] as Array<{
          id: string;
          workflowName: string | null;
          triggerBy: string | null;
          status: string;
          startedAt: Date | null;
          completedAt: Date | null;
          duration: number | null;
          createdAt: Date;
        }>,
        failures,
      ),
      safeQuery(
        "recentActivities",
        () => getAppState<ActivityItem[]>(ACTIVITIES_COLLECTION, ACTIVITIES_RECORD_ID),
        null,
        failures,
      ),
    ]);

    const stats = {
      activeAgents: activeAgentRows[0]?.count ?? 0,
      pendingTasks: pendingTaskRows[0]?.count ?? 0,
      totalCustomers: customerRows[0]?.count ?? 0,
      pendingReview: pendingContentRows[0]?.count ?? 0,
    };

    const recentActivities = recentWorkflowRows.map((row) => ({
      id: row.id,
      agentName: row.triggerBy || "系统",
      taskName: row.workflowName || "工作流执行",
      status: row.status,
      startTime: (row.startedAt ?? row.createdAt).toISOString(),
      endTime: row.completedAt?.toISOString(),
      duration: row.duration ?? 0,
    }));

    const recentUsedData = (activitiesRec?.payload ?? [])
      .slice()
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6)
      .map((item) => ({
        id: item.id,
        title: item.title,
        href: item.href,
        timestamp: item.timestamp,
        type: item.type,
        details: item.details,
      }));

    return NextResponse.json(
      {
        success: true,
        stats,
        recentActivities,
        recentUsed: recentUsedData,
        timestamp: new Date().toISOString(),
        // 数据源降级时暴露失败项，便于定位（正常时为空数组）
        ...(failures.length > 0 ? { degradedSources: failures } : {}),
      },
      {
        // 认证用户的统计结果不允许被共享缓存复用
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    console.error("[Dashboard Stats] Error:", error);
    return NextResponse.json({ error: "获取统计数据失败" }, { status: 500 });
  }
}

// 记录用户活动
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { title, href, type, details } = body;

    const activitiesRec = await getAppState<any[]>(ACTIVITIES_COLLECTION, ACTIVITIES_RECORD_ID);
    const activities = activitiesRec?.payload ?? [];

    const newActivity = {
      id: `activity_${Date.now()}`,
      title,
      href,
      type: type || "feature",
      details: details || {},
      timestamp: new Date().toISOString(),
    };

    // 去重：如果已存在相同的功能，更新时间戳
    const existingIndex = activities.findIndex(a => a.href === href);
    if (existingIndex >= 0) {
      activities[existingIndex] = { ...activities[existingIndex], ...newActivity, id: activities[existingIndex].id };
    } else {
      activities.unshift(newActivity);
    }

    // 只保留最近20条
    const trimmedActivities = activities.slice(0, 20);

    // 保存到 PostgreSQL app_state_records
    await putAppState(ACTIVITIES_COLLECTION, ACTIVITIES_RECORD_ID, trimmedActivities);

    return NextResponse.json({ success: true, activity: newActivity });
  } catch (error) {
    console.error("[Dashboard Activity] Error:", error);
    return NextResponse.json({ error: "记录活动失败" }, { status: 500 });
  }
}
