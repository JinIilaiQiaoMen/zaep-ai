"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Crown, Zap, Building, Sparkles, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface PlanFeature {
  name: string;
  included: boolean;
}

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
}

const PLAN_ICONS: Record<string, React.ReactNode> = {
  free: <Sparkles className="h-6 w-6" />,
  basic: <Zap className="h-6 w-6" />,
  pro: <Crown className="h-6 w-6" />,
  enterprise: <Building className="h-6 w-6" />,
};

const PLAN_COLORS: Record<string, string> = {
  free: "border-gray-200",
  basic: "border-blue-200",
  pro: "border-indigo-300 ring-2 ring-indigo-500/20",
  enterprise: "border-amber-200",
};

export default function PricingPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [currentSubscription, setCurrentSubscription] = useState<Subscription | null>(null);
  const [currentPlanId, setCurrentPlanId] = useState<string>("free");
  const [isLoading, setIsLoading] = useState(false);
  const [upgradingPlanId, setUpgradingPlanId] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    try {
      const res = await fetch("/api/subscriptions?action=plans");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setPlans(Array.isArray(data.plans) ? data.plans : []);
        }
      }
    } catch (error) {
      console.error("加载套餐失败:", error);
    }
  }, []);

  const loadSubscription = useCallback(async () => {
    try {
      const userStr = localStorage.getItem("user");
      if (!userStr) return;
      const user = JSON.parse(userStr);
      if (!user.organizationId) return;

      const res = await fetch(`/api/subscriptions?organizationId=${user.organizationId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setCurrentSubscription(data.subscription);
          setCurrentPlanId(data.subscription?.planId || "free");
        }
      }
    } catch (error) {
      console.error("加载订阅失败:", error);
    }
  }, []);

  useEffect(() => {
    loadPlans();
    loadSubscription();
  }, [loadPlans, loadSubscription]);

  const handleSubscribe = async (planId: string) => {
    const userStr = localStorage.getItem("user");
    if (!userStr) {
      router.push("/login");
      return;
    }
    const user = JSON.parse(userStr);
    if (!user.organizationId) {
      alert("请先创建组织后再订阅套餐");
      return;
    }

    setUpgradingPlanId(planId);
    setIsLoading(true);

    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: currentSubscription ? "upgrade" : "subscribe",
          organizationId: user.organizationId,
          planId,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCurrentSubscription(data.subscription);
        setCurrentPlanId(planId);
        alert(`套餐${currentSubscription ? "升级" : "订阅"}成功！`);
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

  const formatPrice = (price: number) => {
    if (price === 0) return "免费";
    return `¥${price}`;
  };

  const formatLimit = (value: number) => {
    if (value >= 999999) return "无限";
    return value.toLocaleString();
  };

  return (
    <MainLayout title="套餐与定价">
      <div className="max-w-6xl mx-auto space-y-8 p-6">
        <div className="text-center space-y-4">
          <h1 className="text-4xl font-bold">选择适合您的套餐</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            从免费版开始体验，随时升级获取更多功能
          </p>
          {currentSubscription && (
            <Badge variant="default" className="text-sm px-4 py-1">
              当前套餐: {plans.find(p => p.id === currentPlanId)?.displayName || "免费版"}
            </Badge>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            const isDowngrade = PLANS_ORDER.indexOf(plan.id) <= PLANS_ORDER.indexOf(currentPlanId);

            return (
              <Card
                key={plan.id}
                className={cn(
                  "relative transition-all hover:shadow-lg",
                  PLAN_COLORS[plan.id],
                  isCurrent && "ring-2 ring-primary"
                )}
              >
                {plan.isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-indigo-500">最受欢迎</Badge>
                  </div>
                )}

                <CardHeader className="text-center pb-2">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {PLAN_ICONS[plan.id]}
                  </div>
                  <CardTitle className="text-xl">{plan.displayName}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>

                <CardContent className="space-y-6">
                  <div className="text-center">
                    <span className="text-4xl font-bold">{formatPrice(plan.price)}</span>
                    {plan.price > 0 && (
                      <span className="text-muted-foreground">/{plan.interval === "monthly" ? "月" : "年"}</span>
                    )}
                  </div>

                  <div className="space-y-3">
                    {plan.features.map((feature, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-4 border-t">
                    <p className="text-xs font-medium text-muted-foreground uppercase">额度限制</p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>用户: {formatLimit(plan.limits.maxUsers)}</div>
                      <div>智能体: {formatLimit(plan.limits.maxAgents)}</div>
                      <div>知识库: {formatLimit(plan.limits.maxKnowledgeBases)}</div>
                      <div>存储: {formatLimit(plan.limits.storageGB)}GB</div>
                      <div>日对话: {formatLimit(plan.limits.maxConversationsPerDay)}</div>
                      <div>API/日: {formatLimit(plan.limits.apiCallsPerDay)}</div>
                    </div>
                  </div>

                  <Button
                    className="w-full"
                    variant={isCurrent ? "outline" : plan.isPopular ? "default" : "outline"}
                    disabled={isCurrent || isLoading}
                    onClick={() => handleSubscribe(plan.id)}
                  >
                    {upgradingPlanId === plan.id ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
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

        <Card className="bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-100">
          <CardContent className="p-8 text-center">
            <h3 className="text-xl font-semibold mb-2">需要企业版？</h3>
            <p className="text-muted-foreground mb-4">
              企业版支持私有化部署、定制开发和专属客户经理服务
            </p>
            <Button variant="default" size="lg">
              联系销售团队
            </Button>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}

const PLANS_ORDER = ["free", "basic", "pro", "enterprise"];
