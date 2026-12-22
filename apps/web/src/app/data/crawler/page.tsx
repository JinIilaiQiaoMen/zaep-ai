"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Database,
  Clock,
  CheckCircle,
  Plus,
  Play,
  Trash2,
  Globe,
  FileText,
  RefreshCw,
  AlertTriangle,
  ExternalLink,
  Download,
  Eye,
  XCircle,
  Loader2,
  Layers,
  Upload,
  Bot,
  Zap,
  Image,
  Video,
  Table,
  Settings,
  Link2,
  Key,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useForbidden } from "@/hooks/useForbidden";
import { NoPermission } from "@/components/PageState";

// ==========================================
// 类型定义
// ==========================================

interface CrawlerTask {
  id: string;
  name: string;
  targetUrl: string;
  taskType: string;
  status: "pending" | "running" | "completed" | "failed";
  config?: any;
  resultCount: number;
  error?: string;
  createdBy: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

interface CrawlerResult {
  id: string;
  taskId: string;
  url: string;
  title?: string;
  content?: string;
  data?: Record<string, any>;
  images?: string[];
  metadata?: Record<string, any>;
  crawledAt: string;
}

interface BatchTask {
  id: string;
  name: string;
  urlCount: number;
  status: "pending" | "running" | "completed" | "failed";
  progress: number;
  createdAt: string;
}

const TASK_TYPES: Record<string, { label: string; color: string }> = {
  product: { label: "商品采集", color: "bg-blue-500" },
  article: { label: "文章采集", color: "bg-green-500" },
  social: { label: "社交媒体", color: "bg-purple-500" },
  api: { label: "API接口", color: "bg-orange-500" },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  pending: { label: "等待中", color: "secondary", icon: Clock },
  running: { label: "执行中", color: "default", icon: Loader2 },
  completed: { label: "已完成", color: "success", icon: CheckCircle },
  failed: { label: "失败", color: "destructive", icon: XCircle },
};

// 格式化时间（UTC转北京时间）
function formatTime(isoString: string | undefined): string {
  if (!isoString) return "-";
  const date = new Date(isoString);
  // 使用北京时区显示
  return date.toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

// 计算任务执行时长
function getDuration(startedAt?: string, completedAt?: string): string {
  if (!startedAt) return "-";
  const start = new Date(startedAt).getTime();
  const end = completedAt ? new Date(completedAt).getTime() : Date.now();
  const diff = Math.floor((end - start) / 1000);
  
  if (diff < 60) return `${diff}秒`;
  if (diff < 3600) return `${Math.floor(diff / 60)}分${diff % 60}秒`;
  return `${Math.floor(diff / 3600)}小时${Math.floor((diff % 3600) / 60)}分`;
}

// ==========================================
// 主页面组件
// ==========================================

export default function DataCenterPage() {
  const { hasForbidden, latest } = useForbidden();
  // 单任务采集状态
  const [tasks, setTasks] = useState<CrawlerTask[]>([]);
  const [selectedTask, setSelectedTask] = useState<CrawlerTask | null>(null);
  const [taskResults, setTaskResults] = useState<CrawlerResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [resultDetailOpen, setResultDetailOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<CrawlerResult | null>(null);

  // 批量采集状态
  const [batchTasks, setBatchTasks] = useState<BatchTask[]>([]);
  const [batchUrls, setBatchUrls] = useState("");
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);

  // 智能采集状态
  const [agentDialogOpen, setAgentDialogOpen] = useState(false);
  const [agentPrompt, setAgentPrompt] = useState("");
  const [agentTaskRunning, setAgentTaskRunning] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  
  // 账号列表
  const [accounts, setAccounts] = useState<Array<{
    id: string;
    platform: string;
    accountName: string;
    status: string;
    cookies?: string;
  }>>([]);

  // 新任务表单
  const [newTask, setNewTask] = useState({
    targetUrl: "",
    taskType: "product",
    name: "",
    accountId: "",
    config: {
      selectors: "",
      pagination: false,
      maxPages: 1,
      delay: 1000,
    },
  });

  // 加载账号列表
  const loadAccounts = async () => {
    try {
      const response = await fetch("/api/accounts?status=active");
      const data = await response.json();
      if (data.success) {
        setAccounts(data.data.accounts || []);
      }
    } catch (error) {
      console.error("加载账号列表失败:", error);
    }
  };

  // 加载任务列表
  const loadTasks = async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      const response = await fetch("/api/crawler", { signal });
      const data = await response.json();

      if (!signal?.aborted) {
        if (data.success) {
          setTasks(data.data.tasks || []);
        } else {
          toast.error("加载任务失败：" + data.error);
        }
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        toast.error("加载任务失败：" + error.message);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  // 创建新任务
  const createTask = async () => {
    if (!newTask.targetUrl) {
      toast.error("请输入目标URL");
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/crawler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: newTask.targetUrl,
          taskType: newTask.taskType,
          name: newTask.name || `${TASK_TYPES[newTask.taskType].label}-${new Date().toLocaleString()}`,
          config: {
            selectors: newTask.config.selectors ? JSON.parse(newTask.config.selectors) : {},
            pagination: { enabled: newTask.config.pagination, maxPages: newTask.config.maxPages },
            delay: newTask.config.delay,
            accountId: newTask.accountId || undefined,
          },
        }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success("采集任务已创建并开始执行" + (data.accountUsed ? `（使用账号：${data.accountUsed.accountName}）` : ""));
        setCreateDialogOpen(false);
        setNewTask({
          targetUrl: "",
          taskType: "product",
          name: "",
          accountId: "",
          config: { selectors: "", pagination: false, maxPages: 1, delay: 1000 },
        });
        setTimeout(() => loadTasks(), 1000);
      } else {
        toast.error("创建任务失败：" + data.error);
      }
    } catch (error: any) {
      toast.error("创建任务失败：" + error.message);
    } finally {
      setLoading(false);
    }
  };

  // 智能体自动采集
  const createAgentTask = async () => {
    if (!agentPrompt) {
      toast.error("请描述采集需求");
      return;
    }

    try {
      setAgentTaskRunning(true);
      
      // 调用AI分析用户需求并生成采集任务
      const response = await fetch("/api/crawler/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          prompt: agentPrompt,
          accountId: selectedAccountId || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        // 显示URL修正信息
        if (data.data.analysis?.urlCorrected) {
          toast.success(
            `智能体已自动修正URL格式，正在采集...`,
            { description: `${data.data.analysis.originalUrl} → ${data.data.analysis.targetUrl}` }
          );
        } else {
          toast.success("智能体已理解需求，正在自动创建采集任务..." + (data.accountUsed ? `（使用账号：${data.accountUsed.accountName}）` : ""));
        }
        setAgentDialogOpen(false);
        setAgentPrompt("");
        setSelectedAccountId("");
        setTimeout(() => loadTasks(), 2000);
      } else {
        toast.error("智能采集失败：" + data.error);
      }
    } catch (error: any) {
      toast.error("智能采集失败：" + error.message);
    } finally {
      setAgentTaskRunning(false);
    }
  };

  // 加载任务结果
  const loadTaskResults = async (taskId: string) => {
    try {
      const response = await fetch("/api/crawler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "getResults", taskId }),
      });

      const data = await response.json();

      if (data.success) {
        setTaskResults(data.data || []);
      } else {
        toast.error("加载结果失败：" + data.error);
      }
    } catch (error: any) {
      toast.error("加载结果失败：" + error.message);
    }
  };

  // 导出任务数据
  const exportTaskData = async (taskId: string) => {
    try {
      const response = await fetch("/api/crawler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "export", taskId }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "导出失败");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crawler_export_${taskId}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success("数据导出成功");
    } catch (error: any) {
      toast.error("导出失败：" + error.message);
    }
  };

  // 选择任务
  const handleSelectTask = (task: CrawlerTask) => {
    setSelectedTask(task);
    loadTaskResults(task.id);
  };

  // 查看结果详情
  const handleViewResult = (result: CrawlerResult) => {
    setSelectedResult(result);
    setResultDetailOpen(true);
  };

  // 创建批量任务
  const createBatchTask = async () => {
    const urls = batchUrls.split("\n").filter(url => url.trim());
    if (urls.length === 0) {
      toast.error("请输入至少一个URL");
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/crawler/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls, taskType: "product" }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success(`批量任务已创建，共 ${urls.length} 个URL`);
        setBatchDialogOpen(false);
        setBatchUrls("");
        // 刷新批量任务列表
      } else {
        toast.error("创建批量任务失败：" + data.error);
      }
    } catch (error: any) {
      toast.error("创建批量任务失败：" + error.message);
    } finally {
      setLoading(false);
    }
  };

  // 初始化加载
  useEffect(() => {
    const abortController = new AbortController();
    const signal = abortController.signal;
    loadTasks(signal);
    loadAccounts();
    const interval = setInterval(() => {
      if (!signal.aborted) loadTasks(signal);
    }, 3000);
    return () => {
      abortController.abort();
      clearInterval(interval);
    };
  }, []);
  
  // 当选中的任务完成时，自动加载结果
  useEffect(() => {
    if (selectedTask && selectedTask.status === "completed") {
      loadTaskResults(selectedTask.id);
    }
  }, [selectedTask?.status]);

  // 403：无权限时给出明确提示，而不是留一个空白页
  if (hasForbidden) {
    return (
      <MainLayout title="数据采集中心">
        <NoPermission
          resource={latest?.url}
          message={latest?.message}
          required={latest?.required}
        />
      </MainLayout>
    );
  }

  return (
    <MainLayout title="数据采集中心">
      <div className="p-6 space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">数据采集中心</h1>
            <p className="text-muted-foreground mt-1">
              智能数据采集、批量处理与内容提取
            </p>
          </div>
        </div>

        {/* 统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">总任务数</CardTitle>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{tasks.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">执行中</CardTitle>
              <Play className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {tasks.filter((t) => t.status === "running").length}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">已完成</CardTitle>
              <CheckCircle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {tasks.filter((t) => t.status === "completed").length}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">总数据量</CardTitle>
              <FileText className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {tasks.reduce((sum, t) => sum + t.resultCount, 0).toLocaleString()}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">提取内容</CardTitle>
              <Image className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {taskResults.reduce((sum, r) => sum + (r.images?.length || 0), 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tab导航 */}
        <Tabs defaultValue="crawler" className="space-y-4">
          <TabsList>
            <TabsTrigger value="crawler" className="gap-2">
              <Database className="h-4 w-4" />
              单任务采集
            </TabsTrigger>
            <TabsTrigger value="batch" className="gap-2">
              <Layers className="h-4 w-4" />
              批量采集
            </TabsTrigger>
            <TabsTrigger value="agent" className="gap-2">
              <Bot className="h-4 w-4" />
              智能采集
            </TabsTrigger>
            <TabsTrigger value="extract" className="gap-2">
              <FileText className="h-4 w-4" />
              内容提取
            </TabsTrigger>
          </TabsList>

          {/* 单任务采集 */}
          <TabsContent value="crawler">
            <div className="flex gap-2 mb-4">
              <Button data-testid="crawler-refresh" variant="outline" onClick={() => loadTasks()}>
                <RefreshCw className="h-4 w-4 mr-2" />
                刷新
              </Button>
              <Button data-testid="crawler-create" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                新建任务
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* 任务列表 */}
              <Card className="lg:col-span-1">
                <CardHeader>
                  <CardTitle>采集任务</CardTitle>
                  <CardDescription>点击任务查看采集结果</CardDescription>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[600px]">
                    {loading && tasks.length === 0 ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                      </div>
                    ) : tasks.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <Database className="h-12 w-12 mb-3" />
                        <p>暂无采集任务</p>
                        <p className="text-sm">点击上方按钮创建新任务</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {tasks.map((task) => {
                          const statusConfig = STATUS_CONFIG[task.status];
                          const StatusIcon = statusConfig.icon;

                          return (
                            <div
                              key={task.id}
                              className={cn(
                                "p-4 rounded-lg border cursor-pointer transition-all hover:shadow-md",
                                selectedTask?.id === task.id && "border-primary bg-primary/5"
                              )}
                              onClick={() => handleSelectTask(task)}
                            >
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex-1">
                                  <h4 className="font-medium text-sm">{task.name}</h4>
                                  <p className="text-xs text-muted-foreground truncate">
                                    {task.targetUrl}
                                  </p>
                                </div>
                                <Badge variant={statusConfig.color as any} className="ml-2">
                                  <StatusIcon
                                    className={cn(
                                      "h-3 w-3 mr-1",
                                      task.status === "running" && "animate-spin"
                                    )}
                                  />
                                  {statusConfig.label}
                                </Badge>
                              </div>

                              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Database className="h-3 w-3" />
                                  {task.resultCount} 条
                                </span>
                                <span className="flex items-center gap-1" title="创建时间">
                                  <Clock className="h-3 w-3" />
                                  {formatTime(task.createdAt)}
                                </span>
                              </div>
                              
                              {/* 显示执行时长 */}
                              {task.status === "running" && task.startedAt && (
                                <div className="mt-1 text-xs text-blue-600">
                                  执行中... 已用时 {getDuration(task.startedAt)}
                                </div>
                              )}
                              {task.status === "completed" && task.startedAt && (
                                <div className="mt-1 text-xs text-green-600">
                                  ✓ 执行耗时 {getDuration(task.startedAt, task.completedAt)}
                                </div>
                              )}

                              {task.error && (
                                <div className="mt-2 p-2 rounded bg-destructive/10 text-xs text-destructive">
                                  <AlertTriangle className="h-3 w-3 inline mr-1" />
                                  {task.error}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* 任务详情和结果 */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>{selectedTask ? "采集结果" : "任务详情"}</CardTitle>
                  <CardDescription>
                    {selectedTask
                      ? `共采集 ${selectedTask.resultCount} 条数据`
                      : "选择任务查看采集结果"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {selectedTask ? (
                    <div className="space-y-4">
                      <div className="flex gap-2">
                        <Button data-testid="crawler-refresh-2" variant="outline" size="sm" onClick={() => loadTaskResults(selectedTask.id)}>
                          <RefreshCw className="h-4 w-4 mr-2" />
                          刷新结果
                        </Button>
                        <Button data-testid="crawler-export"
                          variant="outline"
                          size="sm"
                          onClick={() => exportTaskData(selectedTask.id)}
                          disabled={selectedTask.resultCount === 0}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          导出CSV
                        </Button>
                        <Button data-testid="crawler-view"
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(selectedTask.targetUrl, "_blank")}
                        >
                          <ExternalLink className="h-4 w-4 mr-2" />
                          查看源站
                        </Button>
                      </div>

                      <Separator />

                      {taskResults.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                          <Database className="h-12 w-12 mb-3" />
                          <p>暂无采集结果</p>
                          {selectedTask.status === "running" && (
                            <p className="text-sm">采集进行中，请稍候刷新...</p>
                          )}
                        </div>
                      ) : (
                        <ScrollArea className="h-[500px]">
                          <div className="space-y-3">
                            {taskResults.map((result) => (
                              <div key={result.id} className="p-4 rounded-lg border hover:shadow-md transition-shadow">
                                <div className="flex items-start justify-between mb-2">
                                  <div className="flex-1">
                                    {result.title && (
                                      <h4 className="font-medium text-sm mb-1">{result.title}</h4>
                                    )}
                                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                                      <Globe className="h-3 w-3" />
                                      <a
                                        href={result.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="hover:underline truncate"
                                      >
                                        {result.url}
                                      </a>
                                    </p>
                                  </div>
                                  <Button data-testid="crawler-view-2" variant="ghost" size="sm" onClick={() => handleViewResult(result)}>
                                    <Eye className="h-4 w-4 mr-1" />
                                    查看
                                  </Button>
                                </div>

                                {result.content && (
                                  <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
                                    {result.content}
                                  </p>
                                )}

                                {result.images && result.images.length > 0 && (
                                  <div className="flex gap-2 overflow-x-auto">
                                    {result.images.slice(0, 5).map((img, i) => (
                                      <img key={i} src={img} alt="" className="h-16 w-16 object-cover rounded" />
                                    ))}
                                    {result.images.length > 5 && (
                                      <div className="h-16 w-16 bg-muted rounded flex items-center justify-center text-xs text-muted-foreground">
                                        +{result.images.length - 5}
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="mt-2 text-xs text-muted-foreground">
                                  采集时间: {formatTime(result.crawledAt)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                      <FileText className="h-12 w-12 mb-3" />
                      <p>选择左侧任务查看采集结果</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 批量采集 */}
          <TabsContent value="batch">
            <div className="grid gap-4 md:grid-cols-3 mb-4">
              <Card>
                <CardHeader><CardTitle className="text-base">URL批量导入</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">批量导入URL列表，自动采集</p>
                  <Button variant="outline" className="w-full gap-2" onClick={() => setBatchDialogOpen(true)}>
                    <Upload className="h-4 w-4" />上传文件
                  </Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">模板采集</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">使用预设模板快速配置</p>
                  <Button variant="outline" className="w-full gap-2">
                    <Play className="h-4 w-4" />选择模板
                  </Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">任务队列</CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground mb-4">查看批量任务执行状态</p>
                  <Badge variant="secondary" className="w-full justify-center py-2">
                    队列: {batchTasks.filter(t => t.status === 'pending').length} 个任务
                  </Badge>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader><CardTitle>批量任务列表</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {batchTasks.map((task) => (
                    <div key={task.id} className="flex items-center justify-between p-4 rounded-lg border">
                      <div>
                        <h3 className="font-medium">{task.name}</h3>
                        <p className="text-sm text-muted-foreground">{task.urlCount} 个URL</p>
                        {task.status === 'running' && (
                          <Progress value={task.progress} className="h-2 mt-2" />
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={
                          task.status === 'completed' ? 'default' :
                          task.status === 'running' ? 'default' : 'secondary'
                        }>
                          {task.status === 'completed' ? '已完成' :
                           task.status === 'running' ? '执行中' : '等待中'}
                        </Badge>
                        <Button variant="ghost" size="icon" disabled={task.status !== 'completed'}>
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 智能采集 */}
          <TabsContent value="agent">
            <div className="grid gap-4 md:grid-cols-2 mb-4">
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    智能体自动采集
                  </CardTitle>
                  <CardDescription>
                    描述您的采集需求，智能体将自动分析并执行采集任务
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-4">
                      <Button
                        variant="outline"
                        className="h-auto py-4 flex-col gap-2"
                        onClick={() => setAgentPrompt("采集京东商城手机类目的所有商品信息，包括名称、价格、图片")}
                      >
                        <Database className="h-6 w-6" />
                        <span className="text-xs">电商商品采集</span>
                      </Button>
                      <Button
                        variant="outline"
                        className="h-auto py-4 flex-col gap-2"
                        onClick={() => setAgentPrompt("采集今日头条科技频道的最新100篇新闻文章")}
                      >
                        <FileText className="h-6 w-6" />
                        <span className="text-xs">新闻资讯采集</span>
                      </Button>
                      <Button
                        variant="outline"
                        className="h-auto py-4 flex-col gap-2"
                        onClick={() => setAgentPrompt("采集小红书上关于'护肤品推荐'的笔记内容")}
                      >
                        <Globe className="h-6 w-6" />
                        <span className="text-xs">社交媒体采集</span>
                      </Button>
                    </div>

                    <div className="space-y-2">
                      <Label>采集需求描述</Label>
                      <Textarea
                        placeholder="例如：采集淘宝网手机类目的商品信息，包括商品名称、价格、销量、店铺名称等字段..."
                        value={agentPrompt}
                        onChange={(e) => setAgentPrompt(e.target.value)}
                        rows={4}
                      />
                    </div>

                    {/* 账号选择 */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>选择账号（可选）</Label>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => window.open("/support/accounts", "_blank")}
                        >
                          <Link2 className="h-4 w-4 mr-1" />
                          管理账号
                        </Button>
                      </div>
                      <Select
                        value={selectedAccountId || "__none__"}
                        onValueChange={(v) => setSelectedAccountId(v === "__none__" ? "" : v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择已配置的账号（用于登录态采集）" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">不使用账号</SelectItem>
                          {accounts.filter(a => (a as any).hasCookies).map((account) => (
                            <SelectItem key={account.id} value={account.id}>
                              {account.accountName} ({account.platform})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {accounts.filter(a => (a as any).hasCookies).length === 0 && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Key className="h-3 w-3" />
                          暂无可用账号，
                          <a href="/support/accounts" target="_blank" className="text-primary hover:underline">
                            前往配置
                          </a>
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <Button onClick={createAgentTask} disabled={agentTaskRunning}>
                        {agentTaskRunning ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            智能体分析中...
                          </>
                        ) : (
                          <>
                            <Zap className="h-4 w-4 mr-2" />
                            开始智能采集
                          </>
                        )}
                      </Button>
                      <Button variant="outline" onClick={() => { setAgentPrompt(""); setSelectedAccountId(""); }}>
                        清空
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>智能分析能力</CardTitle></CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span>自动识别网页类型和结构</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span>智能提取关键字段</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span>自动处理分页和滚动加载</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                      <span>支持登录态和Cookie管理</span>
                    </li>
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>使用说明</CardTitle></CardHeader>
                <CardContent>
                  <ol className="space-y-2 text-sm list-decimal list-inside">
                    <li>在输入框中描述您的采集需求</li>
                    <li>智能体将分析需求并制定采集策略</li>
                    <li>自动创建采集任务并开始执行</li>
                    <li>在"单任务采集"中查看进度和结果</li>
                  </ol>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 内容提取 */}
          <TabsContent value="extract">
            <div className="grid gap-4 md:grid-cols-4 mb-4">
              <Card><CardContent className="p-4"><div className="flex items-center gap-3"><FileText className="h-8 w-8 text-blue-500" /><div><p className="text-2xl font-bold">12,500</p><p className="text-sm text-muted-foreground">文章</p></div></div></CardContent></Card>
              <Card><CardContent className="p-4"><div className="flex items-center gap-3"><Image className="h-8 w-8 text-green-500" /><div><p className="text-2xl font-bold">3,200</p><p className="text-sm text-muted-foreground">图片</p></div></div></CardContent></Card>
              <Card><CardContent className="p-4"><div className="flex items-center gap-3"><Video className="h-8 w-8 text-amber-500" /><div><p className="text-2xl font-bold">580</p><p className="text-sm text-muted-foreground">视频</p></div></div></CardContent></Card>
              <Card><CardContent className="p-4"><div className="flex items-center gap-3"><Table className="h-8 w-8 text-purple-500" /><div><p className="text-2xl font-bold">1,200</p><p className="text-sm text-muted-foreground">表格</p></div></div></CardContent></Card>
            </div>

            <Card>
              <CardHeader><CardTitle>提取类型</CardTitle></CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {[
                    { name: "智能正文提取", desc: "自动识别并提取网页正文内容" },
                    { name: "图片批量下载", desc: "一键下载页面所有图片资源" },
                    { name: "视频解析", desc: "解析视频链接并下载" },
                    { name: "表格数据提取", desc: "智能识别表格并导出Excel" },
                    { name: "PDF转换", desc: "将PDF转换为可编辑文本" },
                    { name: "结构化数据", desc: "提取JSON/XML等结构化数据" },
                  ].map((type) => (
                    <div
                      key={type.name}
                      className="p-4 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                    >
                      <h3 className="font-medium">{type.name}</h3>
                      <p className="text-sm text-muted-foreground">{type.desc}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* 创建任务对话框 */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>创建采集任务</DialogTitle>
            <DialogDescription>配置采集目标URL和参数，系统将自动执行数据采集</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>目标URL *</Label>
              <Input
                placeholder="https://example.com/products"
                value={newTask.targetUrl}
                onChange={(e) => setNewTask({ ...newTask, targetUrl: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>任务类型</Label>
                <Select
                  value={newTask.taskType}
                  onValueChange={(v) => setNewTask({ ...newTask, taskType: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_TYPES).map(([key, value]) => (
                      <SelectItem key={key} value={key}>{value.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>任务名称</Label>
                <Input
                  placeholder="留空自动生成"
                  value={newTask.name}
                  onChange={(e) => setNewTask({ ...newTask, name: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>选择器配置 (JSON格式)</Label>
              <Textarea
                placeholder='{"title": "h1.product-title", "price": ".price"}'
                value={newTask.config.selectors}
                onChange={(e) =>
                  setNewTask({
                    ...newTask,
                    config: { ...newTask.config, selectors: e.target.value },
                  })
                }
                rows={3}
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="pagination"
                  checked={newTask.config.pagination}
                  onChange={(e) =>
                    setNewTask({
                      ...newTask,
                      config: { ...newTask.config, pagination: e.target.checked },
                    })
                  }
                />
                <Label htmlFor="pagination">启用分页</Label>
              </div>

              <div className="space-y-2">
                <Label>最大页数</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={newTask.config.maxPages}
                  onChange={(e) =>
                    setNewTask({
                      ...newTask,
                      config: { ...newTask.config, maxPages: parseInt(e.target.value) || 1 },
                    })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>延迟(ms)</Label>
                <Input
                  type="number"
                  min={0}
                  max={10000}
                  value={newTask.config.delay}
                  onChange={(e) =>
                    setNewTask({
                      ...newTask,
                      config: { ...newTask.config, delay: parseInt(e.target.value) || 1000 },
                    })
                  }
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>取消</Button>
            <Button onClick={createTask} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  创建中...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  创建并执行
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 批量导入对话框 */}
      <Dialog open={batchDialogOpen} onOpenChange={setBatchDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>批量导入URL</DialogTitle>
            <DialogDescription>每行一个URL，系统将自动创建批量采集任务</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>URL列表</Label>
              <Textarea
                placeholder="https://example1.com&#10;https://example2.com&#10;https://example3.com"
                value={batchUrls}
                onChange={(e) => setBatchUrls(e.target.value)}
                rows={10}
              />
              <p className="text-xs text-muted-foreground">
                共 {batchUrls.split("\n").filter(url => url.trim()).length} 个URL
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchDialogOpen(false)}>取消</Button>
            <Button onClick={createBatchTask} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  创建中...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  创建批量任务
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 结果详情对话框 */}
      <Dialog open={resultDetailOpen} onOpenChange={setResultDetailOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>采集结果详情</DialogTitle>
            <DialogDescription>{selectedResult?.url}</DialogDescription>
          </DialogHeader>

          {selectedResult && (
            <ScrollArea className="h-[60vh]">
              <div className="space-y-4">
                <div>
                  <h4 className="font-medium mb-2">基本信息</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">URL:</span>
                      <a
                        href={selectedResult.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline flex items-center gap-1"
                      >
                        {selectedResult.url}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    {selectedResult.title && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">标题:</span>
                        <span>{selectedResult.title}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">采集时间:</span>
                      <span>{new Date(selectedResult.crawledAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <Separator />

                {selectedResult.content && (
                  <div>
                    <h4 className="font-medium mb-2">内容</h4>
                    <div className="p-3 rounded bg-muted text-sm whitespace-pre-wrap">
                      {selectedResult.content}
                    </div>
                  </div>
                )}

                {selectedResult.images && selectedResult.images.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">图片 ({selectedResult.images.length})</h4>
                    <div className="grid grid-cols-4 gap-2">
                      {selectedResult.images.map((img, i) => (
                        <img key={i} src={img} alt="" className="w-full aspect-square object-cover rounded" />
                      ))}
                    </div>
                  </div>
                )}

                {selectedResult.data && Object.keys(selectedResult.data).length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">结构化数据</h4>
                    <pre className="p-3 rounded bg-muted text-xs overflow-x-auto">
                      {JSON.stringify(selectedResult.data, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
