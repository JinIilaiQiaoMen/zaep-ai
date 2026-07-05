import { getWorkflows } from "@/storage/database/workflowManager";

export interface ScheduledTask {
  id: string;
  name: string;
  description?: string;
  cronExpression: string;
  taskContent: string;
  searchCount?: number;
  lastRunAt?: string;
  nextRunAt?: string;
  status: "active" | "paused";
  createdAt: string;
  workflowId?: string;
  taskId?: string;
}

type CronPart = string;
type CronParts = [CronPart, CronPart, CronPart, CronPart, CronPart];

function parseCron(expr: string): CronParts {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error(`Invalid cron expression: ${expr}, expected 5 parts`);
  }
  return parts as CronParts;
}

function matchCronPart(value: number, part: string, min: number, max: number): boolean {
  if (part === "*") return true;

  const parts = part.split(",");
  for (const p of parts) {
    if (p.includes("/")) {
      const [range, step] = p.split("/");
      const stepVal = parseInt(step, 10);
      let start = min, end = max;
      if (range !== "*") {
        const [s, e] = range.split("-").map((n) => parseInt(n, 10));
        start = s;
        end = e ?? max;
      }
      for (let v = start; v <= end; v += stepVal) {
        if (v === value) return true;
      }
    } else if (p.includes("-")) {
      const [s, e] = p.split("-").map((n) => parseInt(n, 10));
      if (value >= s && value <= e) return true;
    } else {
      if (parseInt(p, 10) === value) return true;
    }
  }
  return false;
}

function shouldRunAt(cronExpr: string, date: Date): boolean {
  try {
    const parts = parseCron(cronExpr);
    const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

    return (
      matchCronPart(date.getMinutes(), minute, 0, 59) &&
      matchCronPart(date.getHours(), hour, 0, 23) &&
      matchCronPart(date.getDate(), dayOfMonth, 1, 31) &&
      matchCronPart(date.getMonth() + 1, month, 1, 12) &&
      matchCronPart(date.getDay(), dayOfWeek, 0, 6)
    );
  } catch {
    return false;
  }
}

function getNextRunTime(cronExpr: string, from: Date = new Date()): Date {
  const next = new Date(from.getTime() + 60 * 1000);
  next.setSeconds(0);
  next.setMilliseconds(0);

  const maxIterations = 366 * 24 * 60;
  for (let i = 0; i < maxIterations; i++) {
    if (shouldRunAt(cronExpr, next)) {
      return next;
    }
    next.setMinutes(next.getMinutes() + 1);
  }
  return next;
}

class TaskScheduler {
  private tasks: Map<string, ScheduledTask> = new Map();
  private timer: ReturnType<typeof setInterval> | null = null;
  private isRunning = false;
  private onExecute: ((task: ScheduledTask) => Promise<void>) | null = null;

  start(onExecute: (task: ScheduledTask) => Promise<void>) {
    if (this.isRunning) return;
    this.isRunning = true;
    this.onExecute = onExecute;
    console.log("[TaskScheduler] 调度器启动");

    this.loadTasks();
    this.timer = setInterval(() => this.tick(), 30 * 1000);
    setTimeout(() => this.tick(), 2000);
  }

  stop() {
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    console.log("[TaskScheduler] 调度器停止");
  }

  async loadTasks() {
    try {
      const wfList = await getWorkflows({ filters: { type: "scheduled", status: "active" } });
      const workflows = Array.isArray(wfList) ? wfList : (wfList as any)?.data || [];
      for (const wf of workflows) {
        const cronExpr = wf.triggerConfig?.schedule;
        if (!cronExpr) continue;

        const taskContent = this.extractTaskContent(wf);
        const task: ScheduledTask = {
          id: `sched-${wf.id}`,
          name: wf.name,
          description: wf.description,
          cronExpression: cronExpr,
          taskContent,
          searchCount: 10,
          status: wf.status === "active" ? "active" : "paused",
          createdAt: wf.createdAt || new Date().toISOString(),
          workflowId: wf.id,
        };
        task.nextRunAt = getNextRunTime(cronExpr).toISOString();
        this.tasks.set(task.id, task);
      }
      console.log(`[TaskScheduler] 已加载 ${this.tasks.size} 个定时任务`);
    } catch (e) {
      console.error("[TaskScheduler] 加载任务失败:", e);
    }
  }

  private extractTaskContent(workflow: any): string {
    try {
      const nodes = workflow.nodes || [];
      const searchNode = nodes.find((n: any) => n.type === "http" || n.name?.includes("搜索"));
      if (searchNode?.config?.body?.query) {
        return searchNode.config.body.query;
      }
      if (workflow.description) {
        return workflow.description.replace(/自动执行：/, "").replace(/每天\s*\d{1,2}:\d{2}\s*/, "");
      }
      return workflow.name || "定时任务";
    } catch {
      return workflow.name || "定时任务";
    }
  }

  addTask(task: ScheduledTask) {
    this.tasks.set(task.id, task);
    task.nextRunAt = getNextRunTime(task.cronExpression).toISOString();
    console.log(`[TaskScheduler] 添加定时任务: ${task.name} (${task.cronExpression})`);
  }

  removeTask(id: string) {
    this.tasks.delete(id);
  }

  getTasks(): ScheduledTask[] {
    return Array.from(this.tasks.values());
  }

  private async tick() {
    if (!this.isRunning || !this.onExecute) return;

    const now = new Date();
    for (const task of this.tasks.values()) {
      if (task.status !== "active") continue;

      if (task.lastRunAt) {
        const lastRun = new Date(task.lastRunAt);
        if (now.getTime() - lastRun.getTime() < 50 * 1000) continue;
      }

      if (shouldRunAt(task.cronExpression, now)) {
        console.log(`[TaskScheduler] 触发定时任务: ${task.name}`);
        task.lastRunAt = now.toISOString();
        try {
          await this.onExecute(task);
        } catch (e) {
          console.error(`[TaskScheduler] 任务执行失败 ${task.name}:`, e);
        }
        task.nextRunAt = getNextRunTime(task.cronExpression).toISOString();
      }
    }
  }
}

export const taskScheduler = new TaskScheduler();
