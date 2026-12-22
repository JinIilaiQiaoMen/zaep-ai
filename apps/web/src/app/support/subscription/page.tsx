"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Check, Crown, Zap, Building, Sparkles, Loader2, AlertTriangle, RefreshCw, FileText, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Plan {
  id: string;
  name: string;
  displayName: string;
  description: string;
  price: number;
  currency: string;
  interval: string;
  features: string[];
  limits: {
    maxUsers: number;
    maxAgents: number;
    maxKnowledgeBases: number;
    maxDocumentsPerKB: number;
    maxConversationsPerDay: number;
    apiCallsPerDay: number;
    storageGB: number;
  };
  isPopular?: boolean;
}

interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  startDate: string;
  endDate?: string;
  trialEndDate?: string;
}

interface UsageSummary {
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

interface SubscriptionStatus {
  subscription: Subscription | null;
  plan: Plan;
  limits: Plan["limits"];
  features: string[];
  isActive: boolean;
  isTrial: boolean;
  daysRemaining: number;
  usage: UsageSummary;
}

interface Bill {
  id: string;
  organizationId: string;
  type: string;
  amount: number;
  currency: string;
  description: string;
  planId: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  paidAt?: string;
  createdAt: string;
}

interface BillSummary {
  totalAmount: number;
  pendingAmount: number;
  paidCount: number;
  pendingCount: number;
}

const PLAN_ICONS: Record<string, React.ReactNode> = {
  free: <Sparkles className="h-5 w-5" />,
  basic: <Zap className="h-5 w-5" />,
  pro: <Crown className="h-5 w-5" />,
  enterprise: <Building className="h-5 w-5" />,
};

const PLAN_COLORS: Record<string, string> = {
  free: "bg-gray-100 text-gray-700",
  basic: "bg-blue-100 text-blue-700",
  pro: "bg-indigo-100 text-indigo-700",
  enterprise: "bg-amber-100 text-amber-700",
};

const STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  active: { label: "活跃", variant: "default" },
  trial: { label: "试用中", variant: "secondary" },
  expired: { label: "已过期", variant: "destructive" },
  cancelled: { label: "已取消", variant: "outline" },
  past_due: { label: "逾期", variant: "destructive" },
};

const BILL_STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "待支付", variant: "secondary" },
  paid: { label: "已支付", variant: "default" },
  failed: { label: "支付失败", variant: "destructive" },
  refunded: { label: "已退款", variant: "outline" },
};

export default function SubscriptionManagePage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [billSummary, setBillSummary] = useState<BillSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [upgradingPlanId, setUpgradingPlanId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");

  const organizationId = typeof window !== "undefined"
    ? (() => { try { const u = localStorage.getItem("user"); return u ? JSON.parse(u).organizationId : null; } catch { return null; } })()
    : null;

  const loadPlans = useCallback(async () => {
    try {
      const res = await fetch("/api/subscriptions?action=plans");
      if (res.ok) {
        const data = await res.json();
        if (data.success) setPlans(Array.isArray(data.plans) ? data.plans : []);
      }
    } catch (error) {
      console.error("加载套餐失败:", error);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    if (!organizationId) return;
    try {
      const res = await fetch(`/api/subscription-status?organizationId=${organizationId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) setStatus(data.data);
      }
    } catch (error) {
      console.error("加载订阅状态失败:", error);
    }
  }, [organizationId]);

  const loadBills = useCallback(async () => {
    if (!organizationId) return;
    try {
      const res = await fetch(`/api/bills?organizationId=${organizationId}&limit=20`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setBills(data.data.bills);
          setBillSummary(data.data.summary);
        }
      }
    } catch (error) {
      console.error("加载账单失败:", error);
    }
  }, [organizationId]);

  useEffect(() => {
    loadPlans();
    loadStatus();
    loadBills();
  }, [loadPlans, loadStatus, loadBills]);

  const handleSubscribe = async (planId: string) => {
    if (!organizationId) {
      router.push("/login");
      return;
    }

    setUpgradingPlanId(planId);
    setIsLoading(true);

    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: status?.subscription ? "upgrade" : "subscribe",
          organizationId,
          planId,
        }),
      });

      const data = await res.json();
      if (data.success) {
        await loadStatus();
        await loadBills();
      } else {
        alert(data.error || "操作失败");
      }
    } catch (error) {
      alert("网络错误，请稍后重试");
    } finally {
      setIsLoading(false);
      setUpgradingPlanId(null);
    }
  };

  const handleRenew = async () => {
    if (!organizationId) return;
    setIsLoading(true);
    try {
      const res = await fetch("/api/subscription-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "renew", organizationId }),
      });
      const data = await res.json();
      if (data.success) {
        await loadStatus();
        await loadBills();
      } else {
        alert(data.error || "续费失败");
      }
    } catch {
      alert("网络错误");
    } finally {
      setIsLoading(false);
    }
  };

  const formatPrice = (price: number) => price === 0 ? "免费" : `¥${price}`;
  const formatLimit = (value: number) => value >= 999999 ? "无限" : value.toLocaleString();
  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleDateString("zh-CN");

  const currentPlanId = status?.subscription?.planId || "free";
  const currentPlan = plans.find(p => p.id === currentPlanId);

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">当前套餐</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-lg", PLAN_COLORS[currentPlanId] || PLAN_COLORS.free)}>
                {PLAN_ICONS[currentPlanId]}
              </div>
              <div>
                <p className="text-2xl font-bold">{currentPlan?.displayName || "免费版"}</p>
                <div className="flex items-center gap-2 mt-1">
                  {status?.subscription && (
                    <Badge variant={STATUS_MAP[status.subscription.status]?.variant || "outline"}>
                      {STATUS_MAP[status.subscription.status]?.label || status.subscription.status}
                    </Badge>
                  )}
                  {status?.isTrial && <Badge variant="secondary">试用中</Badge>}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">到期时间</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {status?.daysRemaining === 999999 ? "永久" : `${status?.daysRemaining || 0} 天`}
            </p>
            {status?.subscription?.endDate && (
              <p className="text-sm text-muted-foreground mt-1">
                到期日期: {formatDate(status.subscription.endDate)}
              </p>
            )}
            {status?.subscription?.status === "expired" && (
              <Button size="sm" className="mt-2" onClick={handleRenew} disabled={isLoading}>
                <RefreshCw className="h-3 w-3 mr-1" />
                立即续费
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">本月费用</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              ¥{billSummary?.totalAmount || 0}
            </p>
            {billSummary && billSummary.pendingAmount > 0 && (
              <p className="text-sm text-amber-600 mt-1">
                待支付: ¥{billSummary.pendingAmount}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {status?.usage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              使用量概览
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <UsageBar label="API 调用" current={status.usage.apiCallsToday} limit={status.usage.apiCallsLimit} percentage={status.usage.usagePercentage.apiCalls} />
              <UsageBar label="今日对话" current={status.usage.conversationsToday} limit={status.usage.conversationsLimit} percentage={status.usage.usagePercentage.conversations} />
              <UsageBar label="用户数" current={status.usage.currentUsers} limit={status.usage.maxUsers} percentage={status.usage.usagePercentage.users} />
              <UsageBar label="智能体" current={status.usage.currentAgents} limit={status.usage.maxAgents} percentage={status.usage.usagePercentage.agents} />
              <UsageBar label="知识库" current={status.usage.currentKnowledgeBases} limit={status.usage.maxKnowledgeBases} percentage={status.usage.usagePercentage.knowledgeBases} />
              <UsageBar label="存储空间" current={`${status.usage.storageUsedMB}MB`} limit={`${status.usage.storageLimitMB}MB`} percentage={status.usage.usagePercentage.storage} />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );

  const renderPlans = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentPlanId;
          const isDowngrade = PLANS_ORDER.indexOf(plan.id) <= PLANS_ORDER.indexOf(currentPlanId);

          return (
            <Card
              key={plan.id}
              className={cn(
                "relative transition-all hover:shadow-lg",
                plan.isPopular && "ring-2 ring-indigo-500/20",
                isCurrent && "ring-2 ring-primary"
              )}
            >
              {plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-indigo-500">最受欢迎</Badge>
                </div>
              )}

              <CardHeader className="text-center pb-2">
                <div className={cn("mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full", PLAN_COLORS[plan.id])}>
                  {PLAN_ICONS[plan.id]}
                </div>
                <CardTitle className="text-lg">{plan.displayName}</CardTitle>
                <CardDescription className="text-xs">{plan.description}</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="text-center">
                  <span className="text-3xl font-bold">{formatPrice(plan.price)}</span>
                  {plan.price > 0 && (
                    <span className="text-muted-foreground text-sm">/{plan.interval === "monthly" ? "月" : "年"}</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {plan.features.slice(0, 5).map((feature, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 text-xs">
                      <Check className="h-3 w-3 text-green-500 flex-shrink-0" />
                      <span>{feature}</span>
                    </div>
                  ))}
                </div>

                <Button
                  className="w-full"
                  size="sm"
                  variant={isCurrent ? "outline" : plan.isPopular ? "default" : "outline"}
                  disabled={isCurrent || isDowngrade || isLoading}
                  onClick={() => handleSubscribe(plan.id)}
                >
                  {upgradingPlanId === plan.id ? (
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                  ) : isCurrent ? (
                    "当前套餐"
                  ) : plan.price === 0 ? (
                    "开始使用"
                  ) : (
                    "立即订阅"
                  )}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );

  const renderBills = () => (
    <div className="space-y-4">
      {billSummary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">总费用</p>
              <p className="text-2xl font-bold">¥{billSummary.totalAmount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">待支付</p>
              <p className="text-2xl font-bold text-amber-600">¥{billSummary.pendingAmount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">已支付</p>
              <p className="text-2xl font-bold text-green-600">{billSummary.paidCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">待处理</p>
              <p className="text-2xl font-bold text-amber-600">{billSummary.pendingCount}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            账单记录
          </CardTitle>
        </CardHeader>
        <CardContent>
          {bills.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">暂无账单记录</p>
          ) : (
            <div className="space-y-3">
              {bills.map((bill) => (
                <div key={bill.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50">
                  <div className="flex-1">
                    <p className="font-medium text-sm">{bill.description}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {formatDate(bill.periodStart)} - {formatDate(bill.periodEnd)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={BILL_STATUS_MAP[bill.status]?.variant || "outline"}>
                      {BILL_STATUS_MAP[bill.status]?.label || bill.status}
                    </Badge>
                    <span className="font-semibold">¥{bill.amount}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );

  return (
    <MainLayout title="订阅管理">
      <div className="max-w-6xl mx-auto space-y-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">订阅管理</h1>
            <p className="text-muted-foreground">管理您的套餐、查看使用量和账单</p>
          </div>
          {status?.subscription?.status === "expired" && (
            <Button onClick={handleRenew} disabled={isLoading}>
              <AlertTriangle className="h-4 w-4 mr-2" />
              订阅已过期，立即续费
            </Button>
          )}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="overview">概览</TabsTrigger>
            <TabsTrigger value="plans">套餐选择</TabsTrigger>
            <TabsTrigger value="bills">账单记录</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            {renderOverview()}
          </TabsContent>

          <TabsContent value="plans" className="mt-6">
            {renderPlans()}
          </TabsContent>

          <TabsContent value="bills" className="mt-6">
            {renderBills()}
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

function UsageBar({ label, current, limit, percentage }: { label: string; current: number | string; limit: number | string; percentage: number }) {
  const getColor = (pct: number) => {
    if (pct >= 90) return "text-red-600";
    if (pct >= 70) return "text-amber-600";
    return "text-green-600";
  };

  const getProgressColor = (pct: number) => {
    if (pct >= 90) return "bg-red-500";
    if (pct >= 70) return "bg-amber-500";
    return "bg-green-500";
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("font-medium", getColor(percentage))}>
          {current} / {limit}
        </span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all", getProgressColor(percentage))}
          style={{ width: `${Math.min(100, percentage)}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-right">{percentage}%</p>
    </div>
  );
}

const PLANS_ORDER = ["free", "basic", "pro", "enterprise"];
