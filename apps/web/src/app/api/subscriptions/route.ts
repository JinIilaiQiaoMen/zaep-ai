import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { getPlan, canUpgrade, PLANS } from "@/lib/plans";
import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";
import { organizationManager } from "@/storage/database/organizationManager";

/** 订阅权威存储：PostgreSQL app_state_records；组织套餐字段写 organizations 表。 */
const COLLECTION = APP_STATE_COLLECTIONS.BILLING_SUBSCRIPTIONS;
const RECORD_ID = "main";

interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  status: "active" | "cancelled" | "expired" | "trial";
  startDate: string;
  endDate?: string;
  trialEndDate?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt?: string;
}

interface SubscriptionsData {
  subscriptions: Subscription[];
}

async function readSubscriptions(): Promise<SubscriptionsData> {
  const rec = await getAppState<SubscriptionsData>(COLLECTION, RECORD_ID);
  return rec?.payload ?? { subscriptions: [] };
}

async function writeSubscriptions(data: SubscriptionsData): Promise<void> {
  await putAppState(COLLECTION, RECORD_ID, data);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get("organizationId");
    const action = searchParams.get("action");

    if (action === "plans") {
      return successResponse({
        plans: Object.values(PLANS),
      }, "获取套餐列表成功");
    }

    const data = await readSubscriptions();

    if (organizationId) {
      const sub = data.subscriptions.find(
        s => s.organizationId === organizationId && s.status === "active"
      );

      const plan = sub ? getPlan(sub.planId) : getPlan("free");

      return successResponse({
        subscription: sub || null,
        plan,
        limits: plan.limits,
        features: plan.features,
      }, "获取订阅状态成功");
    }

    return successResponse({
      subscriptions: data.subscriptions,
      total: data.subscriptions.length,
    }, "获取订阅列表成功");
  } catch (error) {
    return errorResponse(error, "获取订阅信息失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { organizationId, planId, action } = body;

    if (action === "subscribe" || action === "upgrade") {
      if (!organizationId || !planId) {
        throw AppError.validation("缺少 organizationId 或 planId");
      }

      const targetPlan = getPlan(planId);
      const data = await readSubscriptions();

      const existingSub = data.subscriptions.find(
        s => s.organizationId === organizationId && s.status === "active"
      );

      if (existingSub) {
        if (!canUpgrade(existingSub.planId, planId)) {
          throw AppError.validation("无法降级套餐，请联系客服");
        }

        existingSub.planId = planId;
        existingSub.updatedAt = new Date().toISOString();
        await writeSubscriptions(data);

        const org = await organizationManager.getOrganizationById(organizationId);
        if (org) {
          await organizationManager.updateOrganization(organizationId, {
            plan: planId,
            maxUsers: targetPlan.limits.maxUsers,
            maxAgents: targetPlan.limits.maxAgents,
            features: targetPlan.features,
          });
        }

        logAudit({
          userId: request.headers.get("x-user-id") || undefined,
          action: "upgrade_subscription",
          resource: "subscriptions",
          resourceId: existingSub.id,
          details: { fromPlan: existingSub.planId, toPlan: planId },
        });

        return successResponse({
          subscription: existingSub,
          plan: targetPlan,
        }, "套餐升级成功");
      }

      const newSub: Subscription = {
        id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        organizationId,
        planId,
        status: "active",
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        trialEndDate: planId === "free" ? undefined : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
      };

      data.subscriptions.push(newSub);
      await writeSubscriptions(data);

      const org = await organizationManager.getOrganizationById(organizationId);
      if (org) {
        await organizationManager.updateOrganization(organizationId, {
          plan: planId,
          maxUsers: targetPlan.limits.maxUsers,
          maxAgents: targetPlan.limits.maxAgents,
          features: targetPlan.features,
        });
      }

      logAudit({
        userId: request.headers.get("x-user-id") || undefined,
        action: "create_subscription",
        resource: "subscriptions",
        resourceId: newSub.id,
        details: { planId },
      });

      return successResponse({
        subscription: newSub,
        plan: targetPlan,
      }, "订阅创建成功", 201);
    }

    if (action === "cancel") {
      if (!organizationId) throw AppError.validation("缺少 organizationId");

      const data = await readSubscriptions();
      const sub = data.subscriptions.find(
        s => s.organizationId === organizationId && s.status === "active"
      );

      if (!sub) throw AppError.notFound("未找到活跃订阅");

      sub.status = "cancelled";
      sub.cancelledAt = new Date().toISOString();
      sub.updatedAt = new Date().toISOString();
      await writeSubscriptions(data);

      logAudit({
        userId: request.headers.get("x-user-id") || undefined,
        action: "cancel_subscription",
        resource: "subscriptions",
        resourceId: sub.id,
      });

      return successResponse({ subscription: sub }, "订阅已取消");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "订阅操作失败");
  }
}
