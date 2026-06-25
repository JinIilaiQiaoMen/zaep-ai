import { NextRequest, NextResponse } from "next/server";
import { chatSessionManager } from "@/storage/database/chatSessionManager";

export async function GET() {
  try {
    const sessions = await chatSessionManager.getSessions({ limit: 100 });

    // 使用 Map 进行高效去重，保留最后出现的版本
    const seen = new Map<string, any>();
    const duplicateIds: string[] = [];
    
    sessions.forEach(session => {
      if (seen.has(session.id)) {
        // 记录重复的ID
        if (!duplicateIds.includes(session.id)) {
          duplicateIds.push(session.id);
        }
      } else {
        seen.set(session.id, session);
      }
    });
    
    if (duplicateIds.length > 0) {
      console.warn(`[去重] 发现 ${duplicateIds.length} 个重复的会话ID:`, duplicateIds.slice(0, 5));
    }
    
    const uniqueConversations = Array.from(seen.values()).map(session => ({
      id: session.id,
      title: session.title,
      agentId: session.agentId,
      agentName: session.agentName,
      lastMessage: session.lastMessage,
      timestamp: session.createdAt.toISOString(),
      messageCount: session.messageCount,
      messages: session.messages,
    }));

    return NextResponse.json({
      success: true,
      conversations: uniqueConversations,
    });
  } catch (error) {
    console.error("获取对话列表失败:", error);
    return NextResponse.json({
      success: true,
      conversations: [],
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { title, agentId, agentName, lastMessage, messages = [] } = await request.json();

    const session = await chatSessionManager.createSession({
      title: title || "新对话",
      agentId: agentId || "default",
      agentName: agentName || "AI助手",
      lastMessage: lastMessage || "",
      messages: messages,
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
        messageCount: session.messageCount,
        messages: session.messages,
      },
    });
  } catch (error) {
    console.error("创建对话失败:", error);
    return NextResponse.json({
      success: false,
      error: "创建对话失败",
    }, { status: 500 });
  }
}