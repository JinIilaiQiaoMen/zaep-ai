"use client";

import { usePageTitle } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GitBranch,
  Plus,
  Play,
  Pause,
  Save,
  Download,
  Upload,
  MoreHorizontal,
  Edit,
  Trash2,
  Copy,
  Settings,
  Zap,
  Bot,
  Webhook,
  Clock,
  Mail,
  MessageSquare,
  Database,
  Code,
  Filter,
  Merge,
  ArrowRight,
  X,
  ChevronRight,
  Sparkles,
  Globe,
  FileText,
  Calculator,
  AlertTriangle,
  CheckCircle,
  Loader2,
  Layers,
  MousePointer,
  Move,
  ZoomIn,
  ZoomOut,
  Undo,
  Redo,
} from "lucide-react";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// 节点类型定义
type NodeType = 
  | "trigger" 
  | "webhook" 
  | "schedule" 
  | "llm" 
  | "http" 
  | "email" 
  | "message" 
  | "database" 
  | "code" 
  | "condition" 
  | "transform" 
  | "agent";

// 节点配置
const NODE_TYPES: Record<NodeType, { 
  name: string; 
  icon: React.ElementType; 
  color: string; 
  bgColor: string;
  category: "trigger" | "action" | "logic" | "integration";
  description: string;
}> = {
  trigger: { 
    name: "手动触发", 
    icon: Zap, 
    color: "text-yellow-600", 
    bgColor: "bg-yellow-100",
    category: "trigger",
    description: "手动启动工作流"
  },
  webhook: { 
    name: "Webhook", 
    icon: Webhook, 
    color: "text-blue-600", 
    bgColor: "bg-blue-100",
    category: "trigger",
    description: "通过HTTP请求触发"
  },
  schedule: { 
    name: "定时触发", 
    icon: Clock, 
    color: "text-purple-600", 
    bgColor: "bg-purple-100",
    category: "trigger",
    description: "按计划定时执行"
  },
  llm: { 
    name: "大模型", 
    icon: Sparkles, 
    color: "text-pink-600", 
    bgColor: "bg-pink-100",
    category: "action",
    description: "调用AI大模型处理"
  },
  http: { 
    name: "HTTP请求", 
    icon: Globe, 
    color: "text-green-600", 
    bgColor: "bg-green-100",
    category: "action",
    description: "发送HTTP请求"
  },
  email: { 
    name: "发送邮件", 
    icon: Mail, 
    color: "text-red-600", 
    bgColor: "bg-red-100",
    category: "integration",
    description: "发送电子邮件"
  },
  message: { 
    name: "发送消息", 
    icon: MessageSquare, 
    color: "text-cyan-600", 
    bgColor: "bg-cyan-100",
    category: "integration",
    description: "发送平台消息"
  },
  database: { 
    name: "数据库", 
    icon: Database, 
    color: "text-indigo-600", 
    bgColor: "bg-indigo-100",
    category: "integration",
    description: "数据库操作"
  },
  code: { 
    name: "代码执行", 
    icon: Code, 
    color: "text-orange-600", 
    bgColor: "bg-orange-100",
    category: "action",
    description: "执行自定义代码"
  },
  condition: { 
    name: "条件判断", 
    icon: Filter, 
    color: "text-amber-600", 
    bgColor: "bg-amber-100",
    category: "logic",
    description: "根据条件分支"
  },
  transform: { 
    name: "数据转换", 
    icon: Merge, 
    color: "text-teal-600", 
    bgColor: "bg-teal-100",
    category: "logic",
    description: "转换数据格式"
  },
  agent: { 
    name: "智能体调用", 
    icon: Bot, 
    color: "text-violet-600", 
    bgColor: "bg-violet-100",
    category: "action",
    description: "调用智能体执行任务"
  },
};

// 工作流节点
interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, string | number | boolean>;
  inputs: string[];
  outputs: string[];
}

// 工作流连线
interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

// 工作流定义
interface Workflow {
  id: string;
  name: string;
  description: string;
  status: "draft" | "active" | "paused" | "error";
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
  lastRun?: string;
  runCount: number;
  isTemplate?: boolean;
}

// 初始工作流数据
const initialWorkflows: Workflow[] = [
  {
    id: "wf_1",
    name: "客户咨询自动回复",
    description: "当收到客户咨询时，自动使用AI生成回复并发送",
    status: "active",
    nodes: [
      { id: "n1", type: "webhook", name: "接收消息", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["message"] },
      { id: "n2", type: "llm", name: "生成回复", position: { x: 350, y: 150 }, config: { model: "doubao", temperature: 0.7 }, inputs: ["message"], outputs: ["reply"] },
      { id: "n3", type: "message", name: "发送回复", position: { x: 600, y: 150 }, config: { platform: "taobao" }, inputs: ["reply"], outputs: [] },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "消息内容" },
      { id: "e2", source: "n2", target: "n3", label: "AI回复" },
    ],
    createdAt: "2024-01-15 10:00",
    updatedAt: "2024-03-05 14:30",
    lastRun: "2024-03-05 14:30",
    runCount: 1523,
  },
  {
    id: "wf_2",
    name: "订单状态通知",
    description: "订单状态变更时，自动发送通知给客户",
    status: "active",
    nodes: [
      { id: "n1", type: "webhook", name: "订单事件", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["order"] },
      { id: "n2", type: "condition", name: "状态判断", position: { x: 350, y: 150 }, config: { field: "status" }, inputs: ["order"], outputs: ["true", "false"] },
      { id: "n3", type: "email", name: "发送邮件", position: { x: 600, y: 100 }, config: {}, inputs: ["true"], outputs: [] },
      { id: "n4", type: "message", name: "发送短信", position: { x: 600, y: 200 }, config: {}, inputs: ["false"], outputs: [] },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3", label: "已发货" },
      { id: "e3", source: "n2", target: "n4", label: "其他" },
    ],
    createdAt: "2024-02-01 09:00",
    updatedAt: "2024-03-04 16:00",
    lastRun: "2024-03-05 10:00",
    runCount: 892,
  },
  {
    id: "wf_3",
    name: "数据同步工作流",
    description: "定时同步多平台数据到本地数据库",
    status: "paused",
    nodes: [
      { id: "n1", type: "schedule", name: "每日同步", position: { x: 100, y: 150 }, config: { cron: "0 2 * * *" }, inputs: [], outputs: ["trigger"] },
      { id: "n2", type: "http", name: "获取API数据", position: { x: 350, y: 150 }, config: { url: "https://api.example.com/data" }, inputs: ["trigger"], outputs: ["data"] },
      { id: "n3", type: "transform", name: "数据转换", position: { x: 600, y: 150 }, config: {}, inputs: ["data"], outputs: ["transformed"] },
      { id: "n4", type: "database", name: "写入数据库", position: { x: 850, y: 150 }, config: { table: "sync_data" }, inputs: ["transformed"], outputs: [] },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
    ],
    createdAt: "2024-02-15 14:00",
    updatedAt: "2024-03-03 11:00",
    lastRun: "2024-03-05 02:00",
    runCount: 45,
  },
  {
    id: "wf_template_1",
    name: "智能客服工作流（模板）",
    description: "完整的智能客服处理流程，支持多平台接入",
    status: "draft",
    nodes: [
      { id: "n1", type: "trigger", name: "开始", position: { x: 100, y: 200 }, config: {}, inputs: [], outputs: ["start"] },
      { id: "n2", type: "agent", name: "客服智能体", position: { x: 350, y: 200 }, config: { agentId: "customer_service" }, inputs: ["start"], outputs: ["response"] },
      { id: "n3", type: "condition", name: "是否转人工", position: { x: 600, y: 200 }, config: {}, inputs: ["response"], outputs: ["yes", "no"] },
      { id: "n4", type: "message", name: "转人工客服", position: { x: 850, y: 150 }, config: {}, inputs: ["yes"], outputs: [] },
      { id: "n5", type: "message", name: "发送回复", position: { x: 850, y: 250 }, config: {}, inputs: ["no"], outputs: [] },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4", label: "需要人工" },
      { id: "e4", source: "n3", target: "n5", label: "AI回复" },
    ],
    createdAt: "2024-03-01 10:00",
    updatedAt: "2024-03-01 10:00",
    runCount: 0,
    isTemplate: true,
  },
];

// 状态配置
const statusConfig: Record<Workflow["status"], { label: string; color: string; bgColor: string }> = {
  draft: { label: "草稿", color: "text-gray-600", bgColor: "bg-gray-100" },
  active: { label: "运行中", color: "text-green-600", bgColor: "bg-green-100" },
  paused: { label: "已暂停", color: "text-amber-600", bgColor: "bg-amber-100" },
  error: { label: "异常", color: "text-red-600", bgColor: "bg-red-100" },
};

export default function WorkflowsPage() {
  usePageTitle("工作流创作");
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "canvas">("list");
  
  // 画布状态
  const [canvasNodes, setCanvasNodes] = useState<WorkflowNode[]>([]);
  const [canvasEdges, setCanvasEdges] = useState<WorkflowEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<WorkflowNode | null>(null);
  const [draggedNodeType, setDraggedNodeType] = useState<NodeType | null>(null);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);

  // 撤销/重做历史
  const [history, setHistory] = useState<{ nodes: WorkflowNode[]; edges: WorkflowEdge[] }[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // 保存到历史记录
  const saveToHistory = useCallback((nodes: WorkflowNode[], edges: WorkflowEdge[]) => {
    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push({ nodes: [...nodes], edges: [...edges] });
      if (newHistory.length > 50) newHistory.shift();
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, 49));
  }, [historyIndex]);

  // 撤销
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      const state = history[newIndex];
      setCanvasNodes(state.nodes);
      setCanvasEdges(state.edges);
      setHistoryIndex(newIndex);
    }
  }, [history, historyIndex]);

  // 重做
  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      const state = history[newIndex];
      setCanvasNodes(state.nodes);
      setCanvasEdges(state.edges);
      setHistoryIndex(newIndex);
    }
  }, [history, historyIndex]);

  // 监听 Ctrl+Z 和 Ctrl+Y
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (viewMode !== "canvas") return;
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode, handleUndo, handleRedo]);
  
  // 对话框状态
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isConfigDialogOpen, setIsConfigDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [configNode, setConfigNode] = useState<WorkflowNode | null>(null);
  const [nodeConfigForm, setNodeConfigForm] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // 导入相关状态
  const [importMode, setImportMode] = useState<"file" | "url" | "platform">("file");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importJson, setImportJson] = useState("");
  const [importUrl, setImportUrl] = useState("");
  const [importApiKey, setImportApiKey] = useState("");
  const [importPlatform, setImportPlatform] = useState<"coze" | "dify">("coze");
  const [importWorkflowId, setImportWorkflowId] = useState("");
  const [importBaseUrl, setImportBaseUrl] = useState("");
  const [importPreview, setImportPreview] = useState<any>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importStep, setImportStep] = useState<"select" | "preview" | "done">("select");
  
  // 新工作流表单
  const [newWorkflow, setNewWorkflow] = useState({
    name: "",
    description: "",
  });

  // 从后端加载工作流
  useEffect(() => {
    const loadWorkflows = async () => {
      setIsLoading(true);
      try {
        const response = await fetch("/api/workflows");
        const data = await response.json();
        if (data.success && data.data) {
          const loadedWorkflows: Workflow[] = data.data.map((w: any) => ({
            id: w.id,
            name: w.name,
            description: w.description || "",
            status: w.status as Workflow["status"],
            nodes: typeof w.nodes === "string" ? JSON.parse(w.nodes) : (w.nodes || []),
            edges: typeof w.edges === "string" ? JSON.parse(w.edges) : (w.edges || []),
            createdAt: w.createdAt,
            updatedAt: w.updatedAt,
            lastRun: w.lastRunAt,
            runCount: w.runCount || 0,
            isTemplate: w.isTemplate || false,
          }));
          setWorkflows(loadedWorkflows);
        } else {
          setWorkflows([]);
        }
      } catch (error) {
        console.error("加载工作流失败:", error);
        setWorkflows([]);
      } finally {
        setIsLoading(false);
      }
    };
    loadWorkflows();
  }, []);

  // 画布引用
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  // 统计数据
  const stats = {
    total: workflows.length,
    active: workflows.filter(w => w.status === "active").length,
    paused: workflows.filter(w => w.status === "paused").length,
    totalRuns: workflows.reduce((sum, w) => sum + w.runCount, 0),
  };

  // 打开工作流编辑器
  const openWorkflowEditor = useCallback((workflow: Workflow) => {
    setSelectedWorkflow(workflow);
    setCanvasNodes(workflow.nodes);
    setCanvasEdges(workflow.edges);
    setViewMode("canvas");
  }, []);

  // 创建新工作流
  const handleCreateWorkflow = useCallback(async () => {
    if (!newWorkflow.name.trim()) {
      alert("请输入工作流名称");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWorkflow.name,
          description: newWorkflow.description,
          status: "draft",
          nodes: JSON.stringify([
            { id: "n1", type: "trigger", name: "开始", position: { x: 100, y: 200 }, config: {}, inputs: [], outputs: ["output"] }
          ]),
          edges: JSON.stringify([]),
        }),
      });
      const data = await response.json();
      
      if (data.success) {
        const workflow: Workflow = {
          id: data.data.id,
          name: newWorkflow.name,
          description: newWorkflow.description,
          status: "draft",
          nodes: [
            { id: "n1", type: "trigger", name: "开始", position: { x: 100, y: 200 }, config: {}, inputs: [], outputs: ["output"] }
          ],
          edges: [],
          createdAt: new Date().toLocaleString(),
          updatedAt: new Date().toLocaleString(),
          runCount: 0,
        };
        setWorkflows([...workflows, workflow]);
        setIsCreateDialogOpen(false);
        setNewWorkflow({ name: "", description: "" });
        openWorkflowEditor(workflow);
      } else {
        alert(data.error || "创建失败");
      }
    } catch (error: any) {
      alert("创建失败: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  }, [newWorkflow, openWorkflowEditor]);

  // 复制工作流
  const handleDuplicateWorkflow = useCallback((workflow: Workflow) => {
    const newWf: Workflow = {
      ...workflow,
      id: `wf_${Date.now()}`,
      name: `${workflow.name} (副本)`,
      status: "draft",
      createdAt: new Date().toLocaleString(),
      updatedAt: new Date().toLocaleString(),
      runCount: 0,
      isTemplate: false,
    };
    setWorkflows([...workflows, newWf]);
  }, []);

  // 导入工作流相关函数
  const hasImportData = () => {
    if (importMode === "file") {
      return importFile || importJson.trim();
    }
    if (importMode === "url") {
      return importUrl.trim();
    }
    if (importMode === "platform") {
      return importWorkflowId.trim() && importApiKey.trim();
    }
    return false;
  };

  const handleImportPreview = useCallback(async () => {
    setIsImporting(true);
    try {
      let response;
      
      if (importMode === "file") {
        if (importFile) {
          const formData = new FormData();
          formData.append("file", importFile);
          response = await fetch("/api/workflows/import?action=preview", {
            method: "POST",
            body: formData,
          });
        } else {
          response = await fetch("/api/workflows/import?action=preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: importJson,
          });
        }
      } else if (importMode === "url") {
        const urlParams = new URLSearchParams({
          url: importUrl,
          action: "preview",
        });
        if (importApiKey) {
          urlParams.set("apiKey", importApiKey);
        }
        response = await fetch(`/api/workflows/import?${urlParams}`);
      } else if (importMode === "platform") {
        const urlParams = new URLSearchParams({
          platform: importPlatform,
          workflowId: importWorkflowId,
          action: "preview",
        });
        if (importApiKey) {
          urlParams.set("apiKey", importApiKey);
        }
        if (importBaseUrl) {
          urlParams.set("baseUrl", importBaseUrl);
        }
        response = await fetch(`/api/workflows/import?${urlParams}`);
      }

      if (!response) {
        throw new Error("无法发起请求");
      }

      const data = await response.json();
      
      if (data.success) {
        setImportPreview(data.data);
        setImportStep("preview");
      } else {
        alert(data.error || "预览失败");
      }
    } catch (error: any) {
      alert("预览失败: " + error.message);
    } finally {
      setIsImporting(false);
    }
  }, [importMode, importFile, importJson, importUrl, importApiKey, importPlatform, importWorkflowId, importBaseUrl]);

  const handleConfirmImport = useCallback(async () => {
    if (!importPreview) return;
    
    setIsImporting(true);
    try {
      let response;
      
      if (importMode === "file") {
        if (importFile) {
          const formData = new FormData();
          formData.append("file", importFile);
          response = await fetch("/api/workflows/import?action=import", {
            method: "POST",
            body: formData,
          });
        } else {
          response = await fetch("/api/workflows/import?action=import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: importJson,
          });
        }
      } else if (importMode === "url") {
        const urlParams = new URLSearchParams({
          url: importUrl,
          action: "import",
        });
        if (importApiKey) {
          urlParams.set("apiKey", importApiKey);
        }
        response = await fetch(`/api/workflows/import?${urlParams}`);
      } else if (importMode === "platform") {
        const urlParams = new URLSearchParams({
          platform: importPlatform,
          workflowId: importWorkflowId,
          action: "import",
        });
        if (importApiKey) {
          urlParams.set("apiKey", importApiKey);
        }
        if (importBaseUrl) {
          urlParams.set("baseUrl", importBaseUrl);
        }
        response = await fetch(`/api/workflows/import?${urlParams}`);
      }

      if (!response) {
        throw new Error("无法发起请求");
      }

      const data = await response.json();
      
      if (data.success) {
        const workflow: Workflow = {
          id: data.data.workflow.id,
          name: data.data.workflow.name,
          description: data.data.workflow.description || "",
          status: "draft",
          nodes: data.data.workflow.nodes || [],
          edges: data.data.workflow.edges || [],
          createdAt: data.data.workflow.createdAt,
          updatedAt: data.data.workflow.updatedAt,
          lastRun: data.data.workflow.lastRunAt,
          runCount: data.data.workflow.runCount || 0,
          isTemplate: data.data.workflow.isTemplate || false,
        };
        setWorkflows([...workflows, workflow]);
        setImportStep("done");
      } else {
        alert(data.error || "导入失败");
      }
    } catch (error: any) {
      alert("导入失败: " + error.message);
    } finally {
      setIsImporting(false);
    }
  }, [importPreview, importMode, importFile, importJson, importUrl, importApiKey, importPlatform, importWorkflowId, importBaseUrl, workflows]);

  // 删除工作流
  const handleDeleteWorkflow = useCallback(async (workflowId: string) => {
    if (!confirm("确定要删除此工作流吗？")) return;
    
    try {
      const response = await fetch(`/api/workflows/${workflowId}`, { method: "DELETE" });
      const data = await response.json();
      
      if (data.success) {
        setWorkflows(workflows.filter(w => w.id !== workflowId));
        if (selectedWorkflow?.id === workflowId) {
          setViewMode("list");
          setSelectedWorkflow(null);
        }
      } else {
        alert(data.error || "删除失败");
      }
    } catch (error: any) {
      alert("删除失败: " + error.message);
    }
  }, [workflows, selectedWorkflow]);

  // 切换工作流状态
  const toggleWorkflowStatus = useCallback(async (workflowId: string) => {
    const workflow = workflows.find(w => w.id === workflowId);
    if (!workflow) return;

    const newStatus = workflow.status === "active" ? "paused" : "active";

    try {
      const response = await fetch(`/api/workflows/${workflowId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();

      if (data.success) {
        setWorkflows(workflows.map(w => {
          if (w.id === workflowId) {
            return { ...w, status: newStatus, updatedAt: new Date().toLocaleString() };
          }
          return w;
        }));
      } else {
        alert(data.error || "更新失败");
      }
    } catch (error: any) {
      alert("更新失败: " + error.message);
    }
  }, [workflows]);

  // 执行工作流
  const handleExecuteWorkflow = useCallback(async (workflowId: string) => {
    const workflow = workflows.find(w => w.id === workflowId);
    if (!workflow) return;

    if (!confirm(`确定要执行工作流"${workflow.name}"吗？`)) return;

    try {
      const response = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: JSON.stringify(canvasNodes),
          edges: JSON.stringify(canvasEdges),
        }),
      });
      const data = await response.json();

      if (data.success) {
        alert(`工作流执行成功！\n执行ID: ${data.data.executionId}`);
        // 更新运行次数
        setWorkflows(workflows.map(w => {
          if (w.id === workflowId) {
            return { ...w, runCount: (w.runCount || 0) + 1, lastRun: new Date().toLocaleString() };
          }
          return w;
        }));
      } else {
        alert(data.error || "执行失败");
      }
    } catch (error: any) {
      alert("执行失败: " + error.message);
    }
  }, [workflows, canvasNodes, canvasEdges]);

  // 保存工作流
  const handleSaveWorkflow = useCallback(async () => {
    if (!selectedWorkflow) return;
    
    try {
      const response = await fetch(`/api/workflows/${selectedWorkflow.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: JSON.stringify(canvasNodes),
          edges: JSON.stringify(canvasEdges),
        }),
      });
      const data = await response.json();
      
      if (data.success) {
        setWorkflows(workflows.map(w => 
          w.id === selectedWorkflow.id 
            ? { ...w, nodes: canvasNodes, edges: canvasEdges, updatedAt: new Date().toLocaleString() }
            : w
        ));
        alert("工作流已保存");
      } else {
        alert(data.error || "保存失败");
      }
    } catch (error: any) {
      alert("保存失败: " + error.message);
    }
  }, [selectedWorkflow, workflows, canvasNodes, canvasEdges]);

  // 保存节点配置
  const handleSaveNodeConfig = useCallback(() => {
    if (!configNode) return;
    
    setCanvasNodes(canvasNodes.map(n => {
      if (n.id === configNode.id) {
        return { ...n, config: nodeConfigForm };
      }
      return n;
    }));
    setIsConfigDialogOpen(false);
    setConfigNode(null);
  }, [configNode, nodeConfigForm, canvasNodes]);

  // 删除节点
  const handleDeleteNode = useCallback((nodeId: string) => {
    saveToHistory(canvasNodes, canvasEdges);
    setCanvasNodes(canvasNodes.filter(n => n.id !== nodeId));
    setCanvasEdges(canvasEdges.filter(e => e.source !== nodeId && e.target !== nodeId));
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
  }, [canvasNodes, canvasEdges, selectedNode, saveToHistory]);

  // 删除连线
  const handleDeleteEdge = useCallback((edgeId: string) => {
    saveToHistory(canvasNodes, canvasEdges);
    setCanvasEdges(canvasEdges.filter(e => e.id !== edgeId));
  }, [canvasEdges, saveToHistory]);

  // 键盘事件处理 - 删除节点/连线
  useEffect(() => {
    if (viewMode !== "canvas") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedNode) {
          handleDeleteNode(selectedNode.id);
        }
      }
      if (e.key === "Escape") {
        setSelectedNode(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode, selectedNode, handleDeleteNode]);

  // 拖拽节点到画布
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedNodeType || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left - canvasOffset.x) / zoom;
    const y = (e.clientY - rect.top - canvasOffset.y) / zoom;

    const newNode: WorkflowNode = {
      id: `n_${Date.now()}`,
      type: draggedNodeType,
      name: NODE_TYPES[draggedNodeType].name,
      position: { x, y },
      config: {},
      inputs: [],
      outputs: ["output"],
    };

    saveToHistory(canvasNodes, canvasEdges);
    setCanvasNodes([...canvasNodes, newNode]);
    setDraggedNodeType(null);
  }, [draggedNodeType, canvasNodes, canvasEdges, canvasOffset, zoom, saveToHistory]);

  // 移动节点
  const handleNodeDrag = useCallback((nodeId: string, dx: number, dy: number) => {
    setCanvasNodes(canvasNodes.map(n => 
      n.id === nodeId 
        ? { ...n, position: { x: n.position.x + dx / zoom, y: n.position.y + dy / zoom } }
        : n
    ));
  }, [canvasNodes, zoom]);

  // 画布平移
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [panOffsetStart, setPanOffsetStart] = useState({ x: 0, y: 0 });

  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[class*="cursor-move"]')) return;
    
    setIsPanning(true);
    setPanStart({ x: e.clientX, y: e.clientY });
    setPanOffsetStart({ ...canvasOffset });
  }, [canvasOffset]);

  useEffect(() => {
    if (!isPanning) return;

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - panStart.x;
      const dy = e.clientY - panStart.y;
      setCanvasOffset({
        x: panOffsetStart.x + dx,
        y: panOffsetStart.y + dy,
      });
    };

    const handleMouseUp = () => {
      setIsPanning(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isPanning, panStart, panOffsetStart]);

  // 连接节点
  const handleConnect = useCallback((sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    if (canvasEdges.some(e => e.source === sourceId && e.target === targetId)) return;

    const newEdge: WorkflowEdge = {
      id: `e_${Date.now()}`,
      source: sourceId,
      target: targetId,
    };
    saveToHistory(canvasNodes, canvasEdges);
    setCanvasEdges([...canvasEdges, newEdge]);
    setConnectingFrom(null);
  }, [canvasEdges, canvasNodes, saveToHistory]);



  // 渲染节点
  const renderNode = (node: WorkflowNode) => {
    const nodeType = NODE_TYPES[node.type];
    const isSelected = selectedNode?.id === node.id;

    return (
      <div
        key={node.id}
        className={cn(
          "absolute w-48 bg-card border rounded-lg shadow-md cursor-move transition-all",
          isSelected && "ring-2 ring-primary shadow-lg",
          node.type === "trigger" && "border-yellow-300",
          node.type === "condition" && "border-amber-300",
        )}
        style={{
          left: node.position.x * zoom + canvasOffset.x,
          top: node.position.y * zoom + canvasOffset.y,
          transform: `scale(${zoom})`,
          transformOrigin: "top left",
        }}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedNode(node);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setConfigNode(node);
          setNodeConfigForm(node.config as Record<string, string> || {});
          setIsConfigDialogOpen(true);
        }}
        onMouseDown={(e) => {
          if (e.button === 0) {
            const startX = e.clientX;
            const startY = e.clientY;
            
            const handleMouseMove = (moveEvent: MouseEvent) => {
              const dx = moveEvent.clientX - startX;
              const dy = moveEvent.clientY - startY;
              handleNodeDrag(node.id, dx, dy);
            };
            
            const handleMouseUp = () => {
              document.removeEventListener("mousemove", handleMouseMove);
              document.removeEventListener("mouseup", handleMouseUp);
            };
            
            document.addEventListener("mousemove", handleMouseMove);
            document.addEventListener("mouseup", handleMouseUp);
          }
        }}
      >
        {/* 输入连接点 */}
        {node.inputs.length > 0 && (
          <div
            className={cn(
              "absolute -left-3 top-1/2 w-6 h-6 rounded-full border-2 bg-card flex items-center justify-center cursor-pointer",
              connectingFrom ? "border-primary bg-primary/10" : "border-gray-300"
            )}
            onClick={(e) => {
              e.stopPropagation();
              if (connectingFrom) {
                handleConnect(connectingFrom, node.id);
              }
            }}
          >
            <div className="w-2 h-2 rounded-full bg-gray-400" />
          </div>
        )}
        
        {/* 节点内容 */}
        <div className="p-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <div className={cn("p-1.5 rounded", nodeType.bgColor)}>
                <nodeType.icon className={cn("h-4 w-4", nodeType.color)} />
              </div>
              <span className="font-medium text-sm truncate">{node.name}</span>
            </div>
            {isSelected && (
              <button
                className="p-1 hover:bg-red-100 rounded transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteNode(node.id);
                }}
              >
                <X className="h-4 w-4 text-red-500" />
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{nodeType.description}</p>
        </div>
        
        {/* 输出连接点 */}
        <div
          className={cn(
            "absolute -right-3 top-1/2 w-6 h-6 rounded-full border-2 bg-card flex items-center justify-center cursor-pointer",
            connectingFrom === node.id ? "border-primary bg-primary/10" : "border-gray-300"
          )}
          onClick={(e) => {
            e.stopPropagation();
            if (connectingFrom === node.id) {
              setConnectingFrom(null);
            } else {
              setConnectingFrom(node.id);
            }
          }}
        >
          <ChevronRight className="h-3 w-3 text-gray-400" />
        </div>
      </div>
    );
  };

  // 渲染连线
  const renderEdges = () => {
    return canvasEdges.map(edge => {
      const sourceNode = canvasNodes.find(n => n.id === edge.source);
      const targetNode = canvasNodes.find(n => n.id === edge.target);

      if (!sourceNode || !targetNode) return null;

      const sx = sourceNode.position.x * zoom + canvasOffset.x + 192 * zoom;
      const sy = sourceNode.position.y * zoom + canvasOffset.y + 24 * zoom;
      const tx = targetNode.position.x * zoom + canvasOffset.x;
      const ty = targetNode.position.y * zoom + canvasOffset.y + 24 * zoom;

      const midX = (sx + tx) / 2;
      const midY = (sy + ty) / 2;
      const path = `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`;

      return (
        <g key={edge.id}>
          {/* 可点击的更宽的隐藏路径 */}
          <path
            d={path}
            fill="none"
            stroke="transparent"
            strokeWidth={12}
            className="cursor-pointer hover:stroke-red-100 transition-colors"
            onClick={() => {
              if (confirm("确定删除此连线？")) {
                handleDeleteEdge(edge.id);
              }
            }}
          />
          {/* 可见的连线 */}
          <path
            d={path}
            fill="none"
            stroke="hsl(var(--primary))"
            strokeWidth={2}
            className="transition-colors"
          />
          {/* 删除按钮 */}
          <g
            transform={`translate(${midX}, ${midY})`}
            onClick={() => {
              if (confirm("确定删除此连线？")) {
                handleDeleteEdge(edge.id);
              }
            }}
            className="cursor-pointer opacity-0 hover:opacity-100 transition-opacity"
          >
            <circle r={10} fill="white" stroke="hsl(var(--destructive))" strokeWidth={2} />
            <path
              d="M -4 -4 L 4 4 M -4 4 L 4 -4"
              stroke="hsl(var(--destructive))"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
          {edge.label && (
            <text
              x={midX}
              y={(sy + ty) / 2 - 5}
              fontSize={10}
              textAnchor="middle"
              fill="hsl(var(--muted-foreground))"
            >
              {edge.label}
            </text>
          )}
        </g>
      );
    });
  };

  // 节点分类
  const nodeCategories = {
    trigger: { title: "触发器", nodes: ["trigger", "webhook", "schedule"] as NodeType[] },
    action: { title: "动作", nodes: ["llm", "http", "code", "agent"] as NodeType[] },
    logic: { title: "逻辑", nodes: ["condition", "transform"] as NodeType[] },
    integration: { title: "集成", nodes: ["email", "message", "database"] as NodeType[] },
  };

  return (
    <>
      {viewMode === "list" ? (
        <div className="space-y-6">
          {/* 统计卡片 */}
          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold">{stats.total}</p>
                    <p className="text-sm text-muted-foreground">工作流总数</p>
                  </div>
                  <GitBranch className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold text-green-600">{stats.active}</p>
                    <p className="text-sm text-muted-foreground">运行中</p>
                  </div>
                  <Play className="h-8 w-8 text-green-500" />
                </div>
              </CardContent>
            </Card>
            <Card>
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
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-2xl font-bold">{stats.totalRuns.toLocaleString()}</p>
                    <p className="text-sm text-muted-foreground">总执行次数</p>
                  </div>
                  <Zap className="h-8 w-8 text-primary" />
                </div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="all" className="space-y-4">
            <div className="flex items-center justify-between">
              <TabsList>
                <TabsTrigger value="all">全部工作流</TabsTrigger>
                <TabsTrigger value="templates">工作流模板</TabsTrigger>
                <TabsTrigger value="my">我的工作流</TabsTrigger>
              </TabsList>
              <div className="flex items-center gap-2">
                <Button data-testid="workflow-studio-import" variant="outline" onClick={() => setIsImportDialogOpen(true)}>
                  <Upload className="h-4 w-4 mr-2" />
                  导入工作流
                </Button>
                <Button data-testid="workflow-studio-create" onClick={() => setIsCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  新建工作流
                </Button>
              </div>
            </div>

            <TabsContent value="all">
              <Card>
                <CardHeader>
                  <CardTitle>全部工作流</CardTitle>
                  <CardDescription>管理自动化工作流</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {workflows.map((workflow) => {
                      const status = statusConfig[workflow.status];
                      return (
                        <Card
                          key={workflow.id}
                          className="cursor-pointer hover:shadow-md transition-shadow"
                          onClick={() => openWorkflowEditor(workflow)}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1">
                                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                                  <GitBranch className="h-6 w-6 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold">{workflow.name}</span>
                                    {workflow.isTemplate && (
                                      <Badge variant="secondary" className="text-xs">模板</Badge>
                                    )}
                                    <Badge className={cn("text-xs", status.bgColor, status.color, "border-0")}>
                                      {status.label}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground mt-1">{workflow.description}</p>
                                  <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                    <span>{workflow.nodes.length} 个节点</span>
                                    <span>执行 {workflow.runCount.toLocaleString()} 次</span>
                                    {workflow.lastRun && <span>上次运行: {workflow.lastRun}</span>}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => toggleWorkflowStatus(workflow.id)}
                                  disabled={workflow.status === "draft"}
                                >
                                  {workflow.status === "active" ? (
                                    <Pause className="h-4 w-4" />
                                  ) : (
                                    <Play className="h-4 w-4" />
                                  )}
                                </Button>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button data-testid="workflow-studio-edit" variant="ghost" size="icon">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => openWorkflowEditor(workflow)}>
                                      <Edit className="mr-2 h-4 w-4" />
                                      编辑工作流
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleDuplicateWorkflow(workflow)}>
                                      <Copy className="mr-2 h-4 w-4" />
                                      复制工作流
                                    </DropdownMenuItem>
                                    <DropdownMenuItem>
                                      <Download className="mr-2 h-4 w-4" />
                                      导出工作流
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem 
                                      className="text-red-600"
                                      onClick={() => handleDeleteWorkflow(workflow.id)}
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      删除工作流
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="templates">
              <Card>
                <CardHeader>
                  <CardTitle>工作流模板</CardTitle>
                  <CardDescription>使用预置模板快速创建工作流</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    {workflows.filter(w => w.isTemplate).map((template) => (
                      <Card key={template.id} className="overflow-hidden">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-3">
                            <div className="h-12 w-12 rounded-lg bg-violet-100 flex items-center justify-center">
                              <Layers className="h-6 w-6 text-violet-600" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">{template.name}</span>
                                <Badge variant="secondary" className="text-xs">模板</Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
                              <div className="flex items-center gap-2 mt-3">
                                <Button size="sm" onClick={() => handleDuplicateWorkflow(template)}>
                                  <Copy className="h-4 w-4 mr-1" />
                                  使用模板
                                </Button>
                                <Button data-testid="workflow-studio-preview" size="sm" variant="outline" onClick={() => openWorkflowEditor(template)}>
                                  预览
                                </Button>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="my">
              <Card>
                <CardHeader>
                  <CardTitle>我的工作流</CardTitle>
                  <CardDescription>我创建的工作流</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-12 text-muted-foreground">
                    <GitBranch className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无我的工作流</p>
                    <Button data-testid="workflow-studio-create-2" className="mt-4" onClick={() => setIsCreateDialogOpen(true)}>
                      创建第一个工作流
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* 创建工作流对话框 */}
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>创建新工作流</DialogTitle>
                <DialogDescription>
                  创建一个全新的自动化工作流
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label>工作流名称 *</Label>
                  <Input
                    placeholder="输入工作流名称"
                    value={newWorkflow.name}
                    onChange={(e) => setNewWorkflow(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>描述</Label>
                  <Textarea
                    placeholder="描述工作流的功能和用途"
                    value={newWorkflow.description}
                    onChange={(e) => setNewWorkflow(prev => ({ ...prev, description: e.target.value }))}
                    rows={3}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button data-testid="workflow-studio-cancel" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                  取消
                </Button>
                <Button onClick={handleCreateWorkflow} disabled={isSubmitting || !newWorkflow.name.trim()}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      创建中...
                    </>
                  ) : (
                    "创建工作流"
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* 导入工作流对话框 */}
          <Dialog open={isImportDialogOpen} onOpenChange={(open) => {
            setIsImportDialogOpen(open);
            if (!open) {
              setImportStep("select");
              setImportPreview(null);
              setImportFile(null);
              setImportJson("");
              setImportUrl("");
              setImportApiKey("");
              setImportWorkflowId("");
              setImportBaseUrl("");
            }
          }}>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>导入工作流</DialogTitle>
                <DialogDescription>
                  从扣子(Coze)、Dify或JSON文件导入工作流
                </DialogDescription>
              </DialogHeader>

              {/* 步骤一：选择导入方式 */}
              {importStep === "select" && (
                <div className="space-y-4 pt-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Button
                      variant={importMode === "file" ? "default" : "outline"}
                      className="flex flex-col items-center gap-3 p-6 h-full"
                      onClick={() => setImportMode("file")}
                    >
                      <FileText className="h-8 w-8" />
                      <span className="font-medium">上传JSON文件</span>
                      <span className="text-sm text-muted-foreground">从本地导入工作流配置</span>
                    </Button>
                    <Button
                      variant={importMode === "url" ? "default" : "outline"}
                      className="flex flex-col items-center gap-3 p-6 h-full"
                      onClick={() => setImportMode("url")}
                    >
                      <Globe className="h-8 w-8" />
                      <span className="font-medium">从URL导入</span>
                      <span className="text-sm text-muted-foreground">从远程地址拉取工作流</span>
                    </Button>
                    <Button
                      variant={importMode === "platform" ? "default" : "outline"}
                      className="flex flex-col items-center gap-3 p-6 h-full"
                      onClick={() => setImportMode("platform")}
                    >
                      <Layers className="h-8 w-8" />
                      <span className="font-medium">平台对接</span>
                      <span className="text-sm text-muted-foreground">直接从扣子/Dify拉取</span>
                    </Button>
                  </div>

                  {importMode === "file" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>选择文件或粘贴JSON</Label>
                        <input
                          type="file"
                          accept=".json"
                          className="hidden"
                          id="import-file"
                          onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                        />
                        <Button variant="outline" className="w-full" onClick={() => document.getElementById("import-file")?.click()}>
                          <Upload className="h-4 w-4 mr-2" />
                          {importFile ? importFile.name : "选择JSON文件"}
                        </Button>
                      </div>
                      <div className="space-y-2">
                        <Label>或直接粘贴JSON内容</Label>
                        <Textarea
                          placeholder='{"name": "...", "nodes": [...]}'
                          value={importJson}
                          onChange={(e) => setImportJson(e.target.value)}
                          rows={6}
                          className="font-mono text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {importMode === "url" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>工作流URL</Label>
                        <Input
                          placeholder="https://example.com/workflow.json"
                          value={importUrl}
                          onChange={(e) => setImportUrl(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>API Key (可选)</Label>
                        <Input
                          placeholder="Bearer token or API key"
                          value={importApiKey}
                          onChange={(e) => setImportApiKey(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {importMode === "platform" && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>目标平台</Label>
                        <div className="flex gap-2">
                          <Button
                            variant={importPlatform === "coze" ? "default" : "outline"}
                            onClick={() => setImportPlatform("coze")}
                          >
                            <Bot className="h-4 w-4 mr-2" />
                            扣子(Coze)
                          </Button>
                          <Button
                            variant={importPlatform === "dify" ? "default" : "outline"}
                            onClick={() => setImportPlatform("dify")}
                          >
                            <Sparkles className="h-4 w-4 mr-2" />
                            Dify
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>工作流ID / App ID</Label>
                        <Input
                          placeholder={importPlatform === "coze" ? "工作流ID" : "应用ID"}
                          value={importWorkflowId}
                          onChange={(e) => setImportWorkflowId(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>API Key</Label>
                        <Input
                          placeholder="请输入API Key"
                          value={importApiKey}
                          onChange={(e) => setImportApiKey(e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Base URL (可选)</Label>
                        <Input
                          placeholder={importPlatform === "coze" ? "https://api.coze.cn" : "https://api.dify.ai"}
                          value={importBaseUrl}
                          onChange={(e) => setImportBaseUrl(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsImportDialogOpen(false)}>
                      取消
                    </Button>
                    <Button
                      onClick={handleImportPreview}
                      disabled={isImporting || !hasImportData()}
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          分析中...
                        </>
                      ) : (
                        "预览导入"
                      )}
                    </Button>
                  </DialogFooter>
                </div>
              )}

              {/* 步骤二：预览导入结果 */}
              {importStep === "preview" && importPreview && (
                <div className="space-y-4 pt-4">
                  <div className="flex items-center justify-between p-4 rounded-lg bg-muted">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Layers className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{importPreview.name}</p>
                        <p className="text-sm text-muted-foreground">
                          来源平台: {importPreview.platform === "coze" ? "扣子" : importPreview.platform === "dify" ? "Dify" : "自动识别"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span>
                        <Badge variant="secondary">{importPreview.totalNodes} 个节点</Badge>
                      </span>
                      <span>
                        <Badge className="bg-green-100 text-green-700">{importPreview.mappedNodes} 个已映射</Badge>
                      </span>
                      {importPreview.unknownNodes > 0 && (
                        <span>
                          <Badge className="bg-orange-100 text-orange-700">{importPreview.unknownNodes} 个未知</Badge>
                        </span>
                      )}
                    </div>
                  </div>

                  {importPreview.warnings.length > 0 && (
                    <div className="space-y-2 p-4 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        <span className="font-medium text-amber-800">导入警告</span>
                      </div>
                      <ul className="text-sm text-amber-700 space-y-1">
                        {importPreview.warnings.slice(0, 10).map((w: string, i: number) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {importPreview.errors.length > 0 && (
                    <div className="space-y-2 p-4 rounded-lg bg-red-50 border border-red-200">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-red-600" />
                        <span className="font-medium text-red-800">导入错误</span>
                      </div>
                      <ul className="text-sm text-red-700 space-y-1">
                        {importPreview.errors.map((e: string, i: number) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label>节点映射详情</Label>
                    <ScrollArea className="h-64 rounded-lg border">
                      <div className="p-4 space-y-2">
                        {importPreview.nodes.map((node: any, i: number) => (
                          <div
                            key={i}
                            className={cn(
                              "flex items-center justify-between p-3 rounded-lg border",
                              node.status === "unknown" ? "border-orange-200 bg-orange-50" :
                              node.status === "mapped" ? "border-blue-200 bg-blue-50" :
                              "border-green-200 bg-green-50"
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <div className={cn(
                                "p-2 rounded",
                                node.status === "unknown" ? "bg-orange-100" :
                                node.status === "mapped" ? "bg-blue-100" : "bg-green-100"
                              )}>
                                {node.status === "unknown" ? (
                                  <AlertTriangle className="h-4 w-4 text-orange-600" />
                                ) : node.status === "mapped" ? (
                                  <ArrowRight className="h-4 w-4 text-blue-600" />
                                ) : (
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-sm">
                                  {node.originalName || node.originalType}
                                  <span className="text-muted-foreground ml-2">({node.originalType})</span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  → {node.mappedName} ({node.confidence}% 置信度)
                                </p>
                              </div>
                            </div>
                            {node.needsConfiguration && (
                              <Badge variant="outline" className="text-xs">需配置</Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  </div>

                  <DialogFooter>
                    <Button variant="outline" onClick={() => setImportStep("select")}>
                      返回
                    </Button>
                    <Button
                      onClick={handleConfirmImport}
                      disabled={isImporting || importPreview.errors.length > 0}
                    >
                      {isImporting ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          导入中...
                        </>
                      ) : (
                        "确认导入"
                      )}
                    </Button>
                  </DialogFooter>
                </div>
              )}

              {/* 步骤三：导入完成 */}
              {importStep === "done" && importPreview && (
                <div className="space-y-4 pt-4 text-center">
                  <div className="h-20 w-20 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                    <CheckCircle className="h-10 w-10 text-green-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold">导入成功!</h3>
                    <p className="text-muted-foreground mt-2">
                      工作流 "{importPreview.name}" 已成功导入
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-4 rounded-lg bg-muted">
                      <p className="text-2xl font-bold">{importPreview.totalNodes}</p>
                      <p className="text-sm text-muted-foreground">总节点数</p>
                    </div>
                    <div className="p-4 rounded-lg bg-green-50">
                      <p className="text-2xl font-bold text-green-600">{importPreview.mappedNodes}</p>
                      <p className="text-sm text-muted-foreground">已映射</p>
                    </div>
                    <div className="p-4 rounded-lg bg-orange-50">
                      <p className="text-2xl font-bold text-orange-600">{importPreview.unknownNodes}</p>
                      <p className="text-sm text-muted-foreground">需配置</p>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      onClick={() => {
                        setIsImportDialogOpen(false);
                        setViewMode("list");
                      }}
                    >
                      完成
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </div>
      ) : (
        /* 工作流画布编辑器 */
        <div className="fixed left-64 right-0 top-16 bottom-0 flex z-20 bg-background overflow-x-auto">
          {/* 左侧节点面板 */}
          <div className="w-64 border-r bg-card p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">节点库</h3>
              <Button variant="ghost" size="sm" onClick={() => setViewMode("list")}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <ScrollArea className="h-[calc(100%-3rem)]">
              <div className="space-y-4">
                {Object.entries(nodeCategories).map(([key, category]) => (
                  <div key={key}>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">{category.title}</h4>
                    <div className="space-y-2">
                      {category.nodes.map((nodeType) => {
                        const node = NODE_TYPES[nodeType];
                        return (
                          <div
                            key={nodeType}
                            className="flex items-center gap-2 p-2 rounded-lg border bg-background cursor-move hover:bg-accent transition-colors"
                            draggable
                            onDragStart={() => setDraggedNodeType(nodeType)}
                            onDragEnd={() => setDraggedNodeType(null)}
                          >
                            <div className={cn("p-1.5 rounded", node.bgColor)}>
                              <node.icon className={cn("h-4 w-4", node.color)} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">{node.name}</p>
                              <p className="text-xs text-muted-foreground truncate">{node.description}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* 中间画布 */}
          <div className="flex-1 min-w-[600px] relative overflow-hidden bg-muted/30">
            {/* 工具栏 */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setViewMode("list")}>
                  <X className="h-4 w-4 mr-1" />
                  返回列表
                </Button>
                <div className="h-6 w-px bg-border" />
                <span className="font-medium whitespace-nowrap flex-shrink-0">{selectedWorkflow?.name}</span>
                <Badge className={cn("text-xs", statusConfig[selectedWorkflow?.status || "draft"].bgColor, statusConfig[selectedWorkflow?.status || "draft"].color, "border-0")}>
                  {statusConfig[selectedWorkflow?.status || "draft"].label}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setZoom(Math.max(0.5, zoom - 0.1))}>
                  <ZoomOut className="h-4 w-4" />
                </Button>
                <span className="text-sm w-12 text-center">{Math.round(zoom * 100)}%</span>
                <Button variant="outline" size="sm" onClick={() => setZoom(Math.min(1.5, zoom + 0.1))}>
                  <ZoomIn className="h-4 w-4" />
                </Button>
                <div className="h-6 w-px bg-border" />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleUndo}
                  disabled={historyIndex <= 0}
                  title="撤销 (Ctrl+Z)"
                >
                  <Undo className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRedo}
                  disabled={historyIndex >= history.length - 1}
                  title="重做 (Ctrl+Y)"
                >
                  <Redo className="h-4 w-4" />
                </Button>
                <div className="h-6 w-px bg-border" />
                <Button variant="outline" size="sm" onClick={handleSaveWorkflow}>
                  <Save className="h-4 w-4 mr-1" />
                  保存
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExecuteWorkflow(selectedWorkflow?.id || "")}
                >
                  <Zap className="h-4 w-4 mr-1" />
                  执行
                </Button>
                <Button size="sm" onClick={() => toggleWorkflowStatus(selectedWorkflow?.id || "")}>
                  {selectedWorkflow?.status === "active" ? (
                    <>
                      <Pause className="h-4 w-4 mr-1" />
                      暂停
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-1" />
                      运行
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* SVG 连线层 */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
              {renderEdges()}
            </svg>

            {/* 画布区域 */}
            <div
              ref={canvasRef}
              className={cn("absolute inset-0 pt-16", isPanning ? "cursor-grabbing" : "cursor-grab")}
              style={{ 
                backgroundImage: "radial-gradient(circle, hsl(var(--border)) 1px, transparent 1px)",
                backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
                backgroundPosition: `${canvasOffset.x}px ${canvasOffset.y}px`,
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onMouseDown={handleCanvasMouseDown}
              onClick={() => setSelectedNode(null)}
            >
              {canvasNodes.map(renderNode)}
              
              {canvasNodes.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center text-muted-foreground">
                    <GitBranch className="h-16 w-16 mx-auto mb-4 opacity-30" />
                    <p className="text-lg font-medium">从左侧拖拽节点到画布开始创建</p>
                    <p className="text-sm mt-1">或点击节点连接点创建连线</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 右侧配置面板 */}
          <div className="w-72 border-l bg-card p-4">
            <h3 className="font-semibold mb-4">
              {selectedNode ? "节点配置" : "工作流信息"}
            </h3>
            
            {selectedNode ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted">
                  <div className={cn("p-1.5 rounded", NODE_TYPES[selectedNode.type].bgColor)}>
                    {(() => {
                      const Icon = NODE_TYPES[selectedNode.type].icon;
                      return <Icon className={cn("h-4 w-4", NODE_TYPES[selectedNode.type].color)} />;
                    })()}
                  </div>
                  <div>
                    <p className="font-medium text-sm">{selectedNode.name}</p>
                    <p className="text-xs text-muted-foreground">{NODE_TYPES[selectedNode.type].description}</p>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label>节点名称</Label>
                  <Input
                    value={selectedNode.name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      setCanvasNodes(canvasNodes.map(n =>
                        n.id === selectedNode.id ? { ...n, name: newName } : n
                      ));
                      setSelectedNode({ ...selectedNode, name: newName });
                    }}
                  />
                </div>

                {/* 根据节点类型显示不同配置 */}
                {selectedNode.type === "llm" && (
                  <>
                    <div className="space-y-2">
                      <Label>模型选择</Label>
                      <Select
                        value={(selectedNode.config as any)?.model || "doubao"}
                        onValueChange={(value) => {
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: { ...n.config, model: value } } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: { ...selectedNode.config, model: value } });
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="doubao">豆包大模型</SelectItem>
                          <SelectItem value="deepseek">DeepSeek</SelectItem>
                          <SelectItem value="kimi">Kimi</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>提示词模板</Label>
                      <Textarea
                        value={(selectedNode.config as any)?.prompt || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, prompt: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder="输入提示词模板..."
                        rows={4}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>温度 (Temperature)</Label>
                      <Input
                        type="number"
                        value={(selectedNode.config as any)?.temperature ?? 0.7}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, temperature: parseFloat(e.target.value) };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        min={0}
                        max={2}
                        step={0.1}
                      />
                    </div>
                  </>
                )}

                {selectedNode.type === "http" && (
                  <>
                    <div className="space-y-2">
                      <Label>请求方法</Label>
                      <Select
                        value={(selectedNode.config as any)?.method || "GET"}
                        onValueChange={(value) => {
                          const newConfig = { ...selectedNode.config, method: value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="GET">GET</SelectItem>
                          <SelectItem value="POST">POST</SelectItem>
                          <SelectItem value="PUT">PUT</SelectItem>
                          <SelectItem value="DELETE">DELETE</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>URL</Label>
                      <Input
                        value={(selectedNode.config as any)?.url || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, url: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder="https://api.example.com/..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>请求体</Label>
                      <Textarea
                        value={(selectedNode.config as any)?.body || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, body: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder='{"key": "value"}'
                        rows={3}
                      />
                    </div>
                  </>
                )}

                {selectedNode.type === "condition" && (
                  <>
                    <div className="space-y-2">
                      <Label>条件字段</Label>
                      <Input
                        value={(selectedNode.config as any)?.field || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, field: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder="data.status"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>条件类型</Label>
                      <Select
                        value={(selectedNode.config as any)?.operator || "equals"}
                        onValueChange={(value) => {
                          const newConfig = { ...selectedNode.config, operator: value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="equals">等于</SelectItem>
                          <SelectItem value="contains">包含</SelectItem>
                          <SelectItem value="gt">大于</SelectItem>
                          <SelectItem value="lt">小于</SelectItem>
                          <SelectItem value="exists">存在</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>比较值</Label>
                      <Input
                        value={(selectedNode.config as any)?.value || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, value: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder="输入比较值"
                      />
                    </div>
                  </>
                )}

                {selectedNode.type === "agent" && (
                  <>
                    <div className="space-y-2">
                      <Label>选择智能体</Label>
                      <Select
                        value={(selectedNode.config as any)?.agentId || ""}
                        onValueChange={(value) => {
                          const newConfig = { ...selectedNode.config, agentId: value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择要调用的智能体" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="customer_service">客服智能体</SelectItem>
                          <SelectItem value="sales">销售智能体</SelectItem>
                          <SelectItem value="marketing">营销智能体</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>输入参数映射</Label>
                      <Textarea
                        value={(selectedNode.config as any)?.inputMapping || ""}
                        onChange={(e) => {
                          const newConfig = { ...selectedNode.config, inputMapping: e.target.value };
                          setCanvasNodes(canvasNodes.map(n =>
                            n.id === selectedNode.id ? { ...n, config: newConfig } : n
                          ));
                          setSelectedNode({ ...selectedNode, config: newConfig });
                        }}
                        placeholder='{"input": "{{message}}"}'
                        rows={3}
                      />
                    </div>
                  </>
                )}

                <div className="pt-4 border-t">
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    className="w-full"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    删除节点
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-sm">
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-muted-foreground">工作流名称</p>
                  <p className="font-medium">{selectedWorkflow?.name}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-muted-foreground">描述</p>
                  <p className="font-medium">{selectedWorkflow?.description || "暂无描述"}</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-muted-foreground">节点数量</p>
                  <p className="font-medium">{canvasNodes.length} 个</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-muted-foreground">连线数量</p>
                  <p className="font-medium">{canvasEdges.length} 条</p>
                </div>
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                  <p className="text-blue-700 text-xs">
                    💡 提示：从左侧拖拽节点到画布，点击节点右侧的连接点可创建连线
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
