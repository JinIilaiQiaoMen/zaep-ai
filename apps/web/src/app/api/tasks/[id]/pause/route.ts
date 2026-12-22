import { NextRequest, NextResponse } from "next/server";
import { taskManager } from "@/storage/database";
import { taskControl } from "@/lib/task-control";

export const dynamic = "force-dynamic";

/**
 * POST /api/tasks/[id]/pause - 暂停任务
 *
 * 将任务状态置为 paused，并向正在运行的 auto-execute /
 * auto-execute-stream 后台流程发送中断信号，使其提前终止。
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const task = await taskManager.getTaskById(id);
    if (!task) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    if (task.status === "completed") {
      return NextResponse.json(
        { success: false, error: "任务已完成，无法暂停" },
        { status: 409 }
      );
    }

    if (task.status === "failed") {
      return NextResponse.json(
        { success: false, error: "任务已失败，无法暂停" },
        { status: 409 }
      );
    }

    if (task.status === "paused") {
      await taskControl.requestPauseDistributed(id, "用户手动暂停");
      return NextResponse.json({
        success: true,
        message: "任务已处于暂停状态",
        data: { taskId: id, status: "paused" },
      });
    }

    const reason = "用户手动暂停";
    const pausedAt = new Date().toISOString();

    // 先登记中断信号（并同步到 Redis 供其他实例感知），再落库，
    // 避免执行流程在落库间隙继续推进
    await taskControl.requestPauseDistributed(id, reason);

    const existingMetadata = (task.metadata as Record<string, unknown>) || {};
    const updated = await taskManager.updateTask(id, {
      status: "paused",
      metadata: {
        ...existingMetadata,
        pausedAt,
        pauseReason: reason,
        progressMessage: "任务已暂停",
      },
    });

    return NextResponse.json({
      success: true,
      message: "任务已暂停",
      data: {
        taskId: id,
        status: "paused",
        pausedAt,
        task: updated,
      },
    });
  } catch (error) {
    console.error("Failed to pause task:", error);
    return NextResponse.json({ error: "暂停任务失败" }, { status: 500 });
  }
}