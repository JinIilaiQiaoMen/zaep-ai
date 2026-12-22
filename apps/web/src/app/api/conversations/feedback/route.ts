import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";

/** 对话反馈权威存储：PostgreSQL app_state_records，不再写本地 data/conversation-feedback.json */
const COLLECTION = APP_STATE_COLLECTIONS.CONVERSATIONS_FEEDBACK;
const RECORD_ID = "main";

interface Feedback {
  id: string;
  conversationId: string;
  messageId: string;
  rating: "positive" | "negative" | "neutral";
  comment?: string;
  userId?: string;
  createdAt: string;
}

async function readFeedbacks(): Promise<Feedback[]> {
  const rec = await getAppState<Feedback[]>(COLLECTION, RECORD_ID);
  return rec?.payload ?? [];
}

async function writeFeedbacks(data: Feedback[]): Promise<void> {
  await putAppState(COLLECTION, RECORD_ID, data);
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { conversationId, messageId, rating, comment } = body;

    if (!conversationId || !messageId || !rating) {
      throw AppError.validation("缺少必要参数: conversationId, messageId, rating");
    }

    if (!["positive", "negative", "neutral"].includes(rating)) {
      throw AppError.validation("rating 必须为 positive, negative 或 neutral");
    }

    const feedbacks = await readFeedbacks();

    const existingIndex = feedbacks.findIndex(
      f => f.conversationId === conversationId && f.messageId === messageId
    );

    const userId = request.headers.get("x-user-id") || undefined;

    const feedback: Feedback = {
      id: existingIndex >= 0 ? feedbacks[existingIndex].id : "fb_" + Date.now(),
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

    await writeFeedbacks(feedbacks);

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

    const feedbacks = await readFeedbacks();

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
