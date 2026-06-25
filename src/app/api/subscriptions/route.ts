import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { getPlan, canUpgrade, PLANS } from "@/lib/plans";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, "subscriptions.json");
const ORGS_FILE = path.join(DATA_DIR, "organizations.json");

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

function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SUBSCRIPTIONS_FILE)) {
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify({ subscriptions: [] }, null, 2), "utf-8");
  }
}

function readSubscriptions(): SubscriptionsData {
  ensureDataFile();
  try { return JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, "utf-8")); }
  catch { return { subscriptions: [] }; }
}

function writeSubscriptions(data: SubscriptionsData): void {
  ensureDataFile();
  fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function readOrgs(): any[] {
  try {
    if (!fs.existsSync(ORGS_FILE)) return [];
    return JSON.parse(fs.readFileSync(ORGS_FILE, "utf-8")).organizations || [];
  } catch { return []; }
}

function writeOrgs(orgs: any[]): void {
  fs.writeFileSync(ORGS_FILE, JSON.stringify({ organizations: orgs }, null, 2), "utf-8");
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

    const data = readSubscriptions();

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
    const body = await request.json();
    const { organizationId, planId, action } = body;

    if (action === "subscribe" || action === "upgrade") {
      if (!organizationId || !planId) {
        throw AppError.validation("缺少 organizationId 或 planId");
      }

      const targetPlan = getPlan(planId);
      const data = readSubscriptions();

      const existingSub = data.subscriptions.find(
        s => s.organizationId === organizationId && s.status === "active"
      );

      if (existingSub) {
        if (!canUpgrade(existingSub.planId, planId)) {
          throw AppError.validation("无法降级套餐，请联系客服");
        }

        existingSub.planId = planId;
        existingSub.updatedAt = new Date().toISOString();
        writeSubscriptions(data);

        const orgs = readOrgs();
        const orgIndex = orgs.findIndex((o: any) => o.id === organizationId);
        if (orgIndex !== -1) {
          orgs[orgIndex].plan = planId;
          orgs[orgIndex].maxUsers = targetPlan.limits.maxUsers;
          orgs[orgIndex].maxAgents = targetPlan.limits.maxAgents;
          orgs[orgIndex].features = targetPlan.features;
          writeOrgs(orgs);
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
      writeSubscriptions(data);

      const orgs = readOrgs();
      const orgIndex = orgs.findIndex((o: any) => o.id === organizationId);
      if (orgIndex !== -1) {
        orgs[orgIndex].plan = planId;
        orgs[orgIndex].maxUsers = targetPlan.limits.maxUsers;
        orgs[orgIndex].maxAgents = targetPlan.limits.maxAgents;
        orgs[orgIndex].features = targetPlan.features;
        writeOrgs(orgs);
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

      const data = readSubscriptions();
      const sub = data.subscriptions.find(
        s => s.organizationId === organizationId && s.status === "active"
      );

      if (!sub) throw AppError.notFound("未找到活跃订阅");

      sub.status = "cancelled";
      sub.cancelledAt = new Date().toISOString();
      sub.updatedAt = new Date().toISOString();
      writeSubscriptions(data);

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
