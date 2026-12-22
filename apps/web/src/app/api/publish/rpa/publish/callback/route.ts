import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  getPublishTaskByIdAnyScope,
  updatePublishTaskStatusAnyScope,
  updateAuthorizationStats,
} from "@/lib/publish/store";

/**
 * RPA发布回调API
 *
 * OpenClaw在发布任务完成后调用此API（内部回调，按 taskId 全局定位任务）
 */

// POST: OpenClaw回调，通知发布结果
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      taskId,
      success,
      url,
      error,
      screenshots
    } = body;

    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }

    const existing = await getPublishTaskByIdAnyScope(taskId);
    if (!existing) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    const task = await updatePublishTaskStatusAnyScope(taskId, {
      status: success ? "success" : "failed",
      completedAt: new Date().toISOString(),
      result: success
        ? { url: url || `发布成功_${new Date().toISOString()}` }
        : { error: error || "发布失败，原因未知" },
    });

    // 更新授权统计
    await updateAuthorizationStats(existing.authorizationId, success);

    return NextResponse.json({
      success: true,
      message: success ? "发布成功" : "发布失败",
      task: {
        id: task?.id ?? taskId,
        status: task?.status,
        result: task?.result,
        completedAt: task?.completedAt,
      },
    });
  } catch (error) {
    console.error("[Publish Callback] POST error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "处理回调失败" }, { status: 500 });
  }
}

// GET: 查询任务状态
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");

    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }

    const task = await getPublishTaskByIdAnyScope(taskId);

    if (!task) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      task,
    });
  } catch (error) {
    console.error("[Publish Callback] GET error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "查询任务失败" }, { status: 500 });
  }
}
