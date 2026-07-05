import { taskScheduler, type ScheduledTask } from "./task-scheduler";
import { taskManager } from "@/storage/database";

const API_BASE = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:5002";

async function executeScheduledSearch(task: ScheduledTask): Promise<{
  success: boolean;
  results?: any[];
  count?: number;
  error?: string;
}> {
  try {
    const query = task.taskContent;
    const count = task.searchCount || 10;

    const res = await fetch(`${API_BASE}/api/web-search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, count, needSummary: true }),
    });

    if (!res.ok) {
      return { success: false, error: `搜索API返回 ${res.status}` };
    }

    const data = await res.json();
    const items = data?.data?.webItems || data?.webItems || [];

    return {
      success: true,
      results: items,
      count: items.length,
    };
  } catch (e: any) {
    return { success: false, error: e.message || "搜索失败" };
  }
}

async function createTaskRecord(task: ScheduledTask, searchResult: any) {
  try {
    const results = searchResult.results || [];
    const summaryText = results.slice(0, 10).map((r: any, i: number) =>
      `${i + 1}. ${r.title || "无标题"}\n   ${r.snippet || ""}\n   ${r.url || ""}`
    ).join("\n\n");

    const newTask = await taskManager.createTask({
      title: `[定时推送] ${task.name}`,
      description: `定时任务执行结果\n\n${summaryText}`,
      priority: "medium",
      status: "completed",
      tags: ["scheduled", "auto"],
      createdBy: "scheduler",
    });

    return newTask;
  } catch (e) {
    console.error("[Scheduler] 创建任务记录失败:", e);
    return null;
  }
}

export async function startScheduler() {
  if (taskScheduler.getTasks().length > 0) return;

  taskScheduler.start(async (task: ScheduledTask) => {
    console.log(`[Scheduler] 执行定时任务: ${task.name}`);

    const searchResult = await executeScheduledSearch(task);

    if (searchResult.success && searchResult.results && searchResult.results.length > 0) {
      console.log(`[Scheduler] 搜索完成: ${searchResult.count} 条结果`);
      await createTaskRecord(task, searchResult);
      console.log(`[Scheduler] 任务记录已创建: ${task.name}`);
    } else {
      console.error(`[Scheduler] 搜索失败: ${searchResult.error}`);
    }
  });
}

export { taskScheduler };
export default taskScheduler;
