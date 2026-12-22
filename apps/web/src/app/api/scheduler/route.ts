import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getAppBaseUrl } from '@/lib/app-url';
import { taskScheduler, startScheduler } from "@/lib/scheduler";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function GET() {
  try {
    const tasks = taskScheduler.getTasks();
    return NextResponse.json({
      success: true,
      data: {
        tasks,
        total: tasks.length,
        status: "running",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, taskId, task } = body;

    if (action === "start") {
      startScheduler();
      return NextResponse.json({ success: true, message: "调度器已启动" });
    }

    if (action === "trigger" && taskId) {
      const tasks = taskScheduler.getTasks();
      const targetTask = tasks.find((t) => t.id === taskId || t.workflowId === taskId || t.taskId === taskId);
      if (!targetTask) {
        return NextResponse.json({ success: false, error: "任务未找到" }, { status: 404 });
      }

      const API_BASE = getAppBaseUrl();
      const res = await fetch(`${API_BASE}/api/web-search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: targetTask.taskContent,
          count: targetTask.searchCount || 10,
          needSummary: true,
        }),
      });

      const data = await res.json();
      const items = data?.data?.webItems || data?.webItems || [];

      return NextResponse.json({
        success: true,
        message: `已触发任务: ${targetTask.name}`,
        data: {
          results: items,
          count: items.length,
          query: targetTask.taskContent,
        },
      });
    }

    if (action === "add" && task) {
      startScheduler();
      taskScheduler.addTask({
        id: task.id || `sched-${Date.now()}`,
        name: task.name,
        description: task.description,
        cronExpression: task.cronExpression,
        taskContent: task.taskContent,
        searchCount: task.searchCount || 10,
        status: task.status || "active",
        createdAt: new Date().toISOString(),
      });
      return NextResponse.json({ success: true, message: "任务已添加" });
    }

    if (action === "remove" && taskId) {
      taskScheduler.removeTask(taskId);
      return NextResponse.json({ success: true, message: "任务已移除" });
    }

    return NextResponse.json({ success: false, error: "无效的操作" }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
