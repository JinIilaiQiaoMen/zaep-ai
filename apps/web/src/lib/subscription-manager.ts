import { createLogger } from "@/lib/logger";
import { getPlan, getPlanLimits, canUpgrade, PLANS } from "@/lib/plans";
import fs from "fs";
import path from "path";

const logger = createLogger("subscription-manager");

const DATA_DIR = path.join(process.cwd(), "data");
const SUBSCRIPTIONS_FILE = path.join(DATA_DIR, "subscriptions.json");
const ORGS_FILE = path.join(DATA_DIR, "organizations.json");

export interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  status: "active" | "cancelled" | "expired" | "trial" | "past_due";
  startDate: string;
  endDate?: string;
  trialEndDate?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt?: string;
  autoRenew?: boolean;
  billingCycleStart?: string;
  billingCycleEnd?: string;
}

export interface SubscriptionStatus {
  subscription: Subscription | null;
  plan: ReturnType<typeof getPlan>;
  limits: ReturnType<typeof getPlanLimits>;
  features: string[];
  isActive: boolean;
  isTrial: boolean;
  daysRemaining: number;
  usage: UsageSummary;
}

export interface UsageSummary {
  apiCallsToday: number;
  apiCallsLimit: number;
  conversationsToday: number;
  conversationsLimit: number;
  currentUsers: number;
  maxUsers: number;
  currentAgents: number;
  maxAgents: number;
  currentKnowledgeBases: number;
  maxKnowledgeBases: number;
  storageUsedMB: number;
  storageLimitMB: number;
  usagePercentage: {
    apiCalls: number;
    conversations: number;
    users: number;
    agents: number;
    knowledgeBases: number;
    storage: number;
  };
}

interface SubscriptionsData {
  subscriptions: Subscription[];
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  memberCount?: number;
  agentCount?: number;
  knowledgeBaseCount?: number;
  storageUsedMB?: number;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readSubscriptions(): SubscriptionsData {
  ensureDataDir();
  try {
    return JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, "utf-8"));
  } catch {
    return { subscriptions: [] };
  }
}

function writeSubscriptions(data: SubscriptionsData): void {
  ensureDataDir();
  fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function readOrgs(): Organization[] {
  try {
    if (!fs.existsSync(ORGS_FILE)) return [];
    return JSON.parse(fs.readFileSync(ORGS_FILE, "utf-8")).organizations || [];
  } catch (error) {
    logger.error("组织数据读取失败，返回空集", {
      file: ORGS_FILE,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

function writeOrgs(orgs: Organization[]): void {
  fs.writeFileSync(ORGS_FILE, JSON.stringify({ organizations: orgs }, null, 2), "utf-8");
}

export function getActiveSubscription(organizationId: string): Subscription | null {
  const data = readSubscriptions();
  return data.subscriptions.find(
    s => s.organizationId === organizationId && s.status === "active"
  ) || null;
}

export function getSubscriptionStatus(organizationId: string): SubscriptionStatus {
  const subscription = getActiveSubscription(organizationId);
  const planId = subscription?.planId || "free";
  const plan = getPlan(planId);
  const limits = getPlanLimits(planId);
  const orgs = readOrgs();
  const org = orgs.find(o => o.id === organizationId);

  const isActive = subscription ? subscription.status === "active" : planId === "free";
  const isTrial = subscription?.status === "trial" || (!!subscription?.trialEndDate && new Date(subscription.trialEndDate) > new Date());

  let daysRemaining = 0;
  if (subscription?.endDate) {
    const end = new Date(subscription.endDate);
    const now = new Date();
    daysRemaining = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
  } else if (planId === "free") {
    daysRemaining = 999999;
  }

  const usage = buildUsageSummary(organizationId, planId, org);

  return {
    subscription,
    plan,
    limits,
    features: plan.features,
    isActive,
    isTrial,
    daysRemaining,
    usage,
  };
}

function buildUsageSummary(organizationId: string, planId: string, org?: Organization): UsageSummary {
  const limits = getPlanLimits(planId);

  const apiCallsToday = getTodayUsage(organizationId, "apiCalls");
  const conversationsToday = getTodayUsage(organizationId, "conversations");

  const currentUsers = org?.memberCount || 0;
  const currentAgents = org?.agentCount || 0;
  const currentKnowledgeBases = org?.knowledgeBaseCount || 0;
  const storageUsedMB = org?.storageUsedMB || 0;

  const storageLimitMB = limits.storageGB * 1024;

  const pct = (used: number, limit: number) => limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return {
    apiCallsToday,
    apiCallsLimit: limits.apiCallsPerDay,
    conversationsToday,
    conversationsLimit: limits.maxConversationsPerDay,
    currentUsers,
    maxUsers: limits.maxUsers,
    currentAgents,
    maxAgents: limits.maxAgents,
    currentKnowledgeBases,
    maxKnowledgeBases: limits.maxKnowledgeBases,
    storageUsedMB,
    storageLimitMB,
    usagePercentage: {
      apiCalls: pct(apiCallsToday, limits.apiCallsPerDay),
      conversations: pct(conversationsToday, limits.maxConversationsPerDay),
      users: pct(currentUsers, limits.maxUsers),
      agents: pct(currentAgents, limits.maxAgents),
      knowledgeBases: pct(currentKnowledgeBases, limits.maxKnowledgeBases),
      storage: pct(storageUsedMB, storageLimitMB),
    },
  };
}

interface DailyUsageRecord {
  organizationId: string;
  date: string;
  apiCalls: number;
  conversations: number;
  updatedAt: string;
}

const USAGE_FILE = path.join(DATA_DIR, "usage.json");

function readUsage(): DailyUsageRecord[] {
  ensureDataDir();
  try {
    if (!fs.existsSync(USAGE_FILE)) return [];
    return JSON.parse(fs.readFileSync(USAGE_FILE, "utf-8")).records || [];
  } catch (error) {
    logger.error("用量数据读取失败，返回空集", {
      file: USAGE_FILE,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

function writeUsage(records: DailyUsageRecord[]): void {
  ensureDataDir();
  fs.writeFileSync(USAGE_FILE, JSON.stringify({ records }, null, 2), "utf-8");
}

function getTodayUsage(organizationId: string, metric: "apiCalls" | "conversations"): number {
  const today = new Date().toISOString().split("T")[0];
  const records = readUsage();
  const record = records.find(r => r.organizationId === organizationId && r.date === today);
  return record ? record[metric] : 0;
}

export function incrementUsage(organizationId: string, metric: "apiCalls" | "conversations", count: number = 1): void {
  const today = new Date().toISOString().split("T")[0];
  const records = readUsage();
  const recordIndex = records.findIndex(r => r.organizationId === organizationId && r.date === today);

  if (recordIndex !== -1) {
    records[recordIndex][metric] += count;
    records[recordIndex].updatedAt = new Date().toISOString();
  } else {
    records.push({
      organizationId,
      date: today,
      apiCalls: metric === "apiCalls" ? count : 0,
      conversations: metric === "conversations" ? count : 0,
      updatedAt: new Date().toISOString(),
    });
  }

  writeUsage(records);
}

export function checkUsageLimit(organizationId: string, metric: "apiCalls" | "conversations"): { allowed: boolean; current: number; limit: number } {
  const subscription = getActiveSubscription(organizationId);
  const planId = subscription?.planId || "free";
  const limits = getPlanLimits(planId);

  const current = getTodayUsage(organizationId, metric);
  const limit = metric === "apiCalls" ? limits.apiCallsPerDay : limits.maxConversationsPerDay;

  return {
    allowed: current < limit,
    current,
    limit,
  };
}

export function checkResourceLimit(
  organizationId: string,
  resource: "users" | "agents" | "knowledgeBases" | "storage",
  currentCount: number
): { allowed: boolean; current: number; limit: number } {
  const subscription = getActiveSubscription(organizationId);
  const planId = subscription?.planId || "free";
  const limits = getPlanLimits(planId);

  let limit: number;
  switch (resource) {
    case "users": limit = limits.maxUsers; break;
    case "agents": limit = limits.maxAgents; break;
    case "knowledgeBases": limit = limits.maxKnowledgeBases; break;
    case "storage": limit = limits.storageGB * 1024; break;
  }

  return {
    allowed: currentCount < limit,
    current: currentCount,
    limit,
  };
}

export function processExpiredSubscriptions(): number {
  const data = readSubscriptions();
  const now = new Date();
  let expiredCount = 0;

  for (const sub of data.subscriptions) {
    if (sub.status === "active" && sub.endDate && new Date(sub.endDate) < now) {
      sub.status = "expired";
      sub.updatedAt = now.toISOString();
      expiredCount++;

      logger.info("订阅已过期", { subscriptionId: sub.id, organizationId: sub.organizationId, planId: sub.planId });
    }

    if (sub.status === "trial" && sub.trialEndDate && new Date(sub.trialEndDate) < now) {
      sub.status = "expired";
      sub.updatedAt = now.toISOString();
      expiredCount++;

      logger.info("试用订阅已过期", { subscriptionId: sub.id, organizationId: sub.organizationId });
    }
  }

  if (expiredCount > 0) {
    writeSubscriptions(data);
  }

  return expiredCount;
}

export function renewSubscription(organizationId: string): Subscription | null {
  const data = readSubscriptions();
  const sub = data.subscriptions.find(
    s => s.organizationId === organizationId && (s.status === "active" || s.status === "expired" || s.status === "past_due")
  );

  if (!sub) return null;

  const plan = getPlan(sub.planId);
  if (plan.price === 0) return sub;

  const now = new Date();
  const newEndDate = new Date(now);
  newEndDate.setMonth(newEndDate.getMonth() + 1);

  sub.status = "active";
  sub.startDate = now.toISOString();
  sub.endDate = newEndDate.toISOString();
  sub.billingCycleStart = now.toISOString();
  sub.billingCycleEnd = newEndDate.toISOString();
  sub.updatedAt = now.toISOString();

  writeSubscriptions(data);

  logger.info("订阅已续费", { subscriptionId: sub.id, organizationId, planId: sub.planId });

  return sub;
}

export function getSubscriptionHistory(organizationId: string): Subscription[] {
  const data = readSubscriptions();
  return data.subscriptions
    .filter(s => s.organizationId === organizationId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getUsageHistory(organizationId: string, days: number = 30): DailyUsageRecord[] {
  const records = readUsage();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  return records
    .filter(r => r.organizationId === organizationId && r.date >= cutoffStr)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function getSubscriptionStats(): {
  totalSubscriptions: number;
  activeSubscriptions: number;
  trialSubscriptions: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  planDistribution: Record<string, number>;
  monthlyRecurringRevenue: number;
} {
  const data = readSubscriptions();
  const active = data.subscriptions.filter(s => s.status === "active");
  const planDistribution: Record<string, number> = {};

  for (const sub of active) {
    planDistribution[sub.planId] = (planDistribution[sub.planId] || 0) + 1;
  }

  let mrr = 0;
  for (const sub of active) {
    const plan = getPlan(sub.planId);
    mrr += plan.price;
  }

  return {
    totalSubscriptions: data.subscriptions.length,
    activeSubscriptions: active.length,
    trialSubscriptions: data.subscriptions.filter(s => s.status === "trial").length,
    expiredSubscriptions: data.subscriptions.filter(s => s.status === "expired").length,
    cancelledSubscriptions: data.subscriptions.filter(s => s.status === "cancelled").length,
    planDistribution,
    monthlyRecurringRevenue: mrr,
  };
}
