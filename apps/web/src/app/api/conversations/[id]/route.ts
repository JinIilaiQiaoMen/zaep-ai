import { parseBody } from "@/lib/api-utils";
import { getUserFromRequest } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { chatSessionManager } from "@/storage/database/chatSessionManager";

/**
 * 会话级接口统一要求登录，并按 user_id 做归属校验。
 * 不属于当前用户的会话一律返回 404（而非 403），避免通过状态码枚举他人会话是否存在。
 */

async function requireUser(request: NextRequest) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ success: false, error: "未登录" }, { status: 401 }),
    } as const;
  }
  return { user, response: null } as const;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.user) return auth.response;

  try {
    const { id } = await params;
    const session = await chatSessionManager.getSessionById(id, auth.user.id);

    if (!session) {
      return NextResponse.json({
        success: false,
        error: "对话不存在",
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      conversation: {
        id: session.id,
        title: session.title,
        agentId: session.agentId,
        agentName: session.agentName,
        lastMessage: session.lastMessage,
        timestamp: session.createdAt.toISOString(),
        updatedAt: (session.updatedAt ?? session.createdAt).toISOString(),
        messageCount: session.messageCount,
        messages: session.messages,
      },
    });
  } catch (error) {
    console.error("[conversations] 获取对话详情失败:", error);
    return NextResponse.json({
      success: false,
      error: "获取对话详情失败",
    }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.user) return auth.response;

  try {
    const { id } = await params;
    const deleted = await chatSessionManager.deleteSession(id, auth.user.id);

    if (!deleted) {
      return NextResponse.json({
        success: false,
        error: "对话不存在",
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "对话已删除",
    });
  } catch (error) {
    console.error("[conversations] 删除对话失败:", error);
    return NextResponse.json({
      success: false,
      error: "删除对话失败",
    }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.user) return auth.response;

  try {
    const { id } = await params;
    const { title, lastMessage, messages } = await parseBody(request);

    const updated = await chatSessionManager.updateSession(id, auth.user.id, {
      title,
      lastMessage,
      messages: Array.isArray(messages) ? messages : undefined,
    });

    if (!updated) {
      return NextResponse.json({
        success: false,
        error: "对话不存在",
      }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      conversation: {
        id: updated.id,
        title: updated.title,
        agentId: updated.agentId,
        agentName: updated.agentName,
        lastMessage: updated.lastMessage,
        timestamp: updated.createdAt.toISOString(),
        updatedAt: (updated.updatedAt ?? updated.createdAt).toISOString(),
        messageCount: updated.messageCount,
        messages: updated.messages,
      },
    });
  } catch (error) {
    console.error("[conversations] 更新对话失败:", error);
    return NextResponse.json({
      success: false,
      error: "更新对话失败",
    }, { status: 500 });
  }
}
