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
} from "lucide-react";
import Link from "next/link";
import { useState, useEffect, useCallback } from "react";

// 模块卡片数据
const modules = [
  {
    title: "数据监控中心",
    icon: Activity,
    href: "/monitoring",
    description: "实时监控数据状态，数据持久化管理",
    color: "bg-blue-500",
  },
  {
    title: "智能体控制台",
    icon: Bot,
    href: "/agent-console/chat",
    description: "与智能体对话，管理Agent，监控工作流",
    color: "bg-violet-500",
  },
  {
    title: "外贸业务",
    icon: Globe,
    href: "/trade/leads",
    description: "线索管理、客户搜索、邮件生成",
    color: "bg-emerald-500",
  },
  {
    title: "企业管理",
    icon: Building2,
    href: "/enterprise/organization",
    description: "人事、财务、资产全流程管理",
    color: "bg-amber-500",
  },
  {
    title: "智能营销",
    icon: Megaphone,
    href: "/marketing/publish",
    description: "供应链、内容生成、全渠道发布",
    color: "bg-pink-500",
  },
  {
    title: "数据获取",
    icon: Database,
    href: "/data/crawler",
    description: "智能爬虫、批量采集、内容提取",
    color: "bg-cyan-500",
  },
  {
    title: "AI能力中台",
    icon: Brain,
    href: "/ai-hub/models",
    description: "模型管理、路由配置、用量统计",
    color: "bg-indigo-500",
  },
];

// 快捷操作
const quickActions = [
  { title: "发布任务", icon: Sparkles, href: "/agent-console/chat" },
  { title: "生成邮件", icon: Mail, href: "/trade/emails" },
  { title: "内容发布", icon: TrendingUp, href: "/marketing/publish" },
  { title: "数据采集", icon: Database, href: "/data/crawler" },
];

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

  return (
    <MainLayout title="工作台">
      <div className="space-y-6">
        {/* 欢迎横幅 */}
        <Card className="border-0 bg-gradient-to-r from-primary/5 via-primary/10 to-transparent">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="text-2xl font-semibold text-foreground">欢迎回来，CEO</h2>
                <p className="text-muted-foreground">
                  今天是 {new Date().toLocaleDateString("zh-CN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                </p>
              </div>
              <div className="hidden md:flex items-center gap-2">
                {quickActions.map((action) => (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => trackVisit(action.title, action.href, "quick_action")}
                  >
                    <Button variant="outline" size="sm" className="gap-2">
                      <action.icon className="h-4 w-4" />
                      <span>{action.title}</span>
                    </Button>
                  </Link>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 数据概览 */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Link href="/agent-console/agents">
            <Card className="hover-lift border-0 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">活跃智能体</p>
                    <p className="text-3xl font-semibold text-foreground">{stats.activeAgents}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                    <Bot className="h-6 w-6 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/agent-console/workflows">
            <Card className="hover-lift border-0 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">待处理任务</p>
                    <p className="text-3xl font-semibold text-foreground">{stats.pendingTasks}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/10">
                    <Briefcase className="h-6 w-6 text-violet-500" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/trade/customers">
            <Card className="hover-lift border-0 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">客户总数</p>
                    <p className="text-3xl font-semibold text-foreground">{stats.totalCustomers}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10">
                    <Users className="h-6 w-6 text-emerald-500" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link href="/marketing/publish">
            <Card className="hover-lift border-0 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">待审核内容</p>
                    <p className="text-3xl font-semibold text-foreground">{stats.pendingReview}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10">
                    <Mail className="h-6 w-6 text-amber-500" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* 功能导航区 */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">功能导航</CardTitle>
                <CardDescription className="text-muted-foreground">选择要使用的功能模块</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {modules.map((module) => (
                <Link
                  key={module.href}
                  href={module.href}
                  onClick={() => trackVisit(module.title, module.href, "module")}
                >
                  <Card className="hover-lift border-0 shadow-sm transition-all">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-4">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm`} style={{ backgroundColor: module.color }}>
                          <module.icon className="h-5 w-5" />
                        </div>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center justify-between">
                            <h3 className="font-medium text-foreground text-sm">{module.title}</h3>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {module.description}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 最近使用和系统状态 */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* 最近使用 */}
          <Card className="border-0 shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg">最近使用</CardTitle>
              <CardDescription className="text-muted-foreground">快速访问最近使用的功能</CardDescription>
            </CardHeader>
            <CardContent>
              {recentUsed.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Clock className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>暂无最近使用记录</p>
                  <p className="text-sm mt-1">使用功能后将在此显示</p>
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
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-foreground">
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
                  <CardTitle className="text-lg">系统状态</CardTitle>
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
                  {systemStatus.services.map((service) => (
                    <div key={service.name} className="flex items-center justify-between p-2">
                      <div className="flex items-center gap-2">
                        <div className={`h-2 w-2 rounded-full ${getStatusColor(service.status)}`} />
                        <span className="text-sm text-foreground">{service.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {service.latency && (
                          <span className="text-xs text-muted-foreground">{service.latency}ms</span>
                        )}
                        {getStatusBadge(service.status)}
                      </div>
                    </div>
                  ))}

                  {/* 系统资源 */}
                  <div className="pt-3 border-t border-border space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">内存使用</span>
                      <span className="font-medium text-foreground">{systemStatus.system.memory}%</span>
                    </div>
                    <div className="w-full bg-secondary rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${systemStatus.system.memory > 80 ? "bg-red-500" : systemStatus.system.memory > 60 ? "bg-amber-500" : "bg-primary"}`}
                        style={{ width: `${systemStatus.system.memory}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Activity className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>加载系统状态...</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 智能体活动 */}
        <Card className="border-0 shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">智能体活动</CardTitle>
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
                <Bot className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>暂无智能体活动记录</p>
                <p className="text-sm mt-1">执行任务后将在此显示</p>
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
