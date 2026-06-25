import { NextRequest, NextResponse } from "next/server";
import { chatSessionManager } from "@/storage/database/chatSessionManager";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await chatSessionManager.getSessionById(id);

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
        messageCount: session.messageCount,
        messages: session.messages,
      },
    });
  } catch (error) {
    console.error("获取对话详情失败:", error);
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
  try {
    const { id } = await params;
    const deleted = await chatSessionManager.deleteSession(id);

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
    console.error("删除对话失败:", error);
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
  try {
    const { id } = await params;
    const { title, lastMessage, messages } = await request.json();

    const updated = await chatSessionManager.updateSession(id, {
      title,
      lastMessage,
      messages,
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
        messageCount: updated.messageCount,
        messages: updated.messages,
      },
    });
  } catch (error) {
    console.error("更新对话失败:", error);
    return NextResponse.json({
      success: false,
      error: "更新对话失败",
    }, { status: 500 });
  }
}