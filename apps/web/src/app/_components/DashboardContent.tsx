"use client";

import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Bot,
  Globe,
  Building2,
  Megaphone,
  Database,
  Brain,
  Users,
  Briefcase,
  Mail,
  TrendingUp,
  Activity,
  ArrowRight,
  Sparkles,
  Zap,
  RefreshCw,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  AlertTriangle,
  ExternalLink,
  Play,
  FileText,
  Share2,
  Rocket,
  BarChart3,
  Layers,
  Shield,
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useCallback } from "react";

// 模块卡片数据 — 升级版：增加标签和推荐标记
const modules = [
  {
    title: "智能体控制台",
    icon: Bot,
    href: "/agent-console/chat",
    description: "与智能体对话，管理Agent，监控工作流",
    color: "bg-violet-500",
    colorLight: "bg-violet-50 text-violet-600 border-violet-100",
    tag: "核心",
    featured: true,
  },
  {
    title: "AI能力中台",
    icon: Brain,
    href: "/ai-hub/models",
    description: "模型管理、路由配置、用量统计",
    color: "bg-indigo-500",
    colorLight: "bg-indigo-50 text-indigo-600 border-indigo-100",
    tag: "核心",
    featured: true,
  },
  {
    title: "外贸业务",
    icon: Globe,
    href: "/trade/leads",
    description: "线索管理、客户搜索、邮件生成",
    color: "bg-emerald-500",
    colorLight: "bg-emerald-50 text-emerald-600 border-emerald-100",
  },
  {
    title: "企业管理",
    icon: Building2,
    href: "/enterprise/organization",
    description: "人事、财务、资产全流程管理",
    color: "bg-amber-500",
    colorLight: "bg-amber-50 text-amber-600 border-amber-100",
  },
  {
    title: "智能营销",
    icon: Megaphone,
    href: "/marketing/publish",
    description: "供应链、内容生成、全渠道发布",
    color: "bg-pink-500",
    colorLight: "bg-pink-50 text-pink-600 border-pink-100",
  },
  {
    title: "数据获取",
    icon: Database,
    href: "/data/crawler",
    description: "智能爬虫、批量采集、内容提取",
    color: "bg-cyan-500",
    colorLight: "bg-cyan-50 text-cyan-600 border-cyan-100",
  },
  {
    title: "数据监控中心",
    icon: Activity,
    href: "/monitoring",
    description: "实时监控数据状态，数据持久化管理",
    color: "bg-blue-500",
    colorLight: "bg-blue-50 text-blue-600 border-blue-100",
  },
];

// 快捷操作
const quickActions = [
  { title: "发布任务", icon: Sparkles, href: "/agent-console/chat", color: "text-violet-500" },
  { title: "消息中心", icon: Mail, href: "/marketing/emails", color: "text-blue-500" },
  { title: "内容发布", icon: TrendingUp, href: "/marketing/publish", color: "text-emerald-500" },
  { title: "数据采集", icon: Database, href: "/data/crawler", color: "text-cyan-500" },
];

// 数据概览卡片配置
const statCards = [
  {
    key: "activeAgents" as const,
    label: "活跃智能体",
    icon: Bot,
    href: "/agent-console/agents",
    color: "bg-violet-500",
    colorBg: "bg-violet-50",
    colorText: "text-violet-600",
    sparkColor: "#8b5cf6",
  },
  {
    key: "pendingTasks" as const,
    label: "待处理任务",
    icon: Briefcase,
    href: "/agent-console/workflows",
    color: "bg-blue-500",
    colorBg: "bg-blue-50",
    colorText: "text-blue-600",
    sparkColor: "#3b82f6",
  },
  {
    key: "totalCustomers" as const,
    label: "客户总数",
    icon: Users,
    href: "/trade/customers",
    color: "bg-emerald-500",
    colorBg: "bg-emerald-50",
    colorText: "text-emerald-600",
    sparkColor: "#10b981",
  },
  {
    key: "pendingReview" as const,
    label: "待审核内容",
    icon: Mail,
    href: "/marketing/publish",
    color: "bg-amber-500",
    colorBg: "bg-amber-50",
    colorText: "text-amber-600",
    sparkColor: "#f59e0b",
  },
];

// 迷你趋势图组件
function SparkLine({ data, color, width = 80, height = 32 }: { data: number[]; color: string; width?: number; height?: number }) {
  if (data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((v - min) / range) * (height - 4) - 2;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg width={width} height={height} className="opacity-60">
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={points} />
    </svg>
  );
}

// 空状态 SVG 插画组件
function EmptyStateIllustration({ type }: { type: "activity" | "recent" | "system" }) {
  if (type === "activity") {
    return (
      <svg width="120" height="120" viewBox="0 0 120 120" fill="none" className="mx-auto mb-3">
        <circle cx="60" cy="60" r="50" fill="currentColor" opacity="0.04" />
        <rect x="32" y="35" width="56" height="40" rx="8" fill="currentColor" opacity="0.06" />
        <circle cx="50" cy="50" r="6" fill="currentColor" opacity="0.1" />
        <circle cx="70" cy="50" r="6" fill="currentColor" opacity="0.08" />
        <path d="M42 68 H78" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.1" />
        <circle cx="60" cy="88" r="4" fill="currentColor" opacity="0.12" />
        <path d="M56 92 L60 96 L64 92" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.15" />
      </svg>
    );
  }
  if (type === "recent") {
    return (
      <svg width="120" height="120" viewBox="0 0 120 120" fill="none" className="mx-auto mb-3">
        <circle cx="60" cy="60" r="50" fill="currentColor" opacity="0.04" />
        <rect x="30" y="30" width="60" height="8" rx="4" fill="currentColor" opacity="0.06" />
        <rect x="30" y="44" width="48" height="8" rx="4" fill="currentColor" opacity="0.05" />
        <rect x="30" y="58" width="54" height="8" rx="4" fill="currentColor" opacity="0.04" />
        <circle cx="84" cy="82" r="14" fill="currentColor" opacity="0.06" />
        <path d="M79 82 L87 82 M83 78 L83 86" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.12" />
      </svg>
    );
  }
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" fill="none" className="mx-auto mb-3">
      <circle cx="60" cy="60" r="50" fill="currentColor" opacity="0.04" />
      <rect x="38" y="28" width="44" height="56" rx="6" fill="currentColor" opacity="0.06" />
      <path d="M48 46 L72 46" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.08" />
      <path d="M48 56 L64 56" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.06" />
      <path d="M48 66 L68 66" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.05" />
      <circle cx="60" cy="40" r="5" fill="currentColor" opacity="0.1" />
    </svg>
  );
}

// 状态类型
interface Stats {
  activeAgents: number;
  pendingTasks: number;
  totalCustomers: number;
  pendingReview: number;
}

interface Activity {
  id: string;
  agentName: string;
  taskName: string;
  status: string;
  startTime: string;
  endTime?: string;
  duration?: number;
}

interface RecentUsed {
  id: string;
  title: string;
  href: string;
  timestamp: string;
  type: string;
  details?: Record<string, any>;
}

interface ServiceStatus {
  name: string;
  status: "healthy" | "degraded" | "error";
  latency?: number;
  message?: string;
  details?: Record<string, any>;
}

interface SystemStatus {
  overallStatus: "healthy" | "degraded" | "error";
  services: ServiceStatus[];
  system: {
    cpu: number;
    memory: number;
    uptime: number;
  };
}

interface Task {
  id: string;
  type: string;
  title: string;
  description?: string;
  status: string;
  agentName?: string;
  startTime?: string;
  createdAt?: string;
  endTime?: string;
  duration?: number;
  steps?: any[];
  result?: any;
  error?: string;
  channels?: string[];
  qualityScore?: number;
}

export function DashboardContent() {
  const router = useRouter();

  // 数据状态
  const [stats, setStats] = useState<Stats>({
    activeAgents: 0,
    pendingTasks: 0,
    totalCustomers: 0,
    pendingReview: 0,
  });
  const [activities, setActivities] = useState<Activity[]>([]);
  const [recentUsed, setRecentUsed] = useState<RecentUsed[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);

  // 模拟趋势数据（基于实际值的合理模拟）
  const [sparkData] = useState<Record<string, number[]>>({
    activeAgents: [0, 0, 0, 0, 0, 0, 0],
    pendingTasks: [2, 3, 1, 0, 0, 0, 0],
    totalCustomers: [0, 0, 0, 0, 0, 0, 0],
    pendingReview: [1, 0, 2, 1, 0, 0, 0],
  });

  // UI状态
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
  const [isLoadingTask, setIsLoadingTask] = useState(false);

  // 加载仪表盘数据
  const loadDashboardData = useCallback(async (skipLoading = false) => {
    if (!skipLoading) setIsLoading(true);

    try {
      const [statsRes, statusRes] = await Promise.all([
        fetch("/api/dashboard/stats", {
          cache: 'no-store'
        }).catch((err) => {
          console.error("[Dashboard] Stats fetch failed:", err);
          return null;
        }),
        fetch("/api/dashboard/status", {
          cache: 'no-store'
        }).catch(() => null),
      ]);

      if (statsRes?.ok) {
        const data = await statsRes.json();
        if (data.success) {
          setStats(data.stats);
          setActivities(data.recentActivities || []);
          setRecentUsed(data.recentUsed || []);
        }
      }

      if (statusRes?.ok) {
        const data = await statusRes.json();
        if (data.success) {
          setSystemStatus(data);
        }
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error("[Dashboard] Load error:", error);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // 刷新数据
  const refreshData = () => {
    setIsRefreshing(true);
    loadDashboardData();
  };

  // 查看任务详情
  const viewTaskDetail = async (taskId: string) => {
    setIsLoadingTask(true);
    setIsTaskDialogOpen(true);

    try {
      const response = await fetch("/api/dashboard/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSelectedTask(data.task);
        }
      }
    } catch (error) {
      console.error("[Task Detail] Error:", error);
    } finally {
      setIsLoadingTask(false);
    }
  };

  // 记录用户访问
  const trackVisit = async (title: string, href: string, type: string = "feature") => {
    try {
      await fetch("/api/dashboard/stats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, href, type }),
      });
    } catch (error) {
      console.error("[Track Visit] Error:", error);
    }
  };

  useEffect(() => {
    let cancelled = false;

    loadDashboardData();

    const interval = setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch("/api/dashboard/status", {
          cache: 'no-store'
        });
        if (cancelled) return;
        const data = await res.json();
        if (!cancelled && data.success) {
          setSystemStatus(data);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !cancelled) {
          console.error("[Dashboard] Status refresh error:", err);
        }
      }
    }, 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [loadDashboardData]);

  // 格式化时间
  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();

    if (diff < 60000) return "刚刚";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
    return date.toLocaleDateString("zh-CN");
  };

  // 获取状态颜色
  const getStatusColor = (status: string) => {
    switch (status) {
      case "healthy":
      case "completed":
        return "bg-emerald-500";
      case "degraded":
      case "in_progress":
        return "bg-amber-500";
      case "error":
      case "failed":
        return "bg-red-500";
      default:
        return "bg-slate-400";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "healthy":
        return <Badge variant="outline" className="text-emerald-600 border-emerald-200 bg-emerald-50">正常</Badge>;
      case "degraded":
        return <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50">待配置</Badge>;
      case "error":
        return <Badge variant="outline" className="text-red-600 border-red-200 bg-red-50">异常</Badge>;
      default:
        return <Badge variant="outline">未知</Badge>;
    }
  };

  const getTaskStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return <Badge className="gap-1 bg-emerald-500 hover:bg-emerald-600"><CheckCircle className="h-3 w-3" />已完成</Badge>;
      case "in_progress":
        return <Badge variant="secondary" className="gap-1"><Loader2 className="h-3 w-3 animate-spin" />执行中</Badge>;
      case "pending":
        return <Badge variant="outline" className="gap-1 text-slate-600"><Clock className="h-3 w-3" />待执行</Badge>;
      case "failed":
        return <Badge variant="destructive" className="gap-1"><XCircle className="h-3 w-3" />失败</Badge>;
      case "approved":
        return <Badge variant="outline" className="gap-1 text-emerald-600 border-emerald-200">已批准</Badge>;
      case "published":
        return <Badge className="gap-1 bg-primary hover:bg-primary/90"><Share2 className="h-3 w-3" />已发布</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <MainLayout title="工作台">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  const allEmpty = stats.activeAgents === 0 && stats.pendingTasks === 0 && stats.totalCustomers === 0 && stats.pendingReview === 0;

  return (
    <MainLayout title="工作台">
      <div className="space-y-6 animate-fade-in">
        {/* ====== 欢迎横幅 — 升级版 ====== */}
        <Card className="border-0 overflow-hidden shadow-sm relative">
          {/* 背景图层 */}
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-violet-500/8 to-indigo-500/5" />
          <div className="absolute inset-0 opacity-[0.03]" style={{
            backgroundImage: `url('/dashboard-hero-bg.jpg')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }} />
          {/* 装饰光斑 */}
          <div className="absolute -top-20 -right-20 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-violet-500/5 rounded-full blur-2xl" />

          <CardContent className="p-6 md:p-8 relative">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <Zap className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">
                      欢迎回来，CEO
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {new Date().toLocaleDateString("zh-CN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                    </p>
                  </div>
                </div>
                {allEmpty && (
                  <p className="text-sm text-muted-foreground max-w-md">
                    平台已就绪。从下方选择一个功能模块开始，或使用快捷操作发布你的第一个任务。
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {quickActions.map((action) => (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => trackVisit(action.title, action.href, "quick_action")}
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2 glass-effect hover:bg-white/80 transition-all"
                    >
                      <action.icon className={`h-4 w-4 ${action.color}`} />
                      <span>{action.title}</span>
                    </Button>
                  </Link>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ====== 数据概览 — 升级版 ====== */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card) => {
            const value = stats[card.key];
            const isEmpty = value === 0;
            return (
              <Link key={card.key} href={card.href}>
                <Card className="hover-lift border-0 shadow-sm group relative overflow-hidden">
                  {/* 微妙的背景色 */}
                  <div className={`absolute inset-0 ${card.colorBg} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />
                  <CardContent className="p-5 relative">
                    <div className="flex items-start justify-between">
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground font-medium">{card.label}</p>
                        <p className={`text-3xl font-bold text-foreground tracking-tight ${isEmpty ? "text-muted-foreground/40" : ""}`}>
                          {value}
                        </p>
                        <p className={`text-xs ${isEmpty ? "text-muted-foreground/50" : "text-emerald-600"}`}>
                          {isEmpty ? "暂无数据" : "较昨日 +0%"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.color} shadow-sm`}>
                          <card.icon className="h-5 w-5 text-white" />
                        </div>
                        <SparkLine data={sparkData[card.key]} color={card.sparkColor} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        {/* ====== 功能导航 — 升级版（核心模块放大 + 普通模块紧凑） ====== */}
        <div className="space-y-4">
          {/* 核心模块 — 大卡片 */}
          <div className="grid gap-4 md:grid-cols-2">
            {modules.filter(m => m.featured).map((module) => (
              <Link
                key={module.href}
                href={module.href}
                onClick={() => trackVisit(module.title, module.href, "module")}
              >
                <Card className="hover-lift border-0 shadow-sm group overflow-hidden relative h-[140px]">
                  <div className="absolute inset-0 bg-gradient-to-br from-transparent to-black/[0.02] group-hover:to-black/[0.04] transition-colors" />
                  <CardContent className="p-6 h-full relative flex flex-col justify-between">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-4">
                        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg ${module.color}`}>
                          <module.icon className="h-7 w-7" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-semibold text-foreground">{module.title}</h3>
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-0">
                              核心
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">{module.description}</p>
                        </div>
                      </div>
                      <ArrowRight className="h-5 w-5 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      <Rocket className="h-3.5 w-3.5 text-primary/60" />
                      <span className="text-xs text-primary/70 font-medium">立即使用</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>

          {/* 其他模块 — 紧凑卡片 */}
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">更多功能</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {modules.filter(m => !m.featured).map((module) => (
                  <Link
                    key={module.href}
                    href={module.href}
                    onClick={() => trackVisit(module.title, module.href, "module")}
                  >
                    <div className="group flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/60 transition-all cursor-pointer">
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${module.color}`}>
                        <module.icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{module.title}</h3>
                        <p className="text-xs text-muted-foreground truncate">{module.description}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground/30 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ====== 最近使用和系统状态 ====== */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* 最近使用 */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base font-semibold">最近使用</CardTitle>
              </div>
              <CardDescription className="text-muted-foreground">快速访问最近使用的功能</CardDescription>
            </CardHeader>
            <CardContent>
              {recentUsed.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <EmptyStateIllustration type="recent" />
                  <p className="text-sm font-medium">暂无使用记录</p>
                  <p className="text-xs text-muted-foreground mt-1 mb-4">开始使用平台功能后，记录将出现在这里</p>
                  <Link href="/agent-console/chat">
                    <Button size="sm" className="gap-1.5 text-xs">
                      <Sparkles className="h-3 w-3" />
                      开始探索
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentUsed.map((item, index) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 rounded-xl hover:bg-secondary/50 transition-colors cursor-pointer"
                      onClick={() => {
                        if (item.details?.taskId) {
                          viewTaskDetail(item.details.taskId);
                        } else {
                          router.push(item.href);
                        }
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-foreground text-xs font-semibold">
                          {index + 1}
                        </div>
                        <div>
                          <span className="font-medium text-foreground text-sm">{item.title}</span>
                          {item.details?.taskName && (
                            <p className="text-xs text-muted-foreground">{item.details.taskName}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.details?.taskId && (
                          <Button variant="ghost" size="sm" className="h-7 text-xs">
                            <ExternalLink className="h-3 w-3 mr-1" />
                            详情
                          </Button>
                        )}
                        <span className="text-xs text-muted-foreground">{formatTime(item.timestamp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 系统状态 */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base font-semibold">系统状态</CardTitle>
                  </div>
                  <CardDescription className="text-muted-foreground">实时监控各模块运行状态</CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={refreshData}
                  disabled={isRefreshing}
                  className="h-8 w-8 p-0"
                >
                  <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {systemStatus ? (
                <div className="space-y-4">
                  {/* 总体状态 */}
                  <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/50">
                    <div className="flex items-center gap-2">
                      {systemStatus.overallStatus === "healthy" ? (
                        <CheckCircle className="h-5 w-5 text-emerald-500" />
                      ) : systemStatus.overallStatus === "degraded" ? (
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-500" />
                      )}
                      <span className="font-medium text-foreground">系统总体状态</span>
                    </div>
                    {getStatusBadge(systemStatus.overallStatus)}
                  </div>

                  {/* 各服务状态 */}
                  <div className="space-y-1">
                    {systemStatus.services.map((service) => (
                      <div key={service.name} className="flex items-center justify-between p-2.5 rounded-lg hover:bg-secondary/30 transition-colors">
                        <div className="flex items-center gap-2.5">
                          <div className={`h-2 w-2 rounded-full ${getStatusColor(service.status)}`} />
                          <span className="text-sm text-foreground">{service.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {service.latency && (
                            <span className="text-xs text-muted-foreground font-mono">{service.latency}ms</span>
                          )}
                          {getStatusBadge(service.status)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 系统资源 */}
                  <div className="pt-3 border-t border-border space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">内存使用</span>
                      <span className="font-medium text-foreground font-mono">{systemStatus.system.memory}%</span>
                    </div>
                    <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-2 rounded-full transition-all duration-500 ${systemStatus.system.memory > 80 ? "bg-red-500" : systemStatus.system.memory > 60 ? "bg-amber-500" : "bg-primary"}`}
                        style={{ width: `${systemStatus.system.memory}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-6 text-muted-foreground">
                  <EmptyStateIllustration type="system" />
                  <p className="text-sm font-medium">加载系统状态...</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ====== 智能体活动 — 升级版 ====== */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-muted-foreground" />
                  <CardTitle className="text-base font-semibold">智能体活动</CardTitle>
                </div>
                <CardDescription className="text-muted-foreground">最近的智能体执行记录</CardDescription>
              </div>
              <Link href="/agent-console/workflows">
                <Button variant="ghost" size="sm" className="gap-2">
                  <span>查看全部</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <EmptyStateIllustration type="activity" />
                <p className="text-sm font-medium">暂无智能体活动记录</p>
                <p className="text-xs text-muted-foreground mt-1 mb-4">创建并执行任务后，活动记录将在此显示</p>
                <Link href="/agent-console/chat">
                  <Button size="sm" className="gap-1.5 text-xs">
                    <Bot className="h-3 w-3" />
                    开始对话
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {activities.map((activity) => (
                  <div
                    key={activity.id}
                    className="flex items-center justify-between p-3 rounded-xl hover:bg-secondary/50 transition-colors cursor-pointer"
                    onClick={() => viewTaskDetail(activity.id)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-medium text-sm text-foreground">{activity.agentName}</p>
                        <p className="text-xs text-muted-foreground">{activity.taskName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {getTaskStatusBadge(activity.status)}
                      <span className="text-xs text-muted-foreground">
                        {formatTime(activity.startTime)}
                      </span>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 任务详情对话框 */}
      <Dialog open={isTaskDialogOpen} onOpenChange={setIsTaskDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedTask?.type === "workflow" && <Bot className="h-5 w-5 text-primary" />}
              {selectedTask?.type === "content" && <FileText className="h-5 w-5 text-primary" />}
              {selectedTask?.type === "task" && <Briefcase className="h-5 w-5 text-primary" />}
              任务详情
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {selectedTask?.title}
            </DialogDescription>
          </DialogHeader>

          {isLoadingTask ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : selectedTask ? (
            <ScrollArea className="max-h-[60vh]">
              <div className="space-y-4">
                {/* 基本信息 */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">状态</p>
                    {getTaskStatusBadge(selectedTask.status)}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">类型</p>
                    <p className="text-sm font-medium">
                      {selectedTask.type === "workflow" && "工作流任务"}
                      {selectedTask.type === "content" && "内容发布"}
                      {selectedTask.type === "task" && "待办任务"}
                    </p>
                  </div>
                  {selectedTask.agentName && (
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">执行智能体</p>
                      <p className="text-sm font-medium">{selectedTask.agentName}</p>
                    </div>
                  )}
                  {selectedTask.duration && (
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">执行时长</p>
                      <p className="text-sm font-medium">{selectedTask.duration}ms</p>
                    </div>
                  )}
                  {selectedTask.qualityScore && (
                    <div className="space-y-1">
                      <p className="text-sm text-muted-foreground">质量评分</p>
                      <p className="text-sm font-medium">{selectedTask.qualityScore}/100</p>
                    </div>
                  )}
                </div>

                {/* 描述 */}
                {selectedTask.description && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">描述</p>
                    <p className="text-sm">{selectedTask.description}</p>
                  </div>
                )}

                {/* 执行步骤 */}
                {selectedTask.steps && selectedTask.steps.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">执行步骤</p>
                    <div className="space-y-2">
                      {selectedTask.steps.map((step: any, index: number) => (
                        <div key={index} className="flex items-start gap-2 p-3 rounded-lg bg-secondary/50">
                          <div className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                            step.status === "completed" ? "bg-emerald-500 text-white" :
                            step.status === "running" ? "bg-amber-500 text-white" :
                            "bg-secondary"
                          }`}>
                            {step.status === "completed" ? "✓" : index + 1}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{step.name}</p>
                            {step.output && (
                              <p className="text-xs text-muted-foreground">{step.output}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 发布渠道 */}
                {selectedTask.channels && selectedTask.channels.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">发布渠道</p>
                    <div className="flex flex-wrap gap-2">
                      {selectedTask.channels.map((channel: string) => (
                        <Badge key={channel} variant="secondary">{channel}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* 错误信息 */}
                {selectedTask.error && (
                  <div className="space-y-2">
                    <p className="text-sm text-destructive">错误信息</p>
                    <p className="text-sm bg-destructive/10 p-3 rounded-lg border border-destructive/20">{selectedTask.error}</p>
                  </div>
                )}

                {/* 时间信息 */}
                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-border">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">创建时间</p>
                    <p className="text-xs">
                      {new Date(selectedTask.startTime || selectedTask.createdAt || "").toLocaleString("zh-CN")}
                    </p>
                  </div>
                  {selectedTask.endTime && (
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">完成时间</p>
                      <p className="text-xs">{new Date(selectedTask.endTime).toLocaleString("zh-CN")}</p>
                    </div>
                  )}
                </div>
              </div>
            </ScrollArea>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsTaskDialogOpen(false)}>
              关闭
            </Button>
            {selectedTask?.status === "pending" && (
              <Button>
                <Play className="h-4 w-4 mr-2" />
                执行任务
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
