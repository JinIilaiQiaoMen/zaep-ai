import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { taskManager } from "@/storage/database";
import { getRecentExecutions } from "@/storage/database/workflowManager";

/** 统一的任务视图条目（任务表 + 工作流执行记录） */
interface UnifiedTask {
  id: string;
  type: "task" | "workflow";
  title: string;
  description: string;
  status: string;
  priority?: string;
  agentId?: string | null;
  workflowId?: string;
  triggerType?: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  [key: string]: unknown;
}

function toISOString(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** 将数据库任务映射为统一视图条目 */
function mapDbTask(task: any): UnifiedTask {
  return {
    id: task.id,
    type: "task",
    title: task.title || "未命名任务",
    description: task.description || "",
    status: task.status,
    priority: task.priority,
    agentId: task.assignedAgentId ?? null,
    createdBy: task.createdBy,
    metadata: task.metadata ?? null,
    createdAt: toISOString(task.createdAt) || new Date().toISOString(),
    updatedAt: toISOString(task.updatedAt),
    completedAt: toISOString(task.completedAt),
  };
}

/** 将工作流执行记录映射为统一视图条目 */
function mapWorkflowExecution(execution: any): UnifiedTask {
  return {
    id: execution.id,
    type: "workflow",
    title: execution.workflowName || "工作流执行",
    description: `触发方式：${execution.triggerType || "manual"}`,
    status: execution.status,
    workflowId: execution.workflowId,
    triggerType: execution.triggerType,
    createdAt: toISOString(execution.createdAt) || new Date().toISOString(),
  };
}

async function collectUnifiedTasks(): Promise<UnifiedTask[]> {
  const [dbTasks, executions] = await Promise.all([
    taskManager.getTasks().catch((error: unknown) => {
      console.error("[Tasks] 读取任务表失败:", error);
      return [] as any[];
    }),
    getRecentExecutions(200).catch((error: unknown) => {
      console.error("[Tasks] 读取工作流执行记录失败:", error);
      return [] as any[];
    }),
  ]);

  return [
    ...dbTasks.map(mapDbTask),
    ...executions.map(mapWorkflowExecution),
  ];
}

// 获取任务列表（数据库实时数据）
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");

    let allTasks = await collectUnifiedTasks();

    // 按状态过滤
    if (status && status !== "all") {
      allTasks = allTasks.filter(t => t.status === status);
    }

    // 按时间倒序
    allTasks.sort((a, b) => {
      const timeA = new Date(a.createdAt).getTime();
      const timeB = new Date(b.createdAt).getTime();
      return timeB - timeA;
    });

    const total = allTasks.length;
    const tasks = allTasks.slice(offset, offset + limit);

    const stats = {
      total: allTasks.length,
      pending: allTasks.filter(t => t.status === "pending").length,
      inProgress: allTasks.filter(t => t.status === "in_progress" || t.status === "running").length,
      completed: allTasks.filter(t => t.status === "completed").length,
      failed: allTasks.filter(t => t.status === "failed").length,
    };

    return NextResponse.json({
      success: true,
      tasks,
      stats,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total,
      },
    });
  } catch (error) {
    console.error("[Tasks] Error:", error);
    return NextResponse.json({ error: "获取任务列表失败" }, { status: 500 });
  }
}

// 获取单个任务详情
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { taskId } = body;

    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }

    const task = await taskManager.getTaskById(taskId);
    if (task) {
      return NextResponse.json({
        success: true,
        task: mapDbTask(task),
      });
    }

    const executions = await getRecentExecutions(200);
    const execution = executions.find((e: any) => e.id === taskId);

    if (!execution) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      task: mapWorkflowExecution(execution),
    });
  } catch (error) {
    console.error("[Task Detail] Error:", error);
    return NextResponse.json({ error: "获取任务详情失败" }, { status: 500 });
  }
}