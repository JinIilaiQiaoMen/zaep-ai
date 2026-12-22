/**
 * 暂停接口集成测试
 *
 * 覆盖范围（跨模块）：
 *   POST /api/tasks/[id]/pause  →  真实路由处理器
 *                              →  真实 @/lib/task-control 中断信号
 *                              →  内存任务存储（仅打桩存储边界）
 *
 * 说明：@/storage/database 的运行时实现目前是占位实现（未真正落库），
 * 因此这里只在「存储边界」打桩，其余链路（路由 / 信号登记 / 状态机）均为真实代码。
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignedAgentId?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const h = vi.hoisted(() => {
  const store = new Map<string, TaskRecord>();
  const updateCalls: Array<[string, Partial<TaskRecord>]> = [];
  return {
    store,
    updateCalls,
    taskManager: {
      async getTaskById(id: string) {
        return store.get(id) ?? null;
      },
      async updateTask(id: string, patch: Partial<TaskRecord>) {
        updateCalls.push([id, patch]);
        const current = store.get(id);
        if (!current) return null;
        const next = {
          ...current,
          ...patch,
          metadata: patch.metadata ?? current.metadata,
          updatedAt: new Date(),
        };
        store.set(id, next);
        return next;
      },
    },
  };
});

vi.mock("@/storage/database", () => ({ taskManager: h.taskManager }));

import { POST } from "@/app/api/tasks/[id]/pause/route";
import {
  taskControl,
  resetTaskControl,
  TaskCancelledError,
} from "@/lib/task-control";

function makeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function seedTask(overrides: Partial<TaskRecord> = {}): TaskRecord {
  const task: TaskRecord = {
    id: "t1",
    title: "生成季度经营分析报告",
    description: "汇总季度数据并输出分析结论",
    status: "in_progress",
    priority: "medium",
    assignedAgentId: "agent-leader",
    metadata: { progress: 40, stage: "execution" },
    createdAt: new Date("2026-09-29T00:00:00.000Z"),
    updatedAt: new Date("2026-09-29T00:00:00.000Z"),
    ...overrides,
  };
  h.store.set(task.id, task);
  return task;
}

async function pause(id: string) {
  const response = await POST({} as unknown as Parameters<typeof POST>[0], makeContext(id));
  const body = await response.json();
  return { response, body };
}

describe("集成：POST /api/tasks/[id]/pause", () => {
  beforeEach(() => {
    resetTaskControl();
    h.store.clear();
    h.updateCalls.length = 0;
  });

  it("任务不存在时返回 404，且不写入任何状态", async () => {
    const { response, body } = await pause("missing");

    expect(response.status).toBe(404);
    expect(body.error).toBe("任务不存在");
    expect(h.updateCalls).toHaveLength(0);
  });

  it("已完成的任务返回 409，且不登记中断信号", async () => {
    seedTask({ status: "completed" });

    const { response, body } = await pause("t1");

    expect(response.status).toBe(409);
    expect(body.success).toBe(false);
    expect(h.updateCalls).toHaveLength(0);
    expect(taskControl.isCancelled("t1")).toBe(false);
  });

  it("已失败的任务返回 409", async () => {
    seedTask({ status: "failed" });

    const { response } = await pause("t1");
    expect(response.status).toBe(409);
  });

  it("暂停进行中的任务：状态落库为 paused 且保留原 metadata", async () => {
    seedTask();

    const { response, body } = await pause("t1");

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("paused");

    const stored = h.store.get("t1")!;
    expect(stored.status).toBe("paused");
    expect(stored.metadata.progress).toBe(40);
    expect(stored.metadata.stage).toBe("execution");
    expect(stored.metadata.pauseReason).toBe("用户手动暂停");
    expect(stored.metadata.pausedAt).toBeTruthy();
    expect(stored.metadata.progressMessage).toBe("任务已暂停");

    // 落库参数同样满足契约
    const [id, patch] = h.updateCalls[0];
    expect(id).toBe("t1");
    expect(patch.status).toBe("paused");
  });

  it("暂停后中断信号对执行链路可见（跨模块联动）", async () => {
    seedTask();

    await pause("t1");

    // 执行链路读取的正是同一个单例信号
    expect(taskControl.isCancelled("t1")).toBe(true);
    expect(() => taskControl.throwIfCancelled("t1")).toThrowError(
      TaskCancelledError
    );
    expect(() => taskControl.throwIfCancelled("t1")).toThrowError(
      "用户手动暂停"
    );

    // 其他任务不受影响
    expect(taskControl.isCancelled("t2")).toBe(false);
  });

  it("重复暂停保持 paused 且幂等（不重复落库）", async () => {
    seedTask({ status: "paused" });

    const { response, body } = await pause("t1");

    expect(response.status).toBe(200);
    expect(body.data.status).toBe("paused");
    expect(body.message).toBe("任务已处于暂停状态");
    expect(h.updateCalls).toHaveLength(0);
    expect(taskControl.isCancelled("t1")).toBe(true);
  });

  it("中断信号被清理后，执行链路可恢复正常", async () => {
    seedTask();
    await pause("t1");

    taskControl.clear("t1");

    expect(taskControl.isCancelled("t1")).toBe(false);
    expect(() => taskControl.throwIfCancelled("t1")).not.toThrow();
  });
});
