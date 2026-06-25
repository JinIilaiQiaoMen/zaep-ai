/**
 * 任务队列模块
 * 提供后台任务管理和执行能力
 */

import { getDb } from "@/lib/coze-compat";
import { eq, and, inArray, sql, desc } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";

/**
 * 任务状态
 */
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

/**
 * 任务优先级
 */
export type TaskPriority = 'high' | 'medium' | 'low';

/**
 * 任务处理器函数类型
 */
export type TaskHandler<T = unknown> = (
  taskId: string,
  payload: T,
  context: TaskContext
) => Promise<void>;

/**
 * 任务上下文
 */
export interface TaskContext {
  updateProgress: (progress: number, message?: string) => Promise<void>;
  log: (message: string) => void;
  checkCancelled: () => boolean;
}

/**
 * 任务队列配置
 */
export interface TaskQueueConfig {
  maxConcurrent: number;
  retryLimit: number;
  retryDelay: number;
  taskTimeout: number;
}

/**
 * 默认配置
 */
const defaultConfig: TaskQueueConfig = {
  maxConcurrent: 3,
  retryLimit: 3,
  retryDelay: 5000,
  taskTimeout: 300000, // 5分钟
};

/**
 * 任务队列类
 */
export class TaskQueue {
  private config: TaskQueueConfig;
  private handlers: Map<string, TaskHandler> = new Map();
  private runningTasks: Map<string, AbortController> = new Map();
  private isProcessing: boolean = false;
  private processingInterval: NodeJS.Timeout | null = null;

  constructor(config: Partial<TaskQueueConfig> = {}) {
    this.config = { ...defaultConfig, ...config };
  }

  /**
   * 注册任务处理器
   */
  registerHandler<T>(taskType: string, handler: TaskHandler<T>): void {
    this.handlers.set(taskType, handler as TaskHandler);
  }

  /**
   * 启动队列处理
   */
  start(): void {
    if (this.isProcessing) return;
    
    this.isProcessing = true;
    
    // 定期检查待处理任务
    this.processingInterval = setInterval(() => {
      this.processQueue().catch(error => {
        console.error('[TaskQueue] Process error:', error);
      });
    }, 5000); // 每5秒检查一次

    // 立即执行一次
    this.processQueue().catch(error => {
      console.error('[TaskQueue] Initial process error:', error);
    });
  }

  /**
   * 停止队列处理
   */
  stop(): void {
    this.isProcessing = false;
    
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }

    // 取消所有运行中的任务
    for (const [taskId, controller] of this.runningTasks) {
      controller.abort();
    }
    this.runningTasks.clear();
  }

  /**
   * 添加任务到队列
   */
  async addTask<T>(options: {
    type: string;
    name: string;
    payload: T;
    priority?: TaskPriority;
    scheduledAt?: Date;
  }): Promise<string> {
    const db = await getDb(schema);
    
    const taskData = schema.insertCrawlerTaskSchema.parse({
      name: options.name,
      targetUrl: '', // 任务类型不同，可能不需要URL
      taskType: options.type,
      status: 'pending',
      config: {
        payload: options.payload,
        priority: options.priority || 'medium',
        scheduledAt: options.scheduledAt?.toISOString(),
      },
      createdBy: 'task-queue',
    });
    
    const [task] = await db.insert(schema.crawlerTasks).values(taskData).returning();

    return task.id;
  }

  /**
   * 取消任务
   */
  async cancelTask(taskId: string): Promise<boolean> {
    const db = await getDb(schema);
    
    // 检查是否在运行中
    const controller = this.runningTasks.get(taskId);
    if (controller) {
      controller.abort();
    }

    // 更新数据库状态
    const result = await db.update(schema.crawlerTasks)
      .set({ status: 'cancelled' as TaskStatus, completedAt: new Date() })
      .where(and(
        eq(schema.crawlerTasks.id, taskId),
        inArray(schema.crawlerTasks.status, ['pending', 'running'])
      ))
      .returning();

    return result.length > 0;
  }

  /**
   * 获取任务状态
   */
  async getTaskStatus(taskId: string): Promise<{
    status: TaskStatus;
    progress?: number;
    message?: string;
    result?: unknown;
    error?: string;
  } | null> {
    const db = await getDb(schema);
    
    const task = await db.query.crawlerTasks.findFirst({
      where: eq(schema.crawlerTasks.id, taskId),
    });

    if (!task) return null;

    return {
      status: task.status as TaskStatus,
      progress: (task.config as any)?.progress,
      message: (task.config as any)?.message,
      result: task.config as any,
      error: task.error || undefined,
    };
  }

  /**
   * 处理队列
   */
  private async processQueue(): Promise<void> {
    if (!this.isProcessing) return;

    // 检查是否达到并发限制
    if (this.runningTasks.size >= this.config.maxConcurrent) {
      return;
    }

    const db = await getDb(schema);

    // 获取待处理的任务
    const pendingTasks = await db.query.crawlerTasks.findMany({
      where: eq(schema.crawlerTasks.status, 'pending'),
      limit: this.config.maxConcurrent - this.runningTasks.size,
      orderBy: [desc(schema.crawlerTasks.createdAt)],
    });

    for (const task of pendingTasks) {
      // 检查是否已达到并发限制
      if (this.runningTasks.size >= this.config.maxConcurrent) {
        break;
      }

      // 检查是否有处理器
      const handler = this.handlers.get(task.taskType);
      if (!handler) {
        console.warn(`[TaskQueue] No handler for task type: ${task.taskType}`);
        continue;
      }

      // 开始执行任务
      this.executeTask(task.id, task.taskType, handler).catch(error => {
        console.error(`[TaskQueue] Task ${task.id} execution error:`, error);
      });
    }
  }

  /**
   * 执行单个任务
   */
  private async executeTask(
    taskId: string,
    taskType: string,
    handler: TaskHandler
  ): Promise<void> {
    const db = await getDb(schema);
    
    // 创建取消控制器
    const controller = new AbortController();
    this.runningTasks.set(taskId, controller);

    // 获取任务详情
    const task = await db.query.crawlerTasks.findFirst({
      where: eq(schema.crawlerTasks.id, taskId),
    });

    if (!task) {
      this.runningTasks.delete(taskId);
      return;
    }

    const config = task.config as any || {};
    const payload = config.payload || {};
    let retryCount = config.retryCount || 0;

    // 更新任务状态为运行中
    await db.update(schema.crawlerTasks)
      .set({ 
        status: 'running' as TaskStatus, 
        startedAt: new Date(),
        config: { ...config, startedAt: new Date().toISOString() }
      })
      .where(eq(schema.crawlerTasks.id, taskId));

    // 创建任务上下文
    const context: TaskContext = {
      updateProgress: async (progress: number, message?: string) => {
        const currentTask = await db.query.crawlerTasks.findFirst({
          where: eq(schema.crawlerTasks.id, taskId),
        });
        if (currentTask) {
          await db.update(schema.crawlerTasks)
            .set({
              config: {
                ...(currentTask.config as any || {}),
                progress,
                message,
              }
            })
            .where(eq(schema.crawlerTasks.id, taskId));
        }
      },
      log: (message: string) => {
// // console.log(`[Task ${taskId}] ${message}`);
      },
      checkCancelled: () => controller.signal.aborted,
    };

    try {
      // 设置超时
      const timeoutId = setTimeout(() => {
        controller.abort();
      }, this.config.taskTimeout);

      // 执行处理器
      await handler(taskId, payload, context);

      clearTimeout(timeoutId);

      // 检查是否被取消
      if (controller.signal.aborted) {
        await db.update(schema.crawlerTasks)
          .set({ status: 'cancelled' as TaskStatus, completedAt: new Date() })
          .where(eq(schema.crawlerTasks.id, taskId));
      } else {
        // 标记完成
        await db.update(schema.crawlerTasks)
          .set({ 
            status: 'completed' as TaskStatus, 
            completedAt: new Date(),
            config: { ...config, completedAt: new Date().toISOString() }
          })
          .where(eq(schema.crawlerTasks.id, taskId));
      }
    } catch (error: any) {
      console.error(`[TaskQueue] Task ${taskId} failed:`, error);

      // 检查是否需要重试
      if (retryCount < this.config.retryLimit && !controller.signal.aborted) {
        retryCount++;
        
        // 更新重试次数
        await db.update(schema.crawlerTasks)
          .set({
            status: 'pending' as TaskStatus,
            config: { ...config, retryCount, lastError: error.message },
          })
          .where(eq(schema.crawlerTasks.id, taskId));
      } else {
        // 标记失败
        await db.update(schema.crawlerTasks)
          .set({
            status: 'failed' as TaskStatus,
            error: error.message || '任务执行失败',
            completedAt: new Date(),
          })
          .where(eq(schema.crawlerTasks.id, taskId));
      }
    } finally {
      this.runningTasks.delete(taskId);
    }
  }

  /**
   * 获取队列统计
   */
  async getStats(): Promise<{
    pending: number;
    running: number;
    completed: number;
    failed: number;
  }> {
    const db = await getDb(schema);

    const [pending, running, completed, failed] = await Promise.all([
      db.query.crawlerTasks.findMany({
        where: eq(schema.crawlerTasks.status, 'pending'),
        columns: { id: true },
      }),
      db.query.crawlerTasks.findMany({
        where: eq(schema.crawlerTasks.status, 'running'),
        columns: { id: true },
      }),
      db.query.crawlerTasks.findMany({
        where: eq(schema.crawlerTasks.status, 'completed'),
        columns: { id: true },
      }),
      db.query.crawlerTasks.findMany({
        where: eq(schema.crawlerTasks.status, 'failed'),
        columns: { id: true },
      }),
    ]);

    return {
      pending: pending.length,
      running: running.length,
      completed: completed.length,
      failed: failed.length,
    };
  }
}

/**
 * 全局任务队列实例
 */
export const taskQueue = new TaskQueue();

/**
 * 初始化任务队列
 */
export function initTaskQueue(): void {
  // 注册采集任务处理器
  taskQueue.registerHandler('crawler', async (taskId, payload, context) => {
    const { url, options } = payload as { url: string; options?: any };
    
    context.log(`Starting crawler task for: ${url}`);
    
    // 动态导入采集逻辑
    const { executeCrawl } = await import('@/lib/crawler-executor');
    await executeCrawl(taskId, url, options || {}, context);
  });

  // 注册批量处理任务处理器
  taskQueue.registerHandler('batch', async (taskId, payload, context) => {
    const { items, processor } = payload as { items: any[]; processor: string };
    
    context.log(`Starting batch task with ${items.length} items`);
    
    const total = items.length;
    let processed = 0;
    
    for (const item of items) {
      if (context.checkCancelled()) {
        context.log('Batch task cancelled');
        break;
      }
      
      // 处理单个项目
      // 这里可以根据 processor 类型调用不同的处理逻辑
      processed++;
      await context.updateProgress(
        Math.round((processed / total) * 100),
        `已处理 ${processed}/${total}`
      );
    }
  });

  // 启动队列
  taskQueue.start();
  
// // console.log('[TaskQueue] Initialized and started');
}
