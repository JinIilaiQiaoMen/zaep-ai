"use client";

import { useRouter } from "next/navigation";
import { usePageTitle } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Activity,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  Pause,
  Play,
  RefreshCw,
  Bot,
  ChevronRight,
  AlertTriangle,
  Loader2,
  Zap,
  Coins,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";

// 工作流状态
type WorkflowStatus = "pending" | "running" | "completed" | "failed" | "paused";

// 执行记录类型
interface ExecutionRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  status: WorkflowStatus;
  progress: number;
  triggerType: string;
  triggerBy: string;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  errorMessage?: string;
  logs?: Array<{
    timestamp: string;
    level: string;
    message: string;
    nodeId?: string;
  }>;
  steps: ExecutionStep[];
  createdAt: string;
  // Token消耗统计
  tokenUsage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cost: number;
  };
  // 关联的任务ID
  taskId?: string;
}

// 执行步骤类型
interface ExecutionStep {
  id: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  duration: number | null;
  errorMessage?: string;
  startedAt: string | null;
  completedAt: string | null;
}

// 统计数据类型
interface StatsData {
  total: number;
  active: number;
  paused: number;
  totalRuns: number;
  runningExecutions: number;
}

const statusConfig: Record<
  WorkflowStatus,
  { label: string; color: string; bgColor: string; icon: React.ElementType }
> = {
  pending: {
    label: "待执行",
    color: "text-gray-600",
    bgColor: "bg-gray-100",
    icon: Clock,
  },
  running: {
    label: "执行中",
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    icon: Loader2,
  },
  completed: {
    label: "已完成",
    color: "text-green-600",
    bgColor: "bg-green-100",
    icon: CheckCircle,
  },
  failed: {
    label: "失败",
    color: "text-red-600",
    bgColor: "bg-red-100",
    icon: XCircle,
  },
  paused: {
    label: "已暂停",
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    icon: Pause,
  },
};

// 触发类型映射
const triggerTypeMap: Record<string, string> = {
  manual: "手动触发",
  schedule: "定时触发",
  webhook: "Webhook",
  event: "事件触发",
};

export default function WorkflowsPage() {
  const router = useRouter();
  usePageTitle("工作流监控");
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [stats, setStats] = useState<StatsData>({
    total: 0,
    active: 0,
    paused: 0,
    totalRuns: 0,
    runningExecutions: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedExecution, setSelectedExecution] = useState<ExecutionRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const abortControllerRef = useState<AbortController | null>(null)[1];

  const loadExecutions = async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/workflow-executions?recent=true&limit=50", { signal });
      if (response.ok) {
        const data = await response.json();
        if (!signal?.aborted) {
          setExecutions(data.data || []);
        }
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error("Failed to load executions:", error);
      }
    }
  };

  const loadStats = async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/workflows?stats=true", { signal });
      if (response.ok) {
        const data = await response.json();
        if (!signal?.aborted) {
          setStats(data.data || stats);
        }
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error("Failed to load stats:", error);
      }
    }
  };

  useEffect(() => {
    const abortController = new AbortController();
    const signal = abortController.signal;

    const loadData = async () => {
      setIsLoading(true);
      await Promise.all([loadExecutions(signal), loadStats(signal)]);
      if (!signal.aborted) {
        setIsLoading(false);
      }
    };
    loadData();

    const interval = setInterval(() => {
      if (!signal.aborted) {
        loadExecutions(signal);
        loadStats(signal);
      }
    }, 30000);

    return () => {
      abortController.abort();
      clearInterval(interval);
    };
  }, []);

  // 手动刷新
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([loadExecutions(), loadStats()]);
    setIsRefreshing(false);
  };

  // 过滤执行记录
  const filteredExecutions = executions.filter((exec) => {
    const matchesSearch =
      exec.workflowName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || exec.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // 格式化时间
  const formatTime = (time: string | null) => {
    if (!time) return "-";
    return new Date(time).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // 格式化持续时间
  const formatDuration = (ms: number | null) => {
    if (!ms) return "-";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}min`;
  };

  // 查看执行详情
  const handleViewDetails = async (executionId: string) => {
    try {
      const response = await fetch(`/api/workflow-executions/${executionId}`);
      if (response.ok) {
        const data = await response.json();
        setSelectedExecution(data.data);
      }
    } catch (error) {
      console.error("Failed to load execution details:", error);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 min-h-[calc(100vh-8rem)]">
        {/* 左侧列表 */}
        <div className="flex-1 space-y-6">
          {/* 统计卡片 */}
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            <Card className="cursor-pointer hover:border-primary/50" onClick={() => setStatusFilter("all")}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold">{stats.total}</p>
                    <p className="text-sm text-muted-foreground">工作流总数</p>
                  </div>
                  <Activity className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-blue-500/50" onClick={() => setStatusFilter("running")}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-blue-600">{stats.runningExecutions}</p>
                    <p className="text-sm text-muted-foreground">执行中</p>
                  </div>
                  <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-green-500/50" onClick={() => setStatusFilter("completed")}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-green-600">{stats.totalRuns.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">总执行次数</p>
                  </div>
                  <Zap className="h-8 w-8 text-green-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-amber-500/50">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-amber-600">
                      {executions.reduce((sum, e) => sum + (e.tokenUsage?.totalTokens || 0), 0).toLocaleString()}
                    </p>
                    <p className="text-sm text-muted-foreground">Token消耗</p>
                  </div>
                  <Coins className="h-8 w-8 text-amber-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-purple-500/50">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-purple-600">
                      ¥{executions.reduce((sum, e) => sum + (e.tokenUsage?.cost || 0), 0).toFixed(2)}
                    </p>
                    <p className="text-sm text-muted-foreground">总成本</p>
                  </div>
                  <Coins className="h-8 w-8 text-purple-500" />
                </div>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:border-amber-500/50" onClick={() => setStatusFilter("paused")}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-amber-600">{stats.paused}</p>
                    <p className="text-sm text-muted-foreground">已暂停</p>
                  </div>
                  <Pause className="h-8 w-8 text-amber-500" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 执行记录列表 */}
          <Card className="flex-1">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>执行记录</CardTitle>
                  <CardDescription>监控工作流执行状态</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="搜索工作流..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 w-64"
                    />
                  </div>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-32">
                      <SelectValue placeholder="状态" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部</SelectItem>
                      <SelectItem value="running">执行中</SelectItem>
                      <SelectItem value="pending">待执行</SelectItem>
                      <SelectItem value="completed">已完成</SelectItem>
                      <SelectItem value="paused">已暂停</SelectItem>
                      <SelectItem value="failed">失败</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                  >
                    <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : filteredExecutions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Activity className="h-12 w-12 mb-3" />
                  <p>暂无执行记录</p>
                  <p className="text-sm mt-1">工作流执行后，记录将显示在这里</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px] lg:h-[calc(100vh-24rem)]">
                  <div className="space-y-3">
                    {filteredExecutions.map((execution) => {
                      const config = statusConfig[execution.status];
                      const isSelected = selectedExecution?.id === execution.id;

                      return (
                        <Card
                          key={execution.id}
                          className={cn(
                            "cursor-pointer transition-all hover:shadow-md",
                            isSelected && "border-primary ring-1 ring-primary/20"
                          )}
                          onClick={() => handleViewDetails(execution.id)}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex items-start gap-3">
                                <div className={cn("p-2 rounded-lg", config.bgColor)}>
                                  <config.icon
                                    className={cn(
                                      "h-5 w-5",
                                      config.color,
                                      execution.status === "running" && "animate-spin"
                                    )}
                                  />
                                </div>
                                <div>
                                  <h3 className="font-semibold">{execution.workflowName}</h3>
                                  <div className="flex items-center gap-2 mt-1">
                                    <Badge variant="outline" className="text-xs">
                                      {triggerTypeMap[execution.triggerType] || execution.triggerType}
                                    </Badge>
                                    <span className="text-xs text-muted-foreground">
                                      触发者: {execution.triggerBy}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <Badge className={cn(config.bgColor, config.color, "border-0")}>
                                {config.label}
                              </Badge>
                            </div>

                            {/* 进度条 */}
                            {execution.status === "running" && (
                              <div className="mt-3">
                                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                                  <span>进度</span>
                                  <span>{execution.progress}%</span>
                                </div>
                                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                                  <div
                                    className="h-full bg-primary rounded-full transition-all"
                                    style={{ width: `${execution.progress}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            {/* 时间信息 */}
                            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                开始: {formatTime(execution.startedAt)}
                              </div>
                              {execution.status !== "running" && (
                                <div className="flex items-center gap-1">
                                  <ChevronRight className="h-3 w-3" />
                                  耗时: {formatDuration(execution.duration)}
                                </div>
                              )}
                              {execution.tokenUsage && (
                                <div className="flex items-center gap-1 text-amber-600">
                                  <Coins className="h-3 w-3" />
                                  {execution.tokenUsage.totalTokens.toLocaleString()} tokens
                                </div>
                              )}
                            </div>

                            {/* 跳转任务按钮 */}
                            {execution.taskId && (
                              <div className="flex items-center gap-2 mt-3 pt-3 border-t">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    // 跳转到任务详情
                                    router.push(`/agent-console/tasks?id=${execution.taskId}`);
                                  }}
                                >
                                  <ArrowRight className="h-3 w-3" />
                                  查看关联任务
                                </Button>
                              </div>
                            )}

                            {/* 错误信息 */}
                            {execution.status === "failed" && execution.errorMessage && (
                              <div className="mt-3 p-2 rounded bg-red-50 border border-red-200 text-xs text-red-600 flex items-center gap-2">
                                <AlertTriangle className="h-3 w-3 flex-shrink-0" />
                                {execution.errorMessage}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 右侧详情面板 */}
        <Card className="w-full lg:w-80 flex-shrink-0">
          <CardHeader>
            <CardTitle>执行详情</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedExecution ? (
              <div className="space-y-4">
                {/* 基本信息 */}
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <Bot className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{selectedExecution.workflowName}</p>
                      <p className="text-xs text-muted-foreground">
                        {triggerTypeMap[selectedExecution.triggerType] || selectedExecution.triggerType}
                      </p>
                    </div>
                    {selectedExecution.taskId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1"
                        onClick={() => {
                          router.push(`/agent-console/tasks?id=${selectedExecution.taskId}`);
                        }}
                      >
                        <ExternalLink className="h-4 w-4" />
                        任务
                      </Button>
                    )}
                  </div>
                </div>

                {/* Token消耗统计 */}
                {selectedExecution.tokenUsage && (
                  <div className="space-y-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                    <h4 className="text-sm font-medium flex items-center gap-2">
                      <Coins className="h-4 w-4 text-amber-600" />
                      Token消耗
                    </h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">输入:</span>
                        <span className="font-medium">{selectedExecution.tokenUsage.inputTokens.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">输出:</span>
                        <span className="font-medium">{selectedExecution.tokenUsage.outputTokens.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between col-span-2 border-t pt-2 mt-1">
                        <span className="text-muted-foreground">总计:</span>
                        <span className="font-bold text-amber-600">{selectedExecution.tokenUsage.totalTokens.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between col-span-2">
                        <span className="text-muted-foreground">预估成本:</span>
                        <span className="font-bold text-purple-600">¥{selectedExecution.tokenUsage.cost.toFixed(4)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 执行步骤 */}
                <div className="space-y-2">
                  <h4 className="text-sm font-medium">执行步骤</h4>
                  {selectedExecution.steps && selectedExecution.steps.length > 0 ? (
                    selectedExecution.steps.map((step, index) => (
                      <div
                        key={step.id}
                        className="flex items-center gap-3 p-2 rounded-lg bg-muted/50"
                      >
                        <div
                          className={cn(
                            "h-6 w-6 rounded-full flex items-center justify-center text-xs font-medium",
                            step.status === "completed"
                              ? "bg-green-500 text-white"
                              : step.status === "running"
                              ? "bg-blue-500 text-white"
                              : step.status === "failed"
                              ? "bg-red-500 text-white"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {step.status === "completed" ? (
                            <CheckCircle className="h-3 w-3" />
                          ) : step.status === "running" ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : step.status === "failed" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            index + 1
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm">{step.nodeName}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDuration(step.duration) || "等待中"}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">暂无步骤记录</p>
                  )}
                </div>

                {/* 执行日志 */}
                {selectedExecution.logs && selectedExecution.logs.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">执行日志</h4>
                    <ScrollArea className="h-32 rounded border bg-muted/30 p-2">
                      <div className="space-y-1 text-xs font-mono">
                        {selectedExecution.logs.map((log: any, index: number) => (
                          <div
                            key={index}
                            className={cn(
                              log.level === "error" && "text-red-600",
                              log.level === "warn" && "text-amber-600",
                              log.level === "info" && "text-blue-600"
                            )}
                          >
                            [{log.timestamp}] {log.message}
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Activity className="h-12 w-12 mb-3" />
                <p>选择一条执行记录查看详情</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
  );
}
