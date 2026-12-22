import { eq, and, SQL } from "drizzle-orm";
import { getDb } from "@/lib/db-client";
import {
  tasks,
  agents,
  insertTaskSchema,
  updateTaskSchema,
} from "./shared/schema";
import type { Task, InsertTask, UpdateTask, Agent } from "./shared/schema";
import * as schema from "./shared/schema";

export class TaskManager {
  /**
   * 创建任务
   */
  async createTask(data: Partial<InsertTask> & Pick<InsertTask, "title">): Promise<Task> {
    const db = await getDb(schema);
    const validated = insertTaskSchema.parse({
      ...data,
      description: data.description ?? "",
      status: data.status ?? "pending",
      priority: data.priority ?? "medium",
      createdBy: data.createdBy ?? "user",
      metadata: data.metadata ?? {},
    });
    const [task] = await db.insert(tasks).values(validated).returning();
    return task;
  }

  /**
   * 获取所有任务
   */
  async getTasks(options: {
    skip?: number;
    limit?: number;
    filters?: Partial<
      Pick<Task, "id" | "assignedAgentId" | "status" | "priority" | "createdBy">
    >;
  } = {}): Promise<Task[]> {
    const { skip = 0, limit = 100, filters = {} } = options;
    const db = await getDb(schema);

    const conditions: SQL[] = [];
    if (filters.id !== undefined) {
      conditions.push(eq(tasks.id, filters.id));
    }
    if (filters.assignedAgentId !== undefined && filters.assignedAgentId !== null) {
      conditions.push(eq(tasks.assignedAgentId, filters.assignedAgentId));
    }
    if (filters.status !== undefined) {
      conditions.push(eq(tasks.status, filters.status));
    }
    if (filters.priority !== undefined) {
      conditions.push(eq(tasks.priority, filters.priority));
    }
    if (filters.createdBy !== undefined) {
      conditions.push(eq(tasks.createdBy, filters.createdBy));
    }

    return db.query.tasks.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      limit,
      offset: skip,
    });
  }

  async getAll(options: { status?: string } = {}): Promise<Task[]> {
    return this.getTasks({
      filters: options.status ? { status: options.status } : {},
    });
  }

  /**
   * 根据ID获取任务
   */
  async getTaskById(id: string): Promise<Task | null> {
    const db = await getDb(schema);
    const task = await db.query.tasks.findFirst({
      where: eq(tasks.id, id),
    });
    return task || null;
  }

  /**
   * 获取待分配的任务
   */
  async getPendingTasks(): Promise<Task[]> {
    const db = await getDb(schema);
    return db.query.tasks.findMany({
      where: eq(tasks.status, "pending"),
    });
  }

  /**
   * 获取智能体的任务
   */
  async getTasksByAgentId(agentId: string): Promise<Task[]> {
    const db = await getDb(schema);
    return db.query.tasks.findMany({
      where: eq(tasks.assignedAgentId, agentId),
    });
  }

  /**
   * 更新任务
   */
  async updateTask(id: string, data: UpdateTask): Promise<Task | null> {
    const db = await getDb(schema);
    const validated = updateTaskSchema.parse(data);

    // 如果状态改为completed，设置完成时间
    if (validated.status === "completed" && !validated.completedAt) {
      validated.completedAt = new Date();
    }

    const [task] = await db
      .update(tasks)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();
    return task || null;
  }

  /**
   * 删除任务
   */
  async deleteTask(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(tasks).where(eq(tasks.id, id)).returning();
    return result.length > 0;
  }

  /**
   * 分配任务给智能体
   */
  async assignTask(taskId: string, agentId: string): Promise<Task | null> {
    const db = await getDb(schema);
    const [task] = await db
      .update(tasks)
      .set({
        assignedAgentId: agentId,
        status: "assigned",
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();
    return task || null;
  }

  /**
   * 开始任务
   */
  async startTask(taskId: string): Promise<Task | null> {
    const db = await getDb(schema);
    const [task] = await db
      .update(tasks)
      .set({
        status: "in_progress",
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();
    return task || null;
  }

  /**
   * 完成任务
   */
  async completeTask(taskId: string): Promise<Task | null> {
    const db = await getDb(schema);
    const [task] = await db
      .update(tasks)
      .set({
        status: "completed",
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();
    return task || null;
  }

  /**
   * 获取可用智能体（用于任务分配）
   */
  async getAvailableAgents(): Promise<Agent[]> {
    const db = await getDb(schema);
    const agentList = await db.query.agents.findMany({
      where: eq(agents.isActive, true),
    });
    return agentList;
  }

  /**
   * 检测并清理超时任务
   * 将超过指定时间仍在进行中的任务标记为失败
   * @param timeoutMs 超时时间（毫秒），默认30分钟
   * @returns 被标记为失败的任务数量
   */
  async cleanupStuckTasks(timeoutMs: number = 30 * 60 * 1000): Promise<number> {
    const db = await getDb(schema);
    const now = new Date();

    const inProgressTasks = await db.query.tasks.findMany({
      where: eq(tasks.status, "in_progress"),
    });

    let cleanedCount = 0;

    for (const task of inProgressTasks) {
      const lastUpdateValue = task.updatedAt || task.createdAt;
      const lastUpdateDate = typeof lastUpdateValue === 'string' 
        ? new Date(lastUpdateValue) 
        : (lastUpdateValue as Date);
      const elapsed = now.getTime() - lastUpdateDate.getTime();

      if (elapsed > timeoutMs) {
        const metadata = (task.metadata as Record<string, unknown>) || {};
        await db.update(tasks)
          .set({
            status: "failed",
            updatedAt: now,
            metadata: {
              ...metadata,
              error: "任务执行超时，已自动标记为失败",
              timeout: true,
              timeoutAt: now.toISOString(),
              executionDuration: elapsed,
            },
          })
          .where(eq(tasks.id, task.id));
        
        cleanedCount++;
        console.log(`[TaskManager] 清理超时任务: ${task.id} (${task.title}), 执行时长: ${Math.round(elapsed / 1000)}秒`);
      }
    }

    return cleanedCount;
  }

  /**
   * 获取任务统计信息（包含超时检测）
   */
  async getTaskStats(): Promise<{
    total: number;
    pending: number;
    assigned: number;
    inProgress: number;
    running: number;
    completed: number;
    failed: number;
    stuck: number;
  }> {
    const allTasks = await this.getTasks({ limit: 1000 });

    const now = Date.now();
    const timeoutMs = 30 * 60 * 1000;

    const stats = {
      total: allTasks.length,
      pending: 0,
      assigned: 0,
      inProgress: 0,
      completed: 0,
      failed: 0,
      stuck: 0,
    };

    for (const task of allTasks) {
      switch (task.status) {
        case "pending":
          stats.pending++;
          break;
        case "assigned":
          stats.assigned++;
          break;
        case "in_progress":
          stats.inProgress++;
          const lastUpdate = task.updatedAt || task.createdAt;
          const lastUpdateTime = lastUpdate ? new Date(lastUpdate).getTime() : now;
          if (now - lastUpdateTime > timeoutMs) {
            stats.stuck++;
          }
          break;
        case "completed":
          stats.completed++;
          break;
        case "failed":
          stats.failed++;
          break;
      }
    }

    return { ...stats, running: stats.inProgress };
  }
}

export const taskManager = new TaskManager();
