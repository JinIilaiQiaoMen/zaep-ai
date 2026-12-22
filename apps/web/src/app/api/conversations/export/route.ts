import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const CONVERSATIONS_FILE = path.join(DATA_DIR, "conversations.json");

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolResults?: any[];
  attachments?: any[];
}

interface Conversation {
  id: string;
  title: string;
  agentId?: string;
  agentName?: string;
  messages: Message[];
  timestamp: string;
  createdAt: string;
}

function readConversations(): Conversation[] {
  try {
    if (!fs.existsSync(CONVERSATIONS_FILE)) return [];
    return JSON.parse(fs.readFileSync(CONVERSATIONS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function formatAsMarkdown(conversation: Conversation): string {
  let md = `# ${conversation.title}\n\n`;
  md += `> 导出时间: ${new Date().toLocaleString("zh-CN")}\n`;
  if (conversation.agentName) {
    md += `> 智能体: ${conversation.agentName}\n`;
  }
  md += `> 对话ID: ${conversation.id}\n\n---\n\n`;

  for (const msg of conversation.messages) {
    const time = new Date(msg.timestamp).toLocaleString("zh-CN");
    if (msg.role === "user") {
      md += `### 👤 用户 [${time}]\n\n${msg.content}\n\n`;
    } else {
      md += `### 🤖 ${conversation.agentName || "AI助手"} [${time}]\n\n${msg.content}\n\n`;
    }

    if (msg.toolResults && msg.toolResults.length > 0) {
      md += `**工具调用结果:**\n\n`;
      for (const result of msg.toolResults) {
        md += `\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\`\n\n`;
      }
    }

    if (msg.attachments && msg.attachments.length > 0) {
      md += `**附件:** ${msg.attachments.map((a: any) => a.name).join(", ")}\n\n`;
    }

    md += "---\n\n";
  }

  return md;
}

function formatAsText(conversation: Conversation): string {
  let txt = `${conversation.title}\n${"=".repeat(conversation.title.length)}\n\n`;
  txt += `导出时间: ${new Date().toLocaleString("zh-CN")}\n`;
  if (conversation.agentName) {
    txt += `智能体: ${conversation.agentName}\n`;
  }
  txt += `\n${"-".repeat(50)}\n\n`;

  for (const msg of conversation.messages) {
    const time = new Date(msg.timestamp).toLocaleString("zh-CN");
    const role = msg.role === "user" ? "用户" : (conversation.agentName || "AI助手");
    txt += `[${time}] ${role}:\n${msg.content}\n\n`;
  }

  return txt;
}

function formatAsJson(conversation: Conversation): string {
  return JSON.stringify({
    id: conversation.id,
    title: conversation.title,
    agentName: conversation.agentName,
    exportedAt: new Date().toISOString(),
    messageCount: conversation.messages.length,
    messages: conversation.messages.map(m => ({
      role: m.role,
      content: m.content,
      timestamp: m.timestamp,
      hasToolResults: !!(m.toolResults && m.toolResults.length > 0),
      attachmentCount: m.attachments?.length || 0,
    })),
  }, null, 2);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");
    const format = searchParams.get("format") || "markdown";

    if (!conversationId) {
      throw AppError.validation("缺少 conversationId 参数");
    }

    const conversations = readConversations();
    const conversation = conversations.find(c => c.id === conversationId);

    if (!conversation) {
      throw AppError.notFound("对话不存在");
    }

    let content: string;
    let contentType: string;
    let fileExtension: string;

    switch (format) {
      case "markdown":
      case "md":
        content = formatAsMarkdown(conversation);
        contentType = "text/markdown; charset=utf-8";
        fileExtension = "md";
        break;
      case "text":
      case "txt":
        content = formatAsText(conversation);
        contentType = "text/plain; charset=utf-8";
        fileExtension = "txt";
        break;
      case "json":
        content = formatAsJson(conversation);
        contentType = "application/json; charset=utf-8";
        fileExtension = "json";
        break;
      default:
        throw AppError.validation(`不支持的导出格式: ${format}。支持: markdown, text, json`);
    }

    const userId = request.headers.get("x-user-id") || undefined;
    logAudit({
      userId,
      action: "export_conversation",
      resource: "conversations",
      resourceId: conversationId,
      details: { format, messageCount: conversation.messages.length },
    });

    return new Response(content, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${conversation.title.slice(0, 50)}.${fileExtension}"`,
      },
    });
  } catch (error) {
    return errorResponse(error, "导出对话失败");
  }
}
