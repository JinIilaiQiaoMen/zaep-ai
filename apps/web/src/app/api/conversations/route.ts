import { parseBody } from "@/lib/api-utils";
import { getUserFromRequest } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { chatSessionManager } from "@/storage/database/chatSessionManager";

/** 列表接口去掉 messages 大字段，避免一次拉全量历史消息拖慢首屏；详情接口再按需加载 */
export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ success: false, error: "未登录" }, { status: 401 });
  }

  try {
    // 管理员首次访问时，把改造前遗留的无主会话归到自己名下，
    // 否则历史对话会因 user_id 为空而在新隔离规则下「消失」。
    if (user.role === "super_admin") {
      try {
        const claimed = await chatSessionManager.claimOrphanSessions(user.id);
        if (claimed > 0) {
          console.log(`[conversations] 已认领 ${claimed} 条历史无主会话 -> ${user.id}`);
        }
      } catch (claimError) {
        console.warn("[conversations] 认领历史会话失败，跳过:", claimError);
      }
    }

    const sessions = await chatSessionManager.getSessions(user.id, { limit: 100 });

    const conversations = sessions.map((session) => ({
      id: session.id,
      title: session.title,
      agentId: session.agentId,
      agentName: session.agentName,
      lastMessage: session.lastMessage,
      timestamp: session.createdAt.toISOString(),
      updatedAt: (session.updatedAt ?? session.createdAt).toISOString(),
      messageCount: session.messageCount,
    }));

    return NextResponse.json({ success: true, conversations });
  } catch (error) {
    // 必须向调用方暴露失败：不能返回 success:true + 空数组，否则前端会把本地缓存清空，
    // 表现为「重新登录后对话数据消失」。
    console.error("[conversations] 获取对话列表失败:", error);
    return NextResponse.json(
      {
        success: false,
        error: "获取对话列表失败",
        conversations: [],
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const user = await getUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ success: false, error: "未登录" }, { status: 401 });
  }

  try {
    const { title, agentId, agentName, lastMessage, messages = [] } = await parseBody(request);

    // 会话归属一律取服务端认证身份，忽略请求体中的任何 userId
    const session = await chatSessionManager.createSession(user.id, {
      title: title || "新对话",
      agentId: agentId || "default",
      agentName: agentName || "AI助手",
      lastMessage: lastMessage || "",
      messages: Array.isArray(messages) ? messages : [],
      organizationId: user.organizationId,
    });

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
    console.error("[conversations] 创建对话失败:", error);
    return NextResponse.json(
      {
        success: false,
        error: "创建对话失败",
      },
      { status: 500 }
    );
  }
}
