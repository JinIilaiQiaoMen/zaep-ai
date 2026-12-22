"use client";

import { usePageTitle } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ClipboardList,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  Pause,
  Play,
  RefreshCw,
  Bot,
  AlertTriangle,
  Loader2,
  Eye,
  Trash2,
  FileText,
  Calendar,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  ListTodo,
  Package,
  Flag,
  ScrollText,
  Download,
  Copy,
  Check,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chatStore";

type TaskStatus = "pending" | "assigned" | "in_progress" | "completed" | "failed" | "paused";
type TaskPriority = "urgent" | "high" | "medium" | "low";

interface SubTask {
  id: string;
  title: string;
  status: TaskStatus;
  progress: number;
}

interface Deliverable {
  id: string;
  name: string;
  type: string;
  size?: string;
  url?: string;
  content?: string;
  title?: string;
  createdAt?: string;
  status?: string;
  version?: number;
}

interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  agentName?: string;
  progress: number;
  progressMessage?: string;
  createdAt: string;
  updatedAt: string;
  subTasks?: SubTask[];
  deliverables?: Deliverable[];
  workflowId?: string;
}

interface StatsData {
  total: number;
  inProgress: number;
  completed: number;
  failed: number;
}

const statusConfig: Record<
  TaskStatus,
  { label: string; color: string; bgColor: string; icon: React.ElementType; borderColor: string }
> = {
  pending: {
    label: "待分配",
    color: "text-gray-600",
    bgColor: "bg-gray-100",
    borderColor: "border-gray-200",
    icon: Clock,
  },
  assigned: {
    label: "已分配",
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    borderColor: "border-blue-200",
    icon: Bot,
  },
  in_progress: {
    label: "进行中",
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    borderColor: "border-amber-200",
    icon: Loader2,
  },
  completed: {
    label: "已完成",
    color: "text-green-600",
    bgColor: "bg-green-100",
    borderColor: "border-green-200",
    icon: CheckCircle,
  },
  failed: {
    label: "失败",
    color: "text-red-600",
    bgColor: "bg-red-100",
    borderColor: "border-red-200",
    icon: XCircle,
  },
  paused: {
    label: "已暂停",
    color: "text-purple-600",
    bgColor: "bg-purple-100",
    borderColor: "border-purple-200",
    icon: Pause,
  },
};

const priorityConfig: Record<
  TaskPriority,
  { label: string; color: string; bgColor: string; icon: React.ElementType }
> = {
  urgent: {
    label: "紧急",
    color: "text-red-700",
    bgColor: "bg-red-200",
    icon: Flag,
  },
  high: {
    label: "高",
    color: "text-red-600",
    bgColor: "bg-red-100",
    icon: Flag,
  },
  medium: {
    label: "中",
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    icon: Flag,
  },
  low: {
    label: "低",
    color: "text-green-600",
    bgColor: "bg-green-100",
    icon: Flag,
  },
};

export default function TasksPage() {
  usePageTitle("任务管理");
  const { taskUpdateTrigger, setLastTaskUpdateTime } = useChatStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const tasksRef = useRef<Task[]>([]);
  const [stats, setStats] = useState<StatsData>({
    total: 0,
    inProgress: 0,
    completed: 0,
    failed: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [executingTaskIds, setExecutingTaskIds] = useState<Set<string>>(new Set());
  const [executeMessage, setExecuteMessage] = useState<{ taskId: string; type: "success" | "error" | "info"; text: string } | null>(null);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [deliverablesLoading, setDeliverablesLoading] = useState(false);
  const [expandedDeliverableId, setExpandedDeliverableId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const calculateStats = (taskList: Task[]): StatsData => {
    return {
      total: taskList.length,
      inProgress: taskList.filter((t) => t.status === "in_progress").length,
      completed: taskList.filter((t) => t.status === "completed").length,
      failed: taskList.filter((t) => t.status === "failed").length,
    };
  };

  const adaptTaskData = (rawTask: Record<string, unknown>): Task => {
    const validPriorities: TaskPriority[] = ["urgent", "high", "medium", "low"];
    const validStatuses: TaskStatus[] = ["pending", "assigned", "in_progress", "completed", "failed", "paused"];
    
    const rawPriority = rawTask.priority as string;
    const rawStatus = rawTask.status as string;
    const metadata = (rawTask.metadata as Record<string, unknown>) || {};
    const metadataProgress = metadata.progress as number | undefined;
    
    let progress = 0;
    if (typeof metadataProgress === "number") {
      progress = metadataProgress;
    } else if (rawStatus === "completed") {
      progress = 100;
    } else if (rawStatus === "in_progress") {
      progress = 10;
    }
    
    return {
      id: rawTask.id as string,
      title: rawTask.title as string,
      description: (rawTask.description as string) || "",
      status: (validStatuses.includes(rawStatus as TaskStatus) ? rawStatus : "pending") as TaskStatus,
      priority: (validPriorities.includes(rawPriority as TaskPriority) ? rawPriority : "medium") as TaskPriority,
      agentName: (rawTask.agentName as string) || (rawTask.assignedAgentName as string) || undefined,
      progress,
      createdAt: rawTask.createdAt as string,
      updatedAt: (rawTask.updatedAt as string) || (rawTask.createdAt as string),
      subTasks: rawTask.subTasks as SubTask[] | undefined,
      deliverables: rawTask.deliverables as Deliverable[] | undefined,
      workflowId: rawTask.workflowId as string | undefined,
      progressMessage: (metadata.progressMessage as string) || undefined,
    };
  };

  const loadTasks = async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/tasks", { signal });
      if (!response.ok) {
        throw new Error(`任务列表加载失败（HTTP ${response.status}）`);
      }
      const data = await response.json();
      const rawTasks = Array.isArray(data?.data) ? data.data : [];
      const taskList = rawTasks.map(adaptTaskData);
      if (!signal?.aborted) {
        setTasks(taskList);
        tasksRef.current = taskList;
        setStats(calculateStats(taskList));
        setLoadError(null);
      }
    } catch (error: unknown) {
      const err = error as { name?: string; message?: string };
      if (err?.name !== "AbortError") {
        console.error("加载任务列表失败:", error);
        if (!signal?.aborted) {
          setTasks([]);
          tasksRef.current = [];
          setStats({ total: 0, inProgress: 0, completed: 0, failed: 0 });
          setLoadError(err?.message || "任务列表加载失败，请稍后重试");
        }
      }
    }
  };

  const loadDeliverables = async (taskId: string) => {
    if (!taskId) return;
    setDeliverablesLoading(true);
    try {
      const response = await fetch(`/api/tasks/${taskId}/deliverables`, { cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        const list = (data?.data || []) as Deliverable[];
        setDeliverables(list);
      } else {
        setDeliverables([]);
      }
    } catch (error) {
      console.error("Failed to load deliverables:", error);
      setDeliverables([]);
    } finally {
      setDeliverablesLoading(false);
    }
  };

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId((v) => (v === id ? null : v)), 2000);
    } catch (error) {
      console.error("Copy failed:", error);
    }
  };

  const handleDownload = (del: Deliverable) => {
    if (!del.content) return;
    const ext = del.type === "report" ? "md" : "txt";
    const blob = new Blob([del.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${del.title || del.name || "deliverable"}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (selectedTask) {
      loadDeliverables(selectedTask.id);
    } else {
      setDeliverables([]);
      setExpandedDeliverableId(null);
    }
  }, [selectedTask?.id]);

  useEffect(() => {
    const abortController = new AbortController();
    const signal = abortController.signal;

    const loadData = async () => {
      setIsLoading(true);
      await loadTasks(signal);
      if (!signal.aborted) {
        setIsLoading(false);

        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const taskId = params.get('taskId');
          if (taskId) {
            setTimeout(() => {
              const target = (tasksRef.current.length > 0 ? tasksRef.current : []).find(
                (t) => t.id === taskId
              );
              if (target) {
                setSelectedTask(target);
              }
              const newUrl = window.location.pathname;
              window.history.replaceState({}, '', newUrl);
            }, 500);
          }
        }
      }
    };
    loadData();

    const interval = setInterval(() => {
      if (!signal.aborted) {
        loadTasks(signal);
      }
    }, 10000);

    return () => {
      abortController.abort();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (taskUpdateTrigger > 0) {
      loadTasks();
      setLastTaskUpdateTime(null);
    }
  }, [taskUpdateTrigger]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadTasks();
    setIsRefreshing(false);
  };

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || task.status === statusFilter;
    const matchesPriority = priorityFilter === "all" || task.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  const formatTime = (time: string) => {
    return new Date(time).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleViewDetails = (task: Task) => {
    setSelectedTask(task);
  };

  const handleExecute = async (taskId: string) => {
    if (executingTaskIds.has(taskId)) return;

    setExecutingTaskIds((prev) => new Set(prev).add(taskId));
    setExecuteMessage({ taskId, type: "info", text: "任务已启动，正在后台执行..." });

    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status: "in_progress" as TaskStatus, progress: 0, progressMessage: "任务开始执行..." } : t
      )
    );

    try {
      const response = await fetch(`/api/tasks/${taskId}/auto-execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data.success !== false) {
        const progress = data?.data?.progress ?? 0;
        const progressMessage = data?.data?.progressMessage || "任务执行中...";
        
        setExecuteMessage({ taskId, type: "info", text: `${progressMessage}（${progress}%）` });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: "in_progress" as TaskStatus, progress, progressMessage } : t
          )
        );
        
        if (selectedTask?.id === taskId) {
          setSelectedTask((prev) =>
            prev ? { ...prev, status: "in_progress" as TaskStatus, progress, progressMessage } : prev
          );
        }
      } else if (response.status === 409) {
        const progress = data?.data?.progress ?? 0;
        const progressMessage = data?.data?.progressMessage || "任务执行中...";
        setExecuteMessage({ taskId, type: "info", text: `${data.message || "任务正在执行中"}（${progress}%）` });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: "in_progress" as TaskStatus, progress, progressMessage } : t
          )
        );
      } else {
        const errMsg = data?.error || data?.details || `HTTP ${response.status}`;
        setExecuteMessage({ taskId, type: "error", text: `启动失败: ${errMsg}` });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, status: "failed" as TaskStatus } : t
          )
        );
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "网络错误";
      setExecuteMessage({ taskId, type: "error", text: `启动失败: ${errMsg}` });
    } finally {
      setExecutingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
      setTimeout(() => {
        setExecuteMessage((prev) => (prev?.taskId === taskId ? null : prev));
      }, 5000);
      loadTasks();
    }
  };

  const handlePause = async (taskId: string) => {
    try {
      const response = await fetch(`/api/tasks/${taskId}/pause`, {
        method: "POST",
      });
      if (response.ok) {
        loadTasks();
      }
    } catch (error) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, status: "paused" as TaskStatus } : t
        )
      );
      setStats(calculateStats(tasks.map((t) =>
        t.id === taskId ? { ...t, status: "paused" as TaskStatus } : t
      )));
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      const response = await fetch(`/api/tasks/${taskId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        loadTasks();
        if (selectedTask?.id === taskId) {
          setSelectedTask(null);
        }
      }
    } catch (error) {
      const newTasks = tasks.filter((t) => t.id !== taskId);
      setTasks(newTasks);
      setStats(calculateStats(newTasks));
      if (selectedTask?.id === taskId) {
        setSelectedTask(null);
      }
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-8rem)] overflow-hidden">
      <div className="flex-1 space-y-6 overflow-y-auto pr-2">
        <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
          <Card
            className="cursor-pointer hover:border-primary/50 transition-all"
            onClick={() => setStatusFilter("all")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">全部任务</p>
                </div>
                <ClipboardList className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-amber-500/50 transition-all"
            onClick={() => setStatusFilter("in_progress")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.inProgress}</p>
                  <p className="text-sm text-muted-foreground">进行中</p>
                </div>
                <Loader2 className="h-8 w-8 text-amber-500 animate-spin" />
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-green-500/50 transition-all"
            onClick={() => setStatusFilter("completed")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.completed}</p>
                  <p className="text-sm text-muted-foreground">已完成</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card
            className="cursor-pointer hover:border-red-500/50 transition-all"
            onClick={() => setStatusFilter("failed")}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-red-600">{stats.failed}</p>
                  <p className="text-sm text-muted-foreground">失败/异常</p>
                </div>
                <XCircle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <CardTitle>任务列表</CardTitle>
                <CardDescription>管理和监控所有智能体任务</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索任务..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-56"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="状态" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部</SelectItem>
                    <SelectItem value="pending">待分配</SelectItem>
                    <SelectItem value="assigned">已分配</SelectItem>
                    <SelectItem value="in_progress">进行中</SelectItem>
                    <SelectItem value="completed">已完成</SelectItem>
                    <SelectItem value="failed">失败</SelectItem>
                    <SelectItem value="paused">已暂停</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-28">
                    <SelectValue placeholder="优先级" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部</SelectItem>
                    <SelectItem value="high">高</SelectItem>
                    <SelectItem value="medium">中</SelectItem>
                    <SelectItem value="low">低</SelectItem>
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
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : loadError ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <AlertTriangle className="h-12 w-12 mb-3 text-amber-500" />
                <p className="text-destructive">{loadError}</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setIsRefreshing(true);
                    loadTasks().finally(() => setIsRefreshing(false));
                  }}
                  disabled={isRefreshing}
                >
                  {isRefreshing ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4 mr-2" />
                  )}
                  重新加载
                </Button>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <ClipboardList className="h-12 w-12 mb-3" />
                <p>暂无任务</p>
                <p className="text-sm mt-1">创建新任务后将显示在这里</p>
              </div>
            ) : (
              <ScrollArea className="h-[calc(100vh-24rem)]">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredTasks.map((task) => {
                    const statusCfg = statusConfig[task.status];
                    const priorityCfg = priorityConfig[task.priority];
                    const isSelected = selectedTask?.id === task.id;

                    return (
                      <Card
                        key={task.id}
                        className={cn(
                          "cursor-pointer transition-all hover:shadow-md flex flex-col",
                          isSelected && "border-primary ring-1 ring-primary/20",
                          statusCfg.borderColor
                        )}
                        onClick={() => handleViewDetails(task)}
                      >
                        <CardContent className="p-4 flex-1 flex flex-col">
                          <div className="flex items-start justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                              <div className={cn("p-2 rounded-lg", statusCfg.bgColor)}>
                                <statusCfg.icon
                                  className={cn(
                                    "h-5 w-5",
                                    statusCfg.color,
                                    task.status === "in_progress" && "animate-spin"
                                  )}
                                />
                              </div>
                              <div>
                                <h3 className="font-semibold line-clamp-1">{task.title}</h3>
                              </div>
                            </div>
                          </div>

                          <p className="text-sm text-muted-foreground line-clamp-2 mb-3 flex-shrink-0">
                            {task.description}
                          </p>

                          <div className="flex flex-wrap gap-1.5 mb-3">
                            <Badge className={cn(statusCfg.bgColor, statusCfg.color, "border-0")}>
                              {statusCfg.label}
                            </Badge>
                            <Badge className={cn(priorityCfg.bgColor, priorityCfg.color, "border-0")}>
                              {priorityCfg.label}优先级
                            </Badge>
                          </div>

                          {task.agentName && (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                              <Bot className="h-3.5 w-3.5" />
                              <span>分配给：{task.agentName}</span>
                            </div>
                          )}

                          {task.status === "in_progress" || task.progress > 0 ? (
                            <div className="mb-3">
                              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                                <span>进度</span>
                                <span>{task.progress}%</span>
                              </div>
                              <Progress value={task.progress} className="h-1.5" />
                            </div>
                          ) : null}

                          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-auto">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>创建：{formatTime(task.createdAt)}</span>
                          </div>

                          <div className="flex items-center gap-1 mt-3 pt-3 border-t">
                            <Button data-testid="tasks-detail"
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs gap-1 flex-1"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleViewDetails(task);
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              详情
                            </Button>
                            {task.status === "pending" || task.status === "paused" ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={executingTaskIds.has(task.id)}
                                className="h-8 text-xs gap-1 flex-1 text-green-600 hover:text-green-700 hover:bg-green-50"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleExecute(task.id);
                                }}
                              >
                                {executingTaskIds.has(task.id) ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Play className="h-3.5 w-3.5" />
                                )}
                                {executingTaskIds.has(task.id) ? "执行中" : "执行"}
                              </Button>
                            ) : task.status === "in_progress" ? (
                              <Button data-testid="tasks-pause"
                                variant="ghost"
                                size="sm"
                                className="h-8 text-xs gap-1 flex-1 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePause(task.id);
                                }}
                              >
                                <Pause className="h-3.5 w-3.5" />
                                暂停
                              </Button>
                            ) : (
                              <div className="flex-1" />
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(task.id);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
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

      <Card className="w-full lg:w-96 flex-shrink-0 overflow-hidden">
        <CardHeader>
          <CardTitle>任务详情</CardTitle>
        </CardHeader>
        <CardContent className="overflow-y-auto max-h-[calc(100vh-12rem)]">
          {selectedTask ? (
            <div className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className={cn("p-2.5 rounded-lg", statusConfig[selectedTask.status].bgColor)}>
                    {(() => {
                      const Icon = statusConfig[selectedTask.status].icon;
                      return (
                        <Icon
                          className={cn(
                            "h-6 w-6",
                            statusConfig[selectedTask.status].color,
                            selectedTask.status === "in_progress" && "animate-spin"
                          )}
                        />
                      );
                    })()}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-base">{selectedTask.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge className={cn(statusConfig[selectedTask.status].bgColor, statusConfig[selectedTask.status].color, "border-0 text-xs")}>
                        {statusConfig[selectedTask.status].label}
                      </Badge>
                      <Badge className={cn(priorityConfig[selectedTask.priority].bgColor, priorityConfig[selectedTask.priority].color, "border-0 text-xs")}>
                        {priorityConfig[selectedTask.priority].label}优先级
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-medium">任务描述</h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {selectedTask.description}
                </p>
              </div>

              {(selectedTask.status === "in_progress" || selectedTask.progress > 0) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-medium">执行进度</h4>
                    <span className="text-sm font-medium">{selectedTask.progress}%</span>
                  </div>
                  <Progress value={selectedTask.progress} className="h-2" />
                  {selectedTask.progressMessage && (
                    <p className="text-xs text-muted-foreground">{selectedTask.progressMessage}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">分配智能体</p>
                  <div className="flex items-center gap-1.5">
                    <Bot className="h-4 w-4 text-primary" />
                    <span className="font-medium">{selectedTask.agentName || "未分配"}</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">创建时间</p>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span>{formatTime(selectedTask.createdAt)}</span>
                  </div>
                </div>
                <div className="space-y-1 col-span-2">
                  <p className="text-xs text-muted-foreground">更新时间</p>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span>{formatTime(selectedTask.updatedAt)}</span>
                  </div>
                </div>
              </div>

              {selectedTask.subTasks && selectedTask.subTasks.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <ListTodo className="h-4 w-4" />
                    子任务 ({selectedTask.subTasks.filter((s) => s.status === "completed").length}/{selectedTask.subTasks.length})
                  </h4>
                  <div className="space-y-2">
                    {selectedTask.subTasks.map((subTask, index) => (
                      <div
                        key={subTask.id}
                        className="flex items-center gap-3 p-2 rounded-lg bg-muted/50"
                      >
                        <div
                          className={cn(
                            "h-5 w-5 rounded-full flex items-center justify-center flex-shrink-0",
                            subTask.status === "completed"
                              ? "bg-green-500 text-white"
                              : subTask.status === "in_progress"
                              ? "bg-amber-500 text-white"
                              : subTask.status === "failed"
                              ? "bg-red-500 text-white"
                              : "bg-muted text-muted-foreground border"
                          )}
                        >
                          {subTask.status === "completed" ? (
                            <CheckCircle className="h-3 w-3" />
                          ) : subTask.status === "in_progress" ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : subTask.status === "failed" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <span className="text-xs">{index + 1}</span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm truncate">{subTask.title}</p>
                          {(subTask.status === "in_progress" || subTask.progress > 0) && subTask.status !== "completed" && (
                            <Progress value={subTask.progress} className="h-1 mt-1" />
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground flex-shrink-0">
                          {subTask.progress}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedTask.deliverables && selectedTask.deliverables.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    交付物
                  </h4>
                  <div className="space-y-2">
                    {selectedTask.deliverables.map((deliverable) => (
                      <div
                        key={deliverable.id}
                        className="flex items-center gap-3 p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
                      >
                        <div className="p-1.5 rounded bg-primary/10">
                          <FileText className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{deliverable.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {deliverable.type} {deliverable.size && `· ${deliverable.size}`}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 任务产出内容（来自后端交付物 API） */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <ScrollText className="h-4 w-4 text-emerald-600" />
                    任务产出内容
                    {deliverables.length > 0 && (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
                        {deliverables.length}
                      </Badge>
                    )}
                  </h4>
                </div>

                {deliverablesLoading ? (
                  <div className="flex items-center justify-center py-6 text-muted-foreground text-sm">
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    正在加载产出...
                  </div>
                ) : deliverables.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed text-sm text-muted-foreground text-center">
                    {selectedTask.status === "completed"
                      ? "任务已完成，但暂未找到产出内容。请点击下方“执行任务”重新生成报告。"
                      : selectedTask.status === "in_progress"
                      ? "任务正在执行中，完成后将自动生成产出内容。"
                      : "执行任务后将在此展示完整产出内容。"}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {deliverables.map((del) => {
                      const isExpanded = expandedDeliverableId === del.id;
                      const displayTitle = del.title || del.name || "任务执行报告";
                      return (
                        <div
                          key={del.id}
                          className="rounded-lg border bg-white overflow-hidden"
                        >
                          <button
                            className="w-full flex items-center gap-2 p-2.5 text-left hover:bg-muted/30 transition-colors"
                            onClick={() => setExpandedDeliverableId(isExpanded ? null : del.id)}
                          >
                            <div className="p-1.5 rounded bg-emerald-50 flex-shrink-0">
                              <FileText className="h-4 w-4 text-emerald-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{displayTitle}</p>
                              <p className="text-xs text-muted-foreground">
                                {del.type || "report"}
                                {del.version ? ` · v${del.version}` : ""}
                                {del.status ? ` · ${del.status}` : ""}
                                {del.createdAt ? ` · ${formatTime(del.createdAt)}` : ""}
                              </p>
                            </div>
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                            )}
                          </button>

                          {isExpanded && (
                            <div className="border-t bg-slate-50/50">
                              <div className="flex items-center justify-end gap-1 px-2 py-1.5 border-b bg-white/60">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (del.content) handleCopy(del.id, del.content);
                                  }}
                                  disabled={!del.content}
                                >
                                  {copiedId === del.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                  {copiedId === del.id ? "已复制" : "复制"}
                                </Button>
                                <Button data-testid="tasks-download"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownload(del);
                                  }}
                                  disabled={!del.content}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  下载
                                </Button>
                              </div>
                              <div className="p-3 max-h-96 overflow-y-auto">
                                {del.content ? (
                                  <pre className="text-xs leading-relaxed whitespace-pre-wrap break-words font-mono text-foreground/90">
                                    {del.content}
                                  </pre>
                                ) : (
                                  <p className="text-xs text-muted-foreground">该产出暂无文本内容</p>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                {executeMessage && executeMessage.taskId === selectedTask.id ? (
                  <div
                    className={cn(
                      "flex-1 flex items-center gap-2 px-3 py-2 rounded-md text-sm",
                      executeMessage.type === "success" && "bg-green-50 text-green-700 border border-green-200",
                      executeMessage.type === "error" && "bg-red-50 text-red-700 border border-red-200",
                      executeMessage.type === "info" && "bg-blue-50 text-blue-700 border border-blue-200"
                    )}
                  >
                    {executeMessage.type === "info" && <Loader2 className="h-4 w-4 animate-spin" />}
                    {executeMessage.type === "success" && <CheckCircle className="h-4 w-4" />}
                    {executeMessage.type === "error" && <AlertTriangle className="h-4 w-4" />}
                    <span className="flex-1">{executeMessage.text}</span>
                  </div>
                ) : null}
                {selectedTask.status === "pending" || selectedTask.status === "paused" ? (
                  <Button data-testid="tasks-execute"
                    className="flex-1 gap-2"
                    disabled={executingTaskIds.has(selectedTask.id)}
                    onClick={() => handleExecute(selectedTask.id)}
                  >
                    {executingTaskIds.has(selectedTask.id) ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {executingTaskIds.has(selectedTask.id) ? "执行中..." : "执行任务"}
                  </Button>
                ) : selectedTask.status === "in_progress" ? (
                  <Button data-testid="tasks-pause-2"
                    variant="secondary"
                    className="flex-1 gap-2"
                    onClick={() => handlePause(selectedTask.id)}
                  >
                    <Pause className="h-4 w-4" />
                    暂停任务
                  </Button>
                ) : (
                  <Button className="flex-1 gap-2" disabled>
                    {statusConfig[selectedTask.status].icon && (() => {
                      const Icon = statusConfig[selectedTask.status].icon;
                      return <Icon className="h-4 w-4" />;
                    })()}
                    {statusConfig[selectedTask.status].label}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  onClick={() => handleDelete(selectedTask.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              {selectedTask.workflowId && (
                <Button data-testid="tasks-view"
                  variant="outline"
                  className="w-full gap-2"
                  onClick={() => {
                    // router.push(`/agent-console/workflows?id=${selectedTask.workflowId}`);
                  }}
                >
                  <ArrowRight className="h-4 w-4" />
                  查看关联工作流
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ClipboardList className="h-12 w-12 mb-3" />
              <p>选择一个任务查看详情</p>
              <p className="text-sm mt-1">点击任务卡片查看完整信息</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
