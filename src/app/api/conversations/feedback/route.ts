import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const FEEDBACK_FILE = path.join(DATA_DIR, "conversation-feedback.json");

interface Feedback {
  id: string;
  conversationId: string;
  messageId: string;
  rating: "positive" | "negative" | "neutral";
  comment?: string;
  userId?: string;
  createdAt: string;
}

function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FEEDBACK_FILE)) {
    fs.writeFileSync(FEEDBACK_FILE, JSON.stringify([], null, 2), "utf-8");
  }
}

function readFeedbacks(): Feedback[] {
  ensureDataFile();
  try { return JSON.parse(fs.readFileSync(FEEDBACK_FILE, "utf-8")); }
  catch { return []; }
}

function writeFeedbacks(data: Feedback[]): void {
  ensureDataFile();
  fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { conversationId, messageId, rating, comment } = body;

    if (!conversationId || !messageId || !rating) {
      throw AppError.validation("缺少必要参数: conversationId, messageId, rating");
    }

    if (!["positive", "negative", "neutral"].includes(rating)) {
      throw AppError.validation("rating 必须为 positive, negative 或 neutral");
    }

    const feedbacks = readFeedbacks();

    const existingIndex = feedbacks.findIndex(
      f => f.conversationId === conversationId && f.messageId === messageId
    );

    const userId = request.headers.get("x-user-id") || undefined;

    const feedback: Feedback = {
      id: existingIndex >= 0 ? feedbacks[existingIndex].id : `fb_${Date.now()}`,
      conversationId,
      messageId,
      rating,
      comment,
      userId,
      createdAt: existingIndex >= 0 ? feedbacks[existingIndex].createdAt : new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      feedbacks[existingIndex] = feedback;
    } else {
      feedbacks.push(feedback);
    }

    writeFeedbacks(feedbacks);

    logAudit({
      userId,
      action: "rate_message",
      resource: "conversations",
      resourceId: conversationId,
      details: { messageId, rating, comment: comment?.slice(0, 100) },
    });

    return successResponse(feedback, existingIndex >= 0 ? "反馈已更新" : "反馈已提交", existingIndex >= 0 ? 200 : 201);
  } catch (error) {
    return errorResponse(error, "提交反馈失败");
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    const feedbacks = readFeedbacks();

    const filtered = conversationId
      ? feedbacks.filter(f => f.conversationId === conversationId)
      : feedbacks;

    const stats = {
      total: filtered.length,
      positive: filtered.filter(f => f.rating === "positive").length,
      negative: filtered.filter(f => f.rating === "negative").length,
      neutral: filtered.filter(f => f.rating === "neutral").length,
    };

    return successResponse({ feedbacks: filtered, stats }, "获取反馈成功");
  } catch (error) {
    return errorResponse(error, "获取反馈失败");
  }
}
