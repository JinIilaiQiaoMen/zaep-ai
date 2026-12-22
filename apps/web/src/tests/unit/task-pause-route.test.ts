import { describe, it, expect, beforeEach, vi } from "vitest";

const getTaskById = vi.fn();
const updateTask = vi.fn();

vi.mock("@/storage/database", () => ({
  taskManager: {
    getTaskById: (...args: unknown[]) => getTaskById(...args),
    updateTask: (...args: unknown[]) => updateTask(...args),
  },
}));

import { POST } from "@/app/api/tasks/[id]/pause/route";
import { getTaskControl, resetTaskControl } from "@/lib/task-control";

function makeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

function makeTask(overrides: Record<string, unknown> = {}) {
  return {
    id: "t1",
    title: "测试任务",
    description: "",
    status: "in_progress",
    metadata: { progress: 40 },
    ...overrides,
  };
}

describe("POST /api/tasks/[id]/pause", () => {
  beforeEach(() => {
    resetTaskControl();
    getTaskById.mockReset();
    updateTask.mockReset();
    updateTask.mockImplementation(async (id: string, patch: unknown) => ({
      id,
      ...(patch as object),
    }));
  });

  it("任务不存在时返回 404", async () => {
    getTaskById.mockResolvedValue(null);

    const response = await POST({} as unknown as Parameters<typeof POST>[0], makeContext("missing"));
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("任务不存在");
    expect(updateTask).not.toHaveBeenCalled();
  });

  it("已完成的任务返回 409 且不改变状态", async () => {
    getTaskById.mockResolvedValue(makeTask({ status: "completed" }));

    const response = await POST({} as unknown as Parameters<typeof POST>[0], makeContext("t1"));
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.success).toBe(false);
    expect(updateTask).not.toHaveBeenCalled();
    expect(getTaskControl().isCancelled("t1")).toBe(false);
  });

  it("进行中的任务被置为 paused 并登记中断信号", async () => {
    getTaskById.mockResolvedValue(makeTask());

    const response = await POST({} as unknown as Parameters<typeof POST>[0], makeContext("t1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.status).toBe("paused");
    expect(body.data.pausedAt).toBeTruthy();

    // 中断信号已登记，运行中的执行流程会被终止
    expect(getTaskControl().isCancelled("t1")).toBe(true);

    expect(updateTask).toHaveBeenCalledTimes(1);
    const [updatedId, patch] = updateTask.mock.calls[0] as [
      string,
      { status: string; metadata: Record<string, unknown> },
    ];
    expect(updatedId).toBe("t1");
    expect(patch.status).toBe("paused");
    expect(patch.metadata.pauseReason).toBe("用户手动暂停");
    // 原有 metadata 被保留
    expect(patch.metadata.progress).toBe(40);
  });

  it("重复暂停保持 paused 且幂等", async () => {
    getTaskById.mockResolvedValue(makeTask({ status: "paused" }));

    const response = await POST({} as unknown as Parameters<typeof POST>[0], makeContext("t1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.status).toBe("paused");
    expect(getTaskControl().isCancelled("t1")).toBe(true);
  });
});
