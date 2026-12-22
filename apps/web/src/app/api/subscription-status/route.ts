import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import {
  getSubscriptionStatus,
  getSubscriptionHistory,
  getUsageHistory,
  getSubscriptionStats,
  processExpiredSubscriptions,
  renewSubscription,
  checkUsageLimit,
  checkResourceLimit,
  incrementUsage,
} from "@/lib/subscription-manager";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get("organizationId");
    const action = searchParams.get("action");

    if (action === "stats") {
      const stats = getSubscriptionStats();
      return successResponse(stats, "获取订阅统计成功");
    }

    if (action === "history" && organizationId) {
      const history = getSubscriptionHistory(organizationId);
      return successResponse({ history }, "获取订阅历史成功");
    }

    if (action === "usage" && organizationId) {
      const days = parseInt(searchParams.get("days") || "30");
      const usageHistory = getUsageHistory(organizationId, days);
      return successResponse({ usageHistory, days }, "获取使用历史成功");
    }

    if (action === "check-limit" && organizationId) {
      const metric = searchParams.get("metric") as "apiCalls" | "conversations";
      const resource = searchParams.get("resource") as "users" | "agents" | "knowledgeBases" | "storage";
      const currentCount = parseInt(searchParams.get("currentCount") || "0");

      if (metric) {
        const result = checkUsageLimit(organizationId, metric);
        return successResponse(result, "限额检查完成");
      }

      if (resource) {
        const result = checkResourceLimit(organizationId, resource, currentCount);
        return successResponse(result, "资源限额检查完成");
      }

      throw AppError.validation("请指定 metric 或 resource 参数");
    }

    if (organizationId) {
      const status = getSubscriptionStatus(organizationId);
      return successResponse(status, "获取订阅状态成功");
    }

    const stats = getSubscriptionStats();
    return successResponse(stats, "获取订阅概览成功");
  } catch (error) {
    return errorResponse(error, "获取订阅状态失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { organizationId, action } = body;

    if (action === "process-expired") {
      const expiredCount = processExpiredSubscriptions();
      return successResponse({ expiredCount }, `已处理 ${expiredCount} 个过期订阅`);
    }

    if (action === "renew") {
      if (!organizationId) throw AppError.validation("缺少 organizationId");

      const subscription = renewSubscription(organizationId);
      if (!subscription) throw AppError.notFound("未找到可续费的订阅");

      logAudit({
        userId: request.headers.get("x-user-id") || undefined,
        action: "renew_subscription",
        resource: "subscriptions",
        resourceId: subscription.id,
        details: { organizationId, planId: subscription.planId },
      });

      return successResponse({ subscription }, "订阅续费成功");
    }

    if (action === "increment-usage") {
      if (!organizationId) throw AppError.validation("缺少 organizationId");
      const { metric, count } = body;
      if (!metric || !["apiCalls", "conversations"].includes(metric)) {
        throw AppError.validation("无效的 metric 参数");
      }

      incrementUsage(organizationId, metric, count || 1);
      const limitCheck = checkUsageLimit(organizationId, metric);

      return successResponse(limitCheck, "使用量已更新");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "订阅操作失败");
  }
}
