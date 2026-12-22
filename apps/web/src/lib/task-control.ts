/**
 * 任务运行控制 - 中断信号登记表
 *
 * 用于让 /api/tasks/[id]/pause 能够通知正在后台运行的
 * auto-execute / auto-execute-stream 执行流程提前终止。
 *
 * 进程内 Map 是快路径；当部署为多实例（PM2 cluster / 多容器）时，
 * 暂停请求可能落到与执行流程不同的实例上，此时通过 Redis 共享
 * 暂停信号。未配置 Redis 时自动降级为纯进程内语义，行为与之前一致。
 */

import { getRedisClient } from "@/lib/cache/redis-client";

export class TaskCancelledError extends Error {
  constructor(message: string = "任务已被暂停") {
    super(message);
    this.name = "TaskCancelledError";
  }
}

export interface TaskCancellationState {
  cancelled: boolean;
  reason?: string;
  requestedAt: number;
}

/** Redis 暂停信号键前缀 */
const REDIS_PREFIX = "zaep:task:pause:";
/** 暂停信号在 Redis 中的存活时间（秒），超时后自动清理，避免脏数据 */
const REDIS_TTL_SECONDS = 3600;
/** 跨实例轮询最小间隔（毫秒），避免每个事件都打一次 Redis */
const REMOTE_POLL_INTERVAL_MS = 2000;

class TaskControl {
  private states = new Map<string, TaskCancellationState>();
  private lastRemoteCheck = new Map<string, number>();

  requestPause(taskId: string, reason?: string): void {
    this.states.set(taskId, {
      cancelled: true,
      reason,
      requestedAt: Date.now(),
    });
  }

  clear(taskId: string): void {
    this.states.delete(taskId);
    this.lastRemoteCheck.delete(taskId);
  }

  clearAll(): void {
    this.states.clear();
    this.lastRemoteCheck.clear();
  }

  isCancelled(taskId: string): boolean {
    return this.states.get(taskId)?.cancelled === true;
  }

  getState(taskId: string): TaskCancellationState | undefined {
    return this.states.get(taskId);
  }

  throwIfCancelled(taskId: string): void {
    const state = this.states.get(taskId);
    if (state?.cancelled) {
      throw new TaskCancelledError(state.reason || "任务已被暂停");
    }
  }

  // ==================== 跨实例（Redis）支持 ====================

  /**
   * 登记暂停信号并同步到 Redis，使其他实例也能感知
   *
   * Redis 不可用时静默降级为进程内信号，不阻断暂停请求。
   */
  async requestPauseDistributed(taskId: string, reason?: string): Promise<void> {
    this.requestPause(taskId, reason);
    await writeRemotePause(taskId, reason);
  }

  /**
   * 本地 + Redis 联合判断任务是否已被暂停
   *
   * 本地命中直接返回；否则按 REMOTE_POLL_INTERVAL_MS 节流查询 Redis，
   * 命中后回写本地，后续检查即走快路径。
   */
  async isCancelledDistributed(taskId: string): Promise<boolean> {
    if (this.isCancelled(taskId)) {
      return true;
    }

    const now = Date.now();
    const lastCheck = this.lastRemoteCheck.get(taskId) || 0;
    if (now - lastCheck < REMOTE_POLL_INTERVAL_MS) {
      return false;
    }
    this.lastRemoteCheck.set(taskId, now);

    const remote = await readRemotePause(taskId);
    if (remote) {
      this.requestPause(taskId, remote.reason);
      return true;
    }
    return false;
  }

  /** 清除本地与 Redis 的暂停信号 */
  async clearDistributed(taskId: string): Promise<void> {
    this.clear(taskId);
    await clearRemotePause(taskId);
  }

  /**
   * 本地 + Redis 联合判断，命中则抛出 TaskCancelledError
   *
   * 供 auto-execute 等非流式流程在关键节点中断执行。
   */
  async throwIfCancelledDistributed(taskId: string): Promise<void> {
    if (await this.isCancelledDistributed(taskId)) {
      const state = this.getState(taskId);
      throw new TaskCancelledError(state?.reason || "任务已被暂停");
    }
  }
}

async function writeRemotePause(taskId: string, reason?: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    const payload: TaskCancellationState = {
      cancelled: true,
      reason,
      requestedAt: Date.now(),
    };
    await client.set(`${REDIS_PREFIX}${taskId}`, JSON.stringify(payload), {
      EX: REDIS_TTL_SECONDS,
    });
  } catch (error) {
    console.warn(
      `[TaskControl] 写入 Redis 暂停信号失败: ${(error as Error).message}`
    );
  }
}

async function readRemotePause(
  taskId: string
): Promise<TaskCancellationState | null> {
  const client = await getRedisClient();
  if (!client) return null;

  try {
    const raw = await client.get(`${REDIS_PREFIX}${taskId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TaskCancellationState;
    return parsed?.cancelled ? parsed : null;
  } catch (error) {
    console.warn(
      `[TaskControl] 读取 Redis 暂停信号失败: ${(error as Error).message}`
    );
    return null;
  }
}

async function clearRemotePause(taskId: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    await client.del(`${REDIS_PREFIX}${taskId}`);
  } catch (error) {
    console.warn(
      `[TaskControl] 清除 Redis 暂停信号失败: ${(error as Error).message}`
    );
  }
}

let instance: TaskControl | null = null;

export function getTaskControl(): TaskControl {
  if (!instance) {
    instance = new TaskControl();
  }
  return instance;
}

/**
 * 重置中断信号（仅用于测试）
 *
 * 注意：这里清空既有单例的状态，而不是丢弃单例重建。若直接置 null，
 * 其他模块在 import 时捕获的 `taskControl` 引用会与新单例脱节，
 * 导致重置后登记的暂停信号对执行流程不可见。
 */
export function resetTaskControl(): void {
  if (!instance) {
    instance = new TaskControl();
    return;
  }
  instance.clearAll();
}

export const taskControl = getTaskControl();