import { taskScheduler, type ScheduledTask } from "./task-scheduler";
import { getAppBaseUrl } from '@/lib/app-url';
import { taskManager } from "@/storage/database";

const API_BASE = getAppBaseUrl();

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

async function executeXhsAutoReply(task: ScheduledTask): Promise<{
  success: boolean;
  checked?: number;
  replied?: number;
  error?: string;
}> {
  try {
    const res = await fetch(`${API_BASE}/api/xiaohongshu/auto-reply/scheduled`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "run" }),
    });

    if (!res.ok) {
      return { success: false, error: `小红书自动回复API返回 ${res.status}` };
    }

    const data = await res.json();
    return {
      success: data.success,
      checked: data.checked,
      replied: data.replied,
      error: data.error,
    };
  } catch (e: any) {
    return { success: false, error: e.message || "小红书自动回复执行失败" };
  }
}

async function createTaskRecord(task: ScheduledTask, result: any) {
  try {
    let description = '';
    let title = `[定时推送] ${task.name}`;

    if (result.results && result.results.length > 0) {
      const results = result.results.slice(0, 10);
      const summaryText = results.map((r: any, i: number) =>
        `${i + 1}. ${r.title || "无标题"}\n   ${r.snippet || ""}\n   ${r.url || ""}`
      ).join("\n\n");
      description = `定时任务执行结果\n\n${summaryText}`;
    } else if (result.checked !== undefined) {
      title = `[小红书自动回复] ${task.name}`;
      description = `小红书自动回复任务执行结果\n\n检查通知: ${result.checked} 条\n回复评论: ${result.replied || 0} 条\n${result.error ? `错误: ${result.error}` : ''}`;
    } else {
      description = `定时任务执行完成\n\n${result.error ? `错误: ${result.error}` : ''}`;
    }

    const newTask = await taskManager.createTask({
      title,
      description,
      priority: "medium",
      status: "completed",
      // taskManager 的 PostgreSQL 契约没有 tags 列：标签写入 metadata，避免类型漂移
      metadata: { tags: ["scheduled", "auto"] },
      createdBy: "scheduler",
    });

    return newTask;
  } catch (e) {
    console.error("[Scheduler] 创建任务记录失败:", e);
    return null;
  }
}

function isXhsAutoReplyTask(task: ScheduledTask): boolean {
  const lowerName = task.name.toLowerCase();
  const lowerContent = (task.taskContent || '').toLowerCase();
  return (
    lowerName.includes('小红书') ||
    lowerName.includes('xiaohongshu') ||
    lowerName.includes('xhs') ||
    lowerContent.includes('小红书') ||
    lowerContent.includes('自动回复') ||
    lowerContent.includes('xiaohongshu')
  );
}

export async function startScheduler() {
  if (taskScheduler.getTasks().length > 0) return;

  taskScheduler.start(async (task: ScheduledTask) => {
    console.log(`[Scheduler] 执行定时任务: ${task.name}`);

    let result: any;

    if (isXhsAutoReplyTask(task)) {
      result = await executeXhsAutoReply(task);
      if (result.success) {
        console.log(`[Scheduler] 小红书自动回复完成: 检查 ${result.checked} 条, 回复 ${result.replied} 条`);
      } else {
        console.error(`[Scheduler] 小红书自动回复失败: ${result.error}`);
      }
    } else {
      result = await executeScheduledSearch(task);
      if (result.success && result.results && result.results.length > 0) {
        console.log(`[Scheduler] 搜索完成: ${result.count} 条结果`);
      } else {
        console.error(`[Scheduler] 搜索失败: ${result.error}`);
      }
    }

    await createTaskRecord(task, result);
    console.log(`[Scheduler] 任务记录已创建: ${task.name}`);
  });
}

export { taskScheduler };
export default taskScheduler;
