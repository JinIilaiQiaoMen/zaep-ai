"use client";

import { usePageTitle } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Bot,
  Plus,
  Search,
  MoreHorizontal,
  Edit,
  Trash2,
  Power,
  PowerOff,
  Users,
  Activity,
  Zap,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Loader2,
  Settings,
  AlertTriangle,
  Sparkles,
  Database,
  Save,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { 
  persistence, 
  STORAGE_KEYS,
  useAgentsPersistence 
} from "@/lib/persistence";
import { v4 as uuidv4 } from "uuid";

// 智能体类型定义
interface Agent {
  id: string;
  name: string;
  role: string;
  department: string;
  parentId: string | null;
  status: "active" | "inactive";
  capabilities: string[];
  knowledgeBase: string;
  description?: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  taskCount: number;
  successRate: number;
  createdAt: string;
  updatedAt: string;
}

// 统计类型
interface Stats {
  total: number;
  active: number;
  inactive: number;
  totalTasks: number;
  avgSuccessRate: number;
}

// 知识库类型
interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  type: "general" | "specific";
  createdAt: string;
}

// 角色选项
const roleOptions = [
  "CEO", "CTO", "CFO", "产品经理", "开发工程师", "设计师", 
  "销售经理", "客服", "运营", "财务", "人事"
];

// 部门选项
const departmentOptions = [
  "管理层", "技术部", "产品部", "销售部", "客服部", "运营部", "财务部", "人事部"
];

// 能力选项
const capabilityOptions = [
  "战略决策", "任务分配", "团队协调", "技术决策", "代码审查", 
  "架构设计", "需求分析", "产品规划", "竞品分析", "前端开发",
  "后端开发", "UI实现", "性能优化", "客户沟通", "报价生成",
  "合同管理", "问题解答", "工单处理", "数据分析", "文档生成"
];

// 模型选项
const modelOptions = [
  { value: "doubao-pro-32k", label: "Doubao Pro 32K" },
  { value: "doubao-pro-128k", label: "Doubao Pro 128K" },
  { value: "doubao-lite-32k", label: "Doubao Lite 32K" },
];

// 无上级的特殊值
const NO_PARENT_VALUE = "__no_parent__";
// 无知识库关联的特殊值
const NO_KNOWLEDGE_BASE_VALUE = "__no_knowledge_base__";

// 表单默认值
const defaultFormData = {
  name: "",
  role: "",
  department: "",
  parentId: NO_PARENT_VALUE,
  capabilities: [] as string[],
  knowledgeBase: NO_KNOWLEDGE_BASE_VALUE,
  description: "",
  systemPrompt: "",
  model: "doubao-pro-32k",
  temperature: 0.7,
  maxTokens: 4096,
};

export default function AgentsPage() {
  usePageTitle("Agent管理");

  // 数据持久化
  const [agents, setAgents] = useState<Agent[]>([]);
  
  // 计算统计数据
  const stats = useCallback(() => {
    const active = agents.filter(a => a.status === "active").length;
    const inactive = agents.filter(a => a.status === "inactive").length;
    const totalTasks = agents.reduce((sum, a) => sum + a.taskCount, 0);
    const avgSuccessRate = agents.length > 0 
      ? Math.round(agents.reduce((sum, a) => sum + a.successRate, 0) / agents.length) 
      : 0;
    
    return {
      total: agents.length,
      active,
      inactive,
      totalTasks,
      avgSuccessRate,
    };
  }, [agents]);
  
  // 知识库状态
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [isLoadingKnowledgeBases, setIsLoadingKnowledgeBases] = useState(false);
  
  // 生成内容状态
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [isGeneratingSystemPrompt, setIsGeneratingSystemPrompt] = useState(false);
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  
  // UI状态
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expandedRows, setExpandedRows] = useState<string[]>([]);
  
  // 对话框状态
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isConfigDialogOpen, setIsConfigDialogOpen] = useState(false);
  const [isAICreateDialogOpen, setIsAICreateDialogOpen] = useState(false);
  const [isCapabilityDialogOpen, setIsCapabilityDialogOpen] = useState(false);
  const [apiConfigs, setApiConfigs] = useState<any[]>([]);
  const [isLoadingApiConfigs, setIsLoadingApiConfigs] = useState(false);
  const [newApiConfig, setNewApiConfig] = useState({ name: "", url: "", method: "GET", description: "" });
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAIAnalyzing, setIsAIAnalyzing] = useState(false);
  
  // AI智能创建数据
  const [aiTaskRequirement, setAiTaskRequirement] = useState("");
  const [aiGeneratedConfig, setAiGeneratedConfig] = useState<typeof defaultFormData | null>(null);
  
  // 表单数据
  const [formData, setFormData] = useState(defaultFormData);

  // 加载智能体列表（从后端 API 拉取，确保与聊天创建的智能体同步）
  const loadAgents = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/agents");
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.agents?.length > 0) {
          const formatted = data.agents.map((a: any) => ({
            id: a.id,
            name: a.name,
            role: a.role || "智能体",
            department: a.department || "",
            parentId: a.parentId || null,
            status: a.isActive === false || a.status === "inactive" ? "inactive" : "active",
            capabilities: Array.isArray(a.capabilities) ? a.capabilities : [],
            knowledgeBase: a.knowledgeBase || "",
            description: a.description || "",
            systemPrompt: a.systemPrompt || "",
            model: a.model || "doubao-pro-32k",
            temperature: a.temperature ?? 0.7,
            maxTokens: a.maxTokens ?? 4096,
            taskCount: a.taskCount ?? 0,
            successRate: a.successRate ?? 100,
            createdAt: a.createdAt || new Date().toISOString(),
          }));
          setAgents(formatted);
                  }
      }
    } catch (error) {
      console.error("[Agents] Load error:", error);
    } finally {
      setIsLoading(false);
    }
  }, [setAgents]);

  // 加载知识库列表
  const loadKnowledgeBases = useCallback(async () => {
    setIsLoadingKnowledgeBases(true);
    try {
      const response = await fetch("/api/knowledge/bases");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setKnowledgeBases(data.knowledgeBases);
        }
      }
    } catch (error) {
      console.error("[Knowledge Bases] Load error:", error);
    } finally {
      setIsLoadingKnowledgeBases(false);
    }
  }, []);

  // 生成智能体描述
  const generateDescription = useCallback(async () => {
    if (!formData.name || !formData.role || !formData.department) {
      alert("请先填写名称、角色和部门");
      return;
    }
    
    setIsGeneratingDescription(true);
    try {
      const response = await fetch("/api/agents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          role: formData.role,
          department: formData.department,
          generateType: "description",
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.description) {
          setFormData(prev => ({ ...prev, description: data.description }));
        }
      }
    } catch (error) {
      console.error("[Generate Description] Error:", error);
      alert("生成描述失败");
    } finally {
      setIsGeneratingDescription(false);
    }
  }, [formData.name, formData.role, formData.department]);

  // 生成系统提示词
  const generateSystemPrompt = useCallback(async () => {
    if (!formData.name || !formData.role || !formData.department) {
      alert("请先填写名称、角色和部门");
      return;
    }
    
    setIsGeneratingSystemPrompt(true);
    try {
      const response = await fetch("/api/agents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          role: formData.role,
          department: formData.department,
          capabilities: formData.capabilities,
          description: formData.description,
          generateType: "systemPrompt",
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.systemPrompt) {
          setFormData(prev => ({ ...prev, systemPrompt: data.systemPrompt }));
        }
      }
    } catch (error) {
      console.error("[Generate System Prompt] Error:", error);
      alert("生成系统提示词失败");
    } finally {
      setIsGeneratingSystemPrompt(false);
    }
  }, [formData.name, formData.role, formData.department, formData.capabilities, formData.description]);

  // 一键生成全部内容
  const generateAllContent = useCallback(async () => {
    if (!formData.name || !formData.role || !formData.department) {
      alert("请先填写名称、角色和部门");
      return;
    }
    
    setIsGeneratingAll(true);
    try {
      const response = await fetch("/api/agents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          role: formData.role,
          department: formData.department,
          capabilities: formData.capabilities,
          generateType: "all",
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setFormData(prev => ({
            ...prev,
            description: data.description || prev.description,
            systemPrompt: data.systemPrompt || prev.systemPrompt,
          }));
        }
      }
    } catch (error) {
      console.error("[Generate All Content] Error:", error);
      alert("生成内容失败");
    } finally {
      setIsGeneratingAll(false);
    }
  }, [formData.name, formData.role, formData.department, formData.capabilities]);

  // 初始化加载
  useEffect(() => {
    const loadData = async () => {
      const res = await fetch("/api/agents");
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.agents) {
          const formatted = data.agents.map((a: any) => ({
            id: a.id,
            name: a.name,
            role: a.role || "智能体",
            department: a.department || "",
            parentId: a.parentId || null,
            status: a.isActive === false || a.status === "inactive" ? "inactive" : "active",
            capabilities: Array.isArray(a.capabilities) ? a.capabilities : [],
            knowledgeBase: a.knowledgeBase || "",
            description: a.description || "",
            systemPrompt: a.systemPrompt || "",
            model: a.model || "doubao-pro-32k",
            temperature: a.temperature ?? 0.7,
            maxTokens: a.maxTokens ?? 4096,
            taskCount: a.taskCount ?? 0,
            successRate: a.successRate ?? 100,
            createdAt: a.createdAt || new Date().toISOString(),
          }));
          setAgents(formatted);
        }
      }
    };
    const loadKb = async () => {
      const response = await fetch("/api/knowledge/bases");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setKnowledgeBases(data.knowledgeBases);
        }
      }
    };
    loadData();
    loadKb();
  }, []);


  // 过滤智能体
  const filteredAgents = agents.filter((agent) => {
    const matchesSearch =
      agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.department.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || agent.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // 切换行展开
  const toggleRow = (id: string) => {
    setExpandedRows((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  // 获取指定父级的智能体
  const getLevelAgents = (parentId: string | null) => {
    return filteredAgents.filter((a) => a.parentId === parentId);
  };

  const rootAgents = getLevelAgents(null);

  // 打开创建对话框
  const openCreateDialog = () => {
    setFormData(defaultFormData);
    setIsCreateDialogOpen(true);
  };

  // 打开AI智能创建对话框
  const openAICreateDialog = () => {
    setAiTaskRequirement("");
    setAiGeneratedConfig(null);
    setIsAICreateDialogOpen(true);
  };

  // AI分析任务需求并生成智能体配置
  const aiAnalyzeAndGenerate = async () => {
    if (!aiTaskRequirement.trim()) return;
    
    setIsAIAnalyzing(true);
    try {
      const response = await fetch("/api/agents/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskRequirement: aiTaskRequirement,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // 填充生成的数据
          const config = {
            name: data.agent.name || "",
            role: data.agent.role || "",
            department: data.agent.department || "",
            parentId: data.agent.parentId || NO_PARENT_VALUE,
            capabilities: data.agent.capabilities || [],
            knowledgeBase: data.agent.knowledgeBaseId || NO_KNOWLEDGE_BASE_VALUE,
            description: data.agent.description || "",
            systemPrompt: data.agent.systemPrompt || "",
            model: "doubao-pro-32k",
            temperature: 0.7,
            maxTokens: 4096,
          };
          setAiGeneratedConfig(config);
        } else {
          alert(data.error || "生成失败");
        }
      }
    } catch (error) {
      console.error("AI生成失败:", error);
      alert("生成失败，请重试");
    } finally {
      setIsAIAnalyzing(false);
    }
  };

  // 使用AI生成配置创建智能体
  const handleAICreateAndSubmit = async () => {
    if (!aiGeneratedConfig) return;
    
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aiGeneratedConfig),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setIsAICreateDialogOpen(false);
          setAiTaskRequirement("");
          setAiGeneratedConfig(null);
          loadAgents();
        } else {
          alert(data.error || "创建失败");
        }
      }
    } catch (error) {
      console.error("创建失败:", error);
      alert("创建失败，请重试");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 打开编辑对话框
  const openEditDialog = (agent: Agent) => {
    setSelectedAgent(agent);
    setFormData({
      name: agent.name,
      role: agent.role,
      department: agent.department,
      parentId: agent.parentId || NO_PARENT_VALUE,
      capabilities: agent.capabilities,
      knowledgeBase: agent.knowledgeBase || NO_KNOWLEDGE_BASE_VALUE,
      description: agent.description || "",
      systemPrompt: agent.systemPrompt || "",
      model: agent.model || "doubao-pro-32k",
      temperature: agent.temperature ?? 0.7,
      maxTokens: agent.maxTokens || 4096,
    });
    setIsEditDialogOpen(true);
  };

  // 打开删除确认对话框
  const openDeleteDialog = (agent: Agent) => {
    setSelectedAgent(agent);
    setIsDeleteDialogOpen(true);
  };

  // 打开配置对话框
  const openConfigDialog = (agent: Agent) => {
    setSelectedAgent(agent);
    setFormData({
      name: agent.name,
      role: agent.role,
      department: agent.department,
      parentId: agent.parentId || NO_PARENT_VALUE,
      capabilities: agent.capabilities,
      knowledgeBase: agent.knowledgeBase || NO_KNOWLEDGE_BASE_VALUE,
      description: agent.description || "",
      systemPrompt: agent.systemPrompt || "",
      model: agent.model || "doubao-pro-32k",
      temperature: agent.temperature ?? 0.7,
      maxTokens: agent.maxTokens || 4096,
    });
    setIsConfigDialogOpen(true);
  };

  // 打开能力配置对话框
  const openCapabilityDialog = async (agent: Agent) => {
    setSelectedAgent(agent);
    setIsCapabilityDialogOpen(true);
    setNewApiConfig({ name: "", url: "", method: "GET", description: "" });
    setIsLoadingApiConfigs(true);
    try {
      const res = await fetch(`/api/agents/${agent.id}/api-configs`);
      if (res.ok) {
        const data = await res.json();
        setApiConfigs(data.configs || []);
      } else {
        setApiConfigs([]);
      }
    } catch (e) {
      setApiConfigs([]);
    } finally {
      setIsLoadingApiConfigs(false);
    }
  };

  // 保存新 API 配置（自动同步能力到 agent）
  const handleSaveApiConfig = async () => {
    if (!selectedAgent || !newApiConfig.name || !newApiConfig.url) {
      alert("请填写 API 名称和地址");
      return;
    }
    try {
      const res = await fetch(`/api/agents/${selectedAgent.id}/api-configs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newApiConfig),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setApiConfigs(prev => [data.config, ...prev]);
          setNewApiConfig({ name: "", url: "", method: "GET", description: "" });
          // 刷新 agent 列表以反映 capabilities 变化
          await loadAgents();
        }
      }
    } catch (e) {
      alert("保存失败");
    }
  };

  // 删除 API 配置
  const handleDeleteApiConfig = async (configId: string) => {
    if (!selectedAgent) return;
    try {
      const res = await fetch(`/api/agents/${selectedAgent.id}/api-configs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", configId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setApiConfigs(prev => prev.filter(c => c.id !== configId));
          await loadAgents();
        }
      }
    } catch (e) {
      alert("删除失败");
    }
  };

  // 手动同步能力（将所有 API 配置 name 合并到 capabilities）
  const handleSyncCapabilities = async () => {
    if (!selectedAgent) return;
    try {
      const res = await fetch(`/api/agents/${selectedAgent.id}/api-configs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          alert(`能力已同步，当前能力标签：${(data.capabilities || []).join("、") || "无"}`);
          await loadAgents();
        }
      }
    } catch (e) {
      alert("同步失败");
    }
  };

  // 切换能力标签
  const toggleCapability = (capability: string) => {
    setFormData(prev => ({
      ...prev,
      capabilities: prev.capabilities.includes(capability)
        ? prev.capabilities.filter(c => c !== capability)
        : [...prev.capabilities, capability]
    }));
  };

  // 创建智能体
  const createAgent = async () => {
    if (!formData.name || !formData.role || !formData.department) {
      alert("请填写必填字段：名称、角色、部门");
      return;
    }

    setIsSubmitting(true);
    try {
      const newAgentData = {
        name: formData.name,
        role: formData.role,
        department: formData.department,
        parentId: formData.parentId === NO_PARENT_VALUE ? null : formData.parentId,
        capabilities: formData.capabilities,
        knowledgeBase: formData.knowledgeBase === NO_KNOWLEDGE_BASE_VALUE ? "" : formData.knowledgeBase,
        description: formData.description,
        systemPrompt: formData.systemPrompt,
        model: formData.model,
        temperature: formData.temperature,
        maxTokens: formData.maxTokens,
        status: "active" as const,
      };

      // 尝试通过 API 创建
      let apiId: string | null = null;
      try {
        const res = await fetch("/api/agents", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newAgentData),
        });
        if (res.ok) {
          const result = await res.json();
          apiId = result.id || result.agent?.id;
        }
      } catch (apiErr) {
        console.warn("API创建失败，仅使用本地存储:", apiErr);
      }

      const newAgent: Agent = {
        id: apiId || uuidv4(),
        name: formData.name,
        role: formData.role,
        department: formData.department,
        parentId: formData.parentId === NO_PARENT_VALUE ? null : formData.parentId,
        capabilities: formData.capabilities,
        knowledgeBase: formData.knowledgeBase === NO_KNOWLEDGE_BASE_VALUE ? "" : formData.knowledgeBase,
        description: formData.description,
        systemPrompt: formData.systemPrompt,
        model: formData.model,
        temperature: formData.temperature,
        maxTokens: formData.maxTokens,
        status: "active",
        taskCount: 0,
        successRate: 85,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setAgents(prev => [...prev, newAgent]);
      
      setIsCreateDialogOpen(false);
      setFormData(defaultFormData);
    } catch (error) {
      console.error("[Create Agent] Error:", error);
      alert("创建失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 更新智能体
  const updateAgent = async () => {
    if (!selectedAgent) return;

    setIsSubmitting(true);
    try {
      // 尝试通过 API 更新
      try {
        await fetch(`/api/agents?id=${selectedAgent.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formData.name,
            role: formData.role,
            department: formData.department,
            description: formData.description,
            systemPrompt: formData.systemPrompt,
            model: formData.model,
            temperature: formData.temperature,
            maxTokens: formData.maxTokens,
          }),
        });
      } catch (apiErr) {
        console.warn("API更新失败，仅使用本地存储:", apiErr);
      }

      setAgents(prev => prev.map(agent => {
        if (agent.id === selectedAgent.id) {
          return {
            ...agent,
            name: formData.name,
            role: formData.role,
            department: formData.department,
            parentId: formData.parentId === NO_PARENT_VALUE ? null : formData.parentId,
            capabilities: formData.capabilities,
            knowledgeBase: formData.knowledgeBase === NO_KNOWLEDGE_BASE_VALUE ? "" : formData.knowledgeBase,
            description: formData.description,
            systemPrompt: formData.systemPrompt,
            model: formData.model,
            temperature: formData.temperature,
            maxTokens: formData.maxTokens,
            updatedAt: new Date().toISOString(),
          };
        }
        return agent;
      }));
      
      setIsEditDialogOpen(false);
      setIsConfigDialogOpen(false);
      setSelectedAgent(null);
      setFormData(defaultFormData);
    } catch (error) {
      console.error("[Update Agent] Error:", error);
      alert("更新失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 删除智能体
  const deleteAgent = async () => {
    if (!selectedAgent) return;

    setIsSubmitting(true);
    try {
      // 尝试通过 API 删除
      try {
        await fetch(`/api/agents?id=${selectedAgent.id}`, { method: "DELETE" });
      } catch (apiErr) {
        console.warn("API删除失败，仅使用本地存储:", apiErr);
      }

      setAgents(prev => prev.filter(agent => agent.id !== selectedAgent.id));
      
      setIsDeleteDialogOpen(false);
      setSelectedAgent(null);
    } catch (error) {
      console.error("[Delete Agent] Error:", error);
      alert("删除失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 切换智能体状态
  const toggleAgentStatus = (agent: Agent) => {
    setAgents(prev => prev.map(a => {
      if (a.id === agent.id) {
        return {
          ...a,
          status: a.status === "active" ? "inactive" : "active",
          updatedAt: new Date().toISOString(),
        };
      }
      return a;
    }));
  };

  // 渲染智能体行
  const renderAgentRow = (agent: Agent, level: number = 0): React.ReactNode => {
    const children = getLevelAgents(agent.id);
    const hasChildren = children.length > 0;
    const isExpanded = expandedRows.includes(agent.id);

    return (
      <Fragment key={agent.id}>
        <TableRow className="hover:bg-muted/50">
          <TableCell>
            <div className="flex items-center" style={{ paddingLeft: level * 24 }}>
              {hasChildren && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 mr-1"
                  onClick={() => toggleRow(agent.id)}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </Button>
              )}
              {!hasChildren && <div className="w-7" />}
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
                <span className="font-medium">{agent.name}</span>
              </div>
            </div>
          </TableCell>
          <TableCell>{agent.role}</TableCell>
          <TableCell>{agent.department}</TableCell>
          <TableCell>
            <Badge
              variant={agent.status === "active" ? "default" : "secondary"}
              className="gap-1"
            >
              {agent.status === "active" ? (
                <>
                  <Power className="h-3 w-3" />
                  启用
                </>
              ) : (
                <>
                  <PowerOff className="h-3 w-3" />
                  禁用
                </>
              )}
            </Badge>
          </TableCell>
          <TableCell>
            <div className="flex flex-wrap gap-1">
              {agent.capabilities.slice(0, 2).map((cap) => (
                <Badge key={cap} variant="outline" className="text-xs">
                  {cap}
                </Badge>
              ))}
              {agent.capabilities.length > 2 && (
                <Badge variant="outline" className="text-xs">
                  +{agent.capabilities.length - 2}
                </Badge>
              )}
            </div>
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-2">
              <div className="text-sm">
                <span className="font-medium">{agent.taskCount}</span>
                <span className="text-muted-foreground"> 任务</span>
              </div>
              <div className="text-sm text-green-600">
                {agent.successRate}%
              </div>
            </div>
          </TableCell>
          <TableCell>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>操作</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => openEditDialog(agent)}>
                  <Edit className="mr-2 h-4 w-4" />
                  编辑
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openConfigDialog(agent)}>
                  <Settings className="mr-2 h-4 w-4" />
                  高级配置
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openCapabilityDialog(agent)}>
                  <Zap className="mr-2 h-4 w-4" />
                  能力配置
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => toggleAgentStatus(agent)}>
                  {agent.status === "active" ? (
                    <>
                      <PowerOff className="mr-2 h-4 w-4" />
                      禁用
                    </>
                  ) : (
                    <>
                      <Power className="mr-2 h-4 w-4" />
                      启用
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem 
                  className="text-destructive focus:text-destructive"
                  onClick={() => openDeleteDialog(agent)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  删除
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </TableCell>
        </TableRow>
        {hasChildren && isExpanded && (
          children.map((child) => renderAgentRow(child, level + 1))
        )}
      </Fragment>
    );
  };

  // 表单组件
  const AgentForm = ({ isEdit = false }: { isEdit?: boolean }) => (
    <ScrollArea className="max-h-[60vh]">
      <div className="grid gap-4 py-4 pr-4">
        <div className="grid gap-2">
          <Label htmlFor="name">名称 <span className="text-destructive">*</span></Label>
          <Input 
            id="name" 
            placeholder="输入智能体名称" 
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="role">角色 <span className="text-destructive">*</span></Label>
            <Select 
              value={formData.role} 
              onValueChange={(value) => setFormData({ ...formData, role: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="选择角色" />
              </SelectTrigger>
              <SelectContent>
                {roleOptions.map((role) => (
                  <SelectItem key={role} value={role}>
                    {role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="department">部门 <span className="text-destructive">*</span></Label>
            <Select 
              value={formData.department}
              onValueChange={(value) => setFormData({ ...formData, department: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="选择部门" />
              </SelectTrigger>
              <SelectContent>
                {departmentOptions.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="parent">上级智能体</Label>
          <Select 
            value={formData.parentId}
            onValueChange={(value) => setFormData({ ...formData, parentId: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择上级（可选）" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PARENT_VALUE}>无上级</SelectItem>
              {agents
                .filter((a) => isEdit ? a.id !== selectedAgent?.id : true)
                .map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name} ({agent.role})
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={generateAllContent}
            disabled={isGeneratingAll || !formData.name || !formData.role || !formData.department}
          >
            {isGeneratingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            一键生成全部内容
          </Button>
        </div>
        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="description">描述</Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={generateDescription}
              disabled={isGeneratingDescription || !formData.name || !formData.role || !formData.department}
            >
              {isGeneratingDescription ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              自动生成
            </Button>
          </div>
          <Textarea
            id="description"
            placeholder="描述智能体的职责和能力"
            rows={2}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />
        </div>
        <div className="grid gap-2">
          <Label>能力标签</Label>
          <div className="flex flex-wrap gap-2">
            {capabilityOptions.map((cap) => (
              <Badge
                key={cap}
                variant={formData.capabilities.includes(cap) ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() => toggleCapability(cap)}
              >
                {cap}
              </Badge>
            ))}
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="knowledgeBase">知识库</Label>
          <Select 
            value={formData.knowledgeBase}
            onValueChange={(value) => setFormData({ ...formData, knowledgeBase: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择关联的知识库" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_KNOWLEDGE_BASE_VALUE}>不关联知识库</SelectItem>
              {knowledgeBases.map((kb) => (
                <SelectItem key={kb.id} value={kb.id}>
                  {kb.name} ({kb.documentCount} 个文档)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {knowledgeBases.length === 0 && !isLoadingKnowledgeBases && (
            <p className="text-xs text-muted-foreground">
              暂无知识库，请先在支撑系统中创建知识库
            </p>
          )}
        </div>
        
        {/* 高级配置 */}
        <div className="pt-2 border-t">
          <h4 className="font-medium mb-3">高级配置</h4>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="systemPrompt">系统提示词</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={generateSystemPrompt}
                  disabled={isGeneratingSystemPrompt || !formData.name || !formData.role || !formData.department}
                >
                  {isGeneratingSystemPrompt ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  自动生成
                </Button>
              </div>
              <Textarea
                id="systemPrompt"
                placeholder="定义智能体的行为和角色设定"
                rows={3}
                value={formData.systemPrompt}
                onChange={(e) => setFormData({ ...formData, systemPrompt: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="model">模型</Label>
                <Select 
                  value={formData.model}
                  onValueChange={(value) => setFormData({ ...formData, model: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {modelOptions.map((m) => (
                      <SelectItem key={m.value} value={m.value}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="temperature">温度</Label>
                <Input 
                  id="temperature" 
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={formData.temperature}
                  onChange={(e) => setFormData({ ...formData, temperature: parseFloat(e.target.value) })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="maxTokens">最大Token</Label>
                <Input 
                  id="maxTokens" 
                  type="number"
                  min={1}
                  max={128000}
                  value={formData.maxTokens}
                  onChange={(e) => setFormData({ ...formData, maxTokens: parseInt(e.target.value) })}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
    <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Bot className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats().total}</p>
                  <p className="text-sm text-muted-foreground">智能体总数</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-green-500/10 flex items-center justify-center">
                  <Power className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats().active}</p>
                  <p className="text-sm text-muted-foreground">已启用</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <Activity className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats().totalTasks}</p>
                  <p className="text-sm text-muted-foreground">总任务数</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <Users className="h-5 w-5 text-amber-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats().avgSuccessRate}%</p>
                  <p className="text-sm text-muted-foreground">平均成功率</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 主表格 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>智能体列表</CardTitle>
                <CardDescription>管理公司各层级智能体，支持树形组织结构</CardDescription>
              </div>
              <Button variant="outline" className="gap-2" onClick={openAICreateDialog}>
                <Sparkles className="h-4 w-4" />
                AI智能创建
              </Button>
              <Button className="gap-2" onClick={openCreateDialog}>
                <Plus className="h-4 w-4" />
                创建智能体
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {/* 筛选栏 */}
            <div className="flex items-center gap-4 mb-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="搜索智能体..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-32">
                  <SelectValue placeholder="状态" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="active">已启用</SelectItem>
                  <SelectItem value="inactive">已禁用</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="icon" onClick={loadAgents}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>

            {/* 表格 */}
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>名称</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>部门</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>能力</TableHead>
                    <TableHead>任务统计</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rootAgents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        {searchQuery || statusFilter !== "all" 
                          ? "没有找到匹配的智能体" 
                          : "暂无智能体，点击上方按钮创建"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    rootAgents.map((agent) => renderAgentRow(agent))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 创建对话框 */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>创建智能体</DialogTitle>
            <DialogDescription>
              配置新智能体的基本信息和能力
            </DialogDescription>
          </DialogHeader>
          <AgentForm />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={createAgent} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              创建
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI智能创建对话框 */}
      <Dialog open={isAICreateDialogOpen} onOpenChange={setIsAICreateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              AI智能创建智能体
            </DialogTitle>
            <DialogDescription>
              描述您的任务需求，AI将自动分析并生成智能体配置
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {!aiGeneratedConfig ? (
              <>
                {/* 步骤1：输入需求 */}
                <div className="space-y-2">
                  <Label>描述您的任务需求</Label>
                  <Textarea
                    placeholder="例如：我需要一个负责产品需求分析和管理的产品经理智能体，需要能够分析用户反馈、制定产品路线图、协调开发团队"
                    rows={5}
                    value={aiTaskRequirement}
                    onChange={(e) => setAiTaskRequirement(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    越详细的需求描述，AI生成的智能体配置越精准
                  </p>
                </div>
                
                <Button 
                  onClick={aiAnalyzeAndGenerate} 
                  disabled={isAIAnalyzing || !aiTaskRequirement.trim()}
                  className="w-full gap-2"
                >
                  {isAIAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI分析中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      分析需求并生成配置
                    </>
                  )}
                </Button>
              </>
            ) : (
              <>
                {/* 步骤2：预览并确认配置 */}
                <div className="space-y-3 p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-medium">AI生成的智能体配置预览</h4>
                  
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">名称：</span>
                      <span className="font-medium">{aiGeneratedConfig.name}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">角色：</span>
                      <span className="font-medium">{aiGeneratedConfig.role}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">部门：</span>
                      <span className="font-medium">{aiGeneratedConfig.department}</span>
                    </div>
                  </div>
                  
                  <div>
                    <span className="text-sm text-muted-foreground">描述：</span>
                    <p className="text-sm mt-1">{aiGeneratedConfig.description}</p>
                  </div>
                  
                  <div>
                    <span className="text-sm text-muted-foreground">能力：</span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {aiGeneratedConfig.capabilities.map((cap) => (
                        <Badge key={cap} variant="secondary" className="text-xs">
                          {cap}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className="flex gap-2">
                  <Button 
                    variant="outline"
                    onClick={() => setAiGeneratedConfig(null)}
                    className="flex-1"
                  >
                    重新描述需求
                  </Button>
                  <Button 
                    onClick={handleAICreateAndSubmit}
                    disabled={isSubmitting}
                    className="flex-1 gap-2"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    确认创建
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* 编辑对话框 */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>编辑智能体</DialogTitle>
            <DialogDescription>
              修改智能体的基本信息
            </DialogDescription>
          </DialogHeader>
          <AgentForm isEdit />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={updateAgent} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 高级配置对话框 */}
      <Dialog open={isConfigDialogOpen} onOpenChange={setIsConfigDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>高级配置 - {selectedAgent?.name}</DialogTitle>
            <DialogDescription>
              配置智能体的模型参数和行为设定
            </DialogDescription>
          </DialogHeader>
          <AgentForm isEdit />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConfigDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={updateAgent} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              保存配置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              您确定要删除智能体 <strong>{selectedAgent?.name}</strong> 吗？此操作无法撤销。
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 p-4 bg-destructive/10 rounded-lg">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <p className="text-sm text-destructive">
              如果该智能体有下级智能体，需要先删除或转移下级智能体。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              取消
            </Button>
            <Button variant="destructive" onClick={deleteAgent} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 能力配置对话框 */}
      <Dialog open={isCapabilityDialogOpen} onOpenChange={setIsCapabilityDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              能力配置 - {selectedAgent?.name}
            </DialogTitle>
            <DialogDescription>
              管理该智能体的 API 配置。新增 API 配置会自动将其名称同步为能力标签。
            </DialogDescription>
          </DialogHeader>

          {/* 当前能力标签 */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">当前能力标签</Label>
            <div className="flex flex-wrap gap-1.5 p-3 bg-muted/40 rounded-md min-h-[44px]">
              {selectedAgent?.capabilities && selectedAgent.capabilities.length > 0 ? (
                selectedAgent.capabilities.map((cap, i) => (
                  <Badge key={i} variant="secondary" className="gap-1">
                    <Zap className="h-3 w-3" />
                    {cap}
                  </Badge>
                ))
              ) : (
                <span className="text-sm text-muted-foreground">暂无能力标签</span>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={handleSyncCapabilities} className="w-full">
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              从 API 配置同步能力标签
            </Button>
          </div>

          {/* API 配置列表 */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">
              已配置的 API（{apiConfigs.length}）
            </Label>
            {isLoadingApiConfigs ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : apiConfigs.length > 0 ? (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {apiConfigs.map((cfg) => (
                  <div key={cfg.id} className="flex items-start justify-between gap-2 p-2.5 border rounded-md">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-sm truncate">{cfg.name}</span>
                        <Badge variant="outline" className="text-xs">{cfg.method}</Badge>
                        {!cfg.isActive && <Badge variant="secondary" className="text-xs">禁用</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{cfg.url}</p>
                      {cfg.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{cfg.description}</p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-destructive hover:text-destructive shrink-0"
                      onClick={() => handleDeleteApiConfig(cfg.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-4">暂无 API 配置</p>
            )}
          </div>

          {/* 新增 API 配置表单 */}
          <div className="space-y-3 p-3 border rounded-md bg-muted/20">
            <Label className="text-sm font-medium">新增 API 配置</Label>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">名称 *</Label>
                <Input
                  placeholder="如：查询订单"
                  value={newApiConfig.name}
                  onChange={(e) => setNewApiConfig(prev => ({ ...prev, name: e.target.value }))}
                  className="h-8"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">方法</Label>
                <Select
                  value={newApiConfig.method}
                  onValueChange={(v) => setNewApiConfig(prev => ({ ...prev, method: v }))}
                >
                  <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["GET", "POST", "PUT", "DELETE", "PATCH"].map(m => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">URL *</Label>
              <Input
                placeholder="https://api.example.com/endpoint"
                value={newApiConfig.url}
                onChange={(e) => setNewApiConfig(prev => ({ ...prev, url: e.target.value }))}
                className="h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">描述</Label>
              <Input
                placeholder="可选"
                value={newApiConfig.description}
                onChange={(e) => setNewApiConfig(prev => ({ ...prev, description: e.target.value }))}
                className="h-8"
              />
            </div>
            <Button size="sm" onClick={handleSaveApiConfig} className="w-full">
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              添加并同步能力
            </Button>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCapabilityDialogOpen(false)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
