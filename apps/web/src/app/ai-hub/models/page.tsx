"use client";

import { useState, useEffect, useMemo } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { 
  Cpu, Zap, Activity, DollarSign, Settings, Plus, Loader2, Trash2,
  Check, Search, ExternalLink, AlertCircle, Eye, EyeOff, Key, Globe,
  Sparkles, Brain, Code, FileText, Image, MessageSquare, ChevronRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fetchWithAuth } from "@/lib/api-client";

interface ModelCapabilities {
  chat: boolean;
  streaming: boolean;
  functionCalling: boolean;
  vision: boolean;
  codeGeneration: boolean;
  longContext: boolean;
  reasoning: boolean;
  jsonMode: boolean;
}

interface ApiEndpoint {
  baseUrl: string;
  chatPath: string;
  embeddingsPath?: string;
  modelsPath?: string;
}

interface ModelTemplate {
  id: string;
  name: string;
  provider: string;
  providerName: string;
  type: string;
  modelName: string;
  description: string;
  maxTokens: number;
  contextWindow: number;
  costPer1kInput: number;
  costPer1kOutput: number;
  speed: string;
  capabilities: ModelCapabilities;
  endpoint: ApiEndpoint;
  requiresApiKey: boolean;
  apiKeyPlaceholder: string;
  apiKeyHelp: string;
  apiKeyPrefix?: string;
  tags: string[];
}

interface ProviderInfo {
  id: string;
  name: string;
  description: string;
  website: string;
  docsUrl: string;
  requiresApiKey: boolean;
  templateCount: number;
}

interface Model {
  id: string;
  name: string;
  provider: string;
  providerName: string;
  type: string;
  modelName: string;
  speed: string;
  costPer1kInput: number;
  costPer1kOutput: number;
  maxTokens: number;
  contextWindow: number;
  status: string;
  capabilities: ModelCapabilities;
  hasApiKey: boolean;
  endpoint: string;
  templateId?: string;
}

interface ModelStats {
  total: number;
  active: number;
  standby: number;
  disabled: number;
  totalCost: number;
  monthlyCalls: number;
  cacheHitRate: number;
}

const PROVIDER_CATEGORIES = {
  domestic: { name: '国内模型', providers: ['doubao', 'deepseek', 'kimi', 'qwen', 'zhipu', 'baichuan', 'minimax', 'yi', 'wenxin', 'moonshot'] },
  international: { name: '国际模型', providers: ['openai', 'anthropic', 'google', 'mistral', 'cohere', 'xai', 'meta'] },
  platform: { name: '第三方平台', providers: ['ollama', 'nvidia', 'azure', 'aws', 'groq', 'siliconflow', 'deepinfra', 'together', 'openrouter', 'replicate'] },
};

export default function ModelsPage() {
  const [models, setModels] = useState<Model[]>([]);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();
  
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [templates, setTemplates] = useState<ModelTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  
  const [selectedCategory, setSelectedCategory] = useState<string>('domestic');
  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [selectedTemplate, setSelectedTemplate] = useState<ModelTemplate | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'cost' | 'context' | 'newest'>('newest');
  const [showOnlyNew, setShowOnlyNew] = useState(false);
  
  const [apiKey, setApiKey] = useState('');

  // 已有模型的 API Key 配置（此前页面只能新增/启停/删除，无法给已存在的模型补 Key）
  const [keyDialogOpen, setKeyDialogOpen] = useState(false);
  const [keyTargetModel, setKeyTargetModel] = useState<{ id: string; name: string } | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [keySaving, setKeySaving] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [customEndpoint, setCustomEndpoint] = useState('');
  const [customModelName, setCustomModelName] = useState('');
  const [modelName, setModelName] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  const [keyValidation, setKeyValidation] = useState<{ valid: boolean; message: string } | null>(null);
  const [validatingKey, setValidatingKey] = useState(false);
  
  // ──────── 自定义模型表单状态 ────────
  const [activeTab, setActiveTab] = useState<'template' | 'custom'>('template');
  // 接入协议相关：自定义协议开关、解析后的真实请求地址、连通性测试
  const [customProtocol, setCustomProtocol] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewBy, setPreviewBy] = useState<string>('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [customName, setCustomName] = useState('');
  const [customProvider, setCustomProvider] = useState('custom');
  const [customProviderName, setCustomProviderName] = useState('自定义');
  const [customType, setCustomType] = useState('chat');
  const [customModelNameInput, setCustomModelNameInput] = useState('');
  const [customEndpointInput, setCustomEndpointInput] = useState('');
  const [customAuthType, setCustomAuthType] = useState('bearer_token');
  const [customAuthHeader, setCustomAuthHeader] = useState('Authorization');
  const [customApiKey, setCustomApiKey] = useState('');
  const [customShowKey, setCustomShowKey] = useState(false);
  const [customCapabilities, setCustomCapabilities] = useState<ModelCapabilities>({
    chat: true, streaming: true, functionCalling: false,
    vision: false, codeGeneration: false, longContext: false,
    reasoning: false, jsonMode: false,
  });
  const [customMaxTokens, setCustomMaxTokens] = useState(4096);
  const [customContextWindow, setCustomContextWindow] = useState(8192);
  const [customSpeed, setCustomSpeed] = useState('medium');
  const [customCostIn, setCustomCostIn] = useState(0);
  const [customCostOut, setCustomCostOut] = useState(0);
  const [customExtraConfig, setCustomExtraConfig] = useState('{}');
  const [customExtraConfigError, setCustomExtraConfigError] = useState('');
  const [showCustomAdvanced, setShowCustomAdvanced] = useState(false);
  
  useEffect(() => {
    fetchModels();
    fetchProviders();
  }, []);
  
  useEffect(() => {
    if (selectedProvider) {
      fetchTemplates(selectedProvider);
    }
  }, [selectedProvider]);
  
  useEffect(() => {
    if (selectedTemplate) {
      setModelName(selectedTemplate.name);
      setCustomEndpoint('');
      setCustomModelName('');
      setApiKey('');
      setKeyValidation(null);
    }
  }, [selectedTemplate]);
  
  async function fetchModels() {
    try {
      const res = await fetchWithAuth('/api/ai-hub/models');
      const data = await res.json();
      if (data.success) {
        setModels(data.models);
        setStats(data.stats);
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
      toast({
        title: "获取模型列表失败",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }
  
  async function fetchProviders() {
    try {
      const res = await fetchWithAuth('/api/ai-hub/models?action=providers');
      const data = await res.json();
      if (data.success) {
        setProviders(Array.isArray(data.providers) ? data.providers : []);
      }
    } catch (error) {
      console.error('Failed to fetch providers:', error);
    }
  }
  
  async function fetchTemplates(provider: string) {
    setLoadingTemplates(true);
    try {
      const res = await fetchWithAuth(`/api/ai-hub/models?action=templates&provider=${provider}`);
      const data = await res.json();
      if (data.success) {
        const templateList = Array.isArray(data.templates) ? data.templates : [];
        setTemplates(templateList);
        if (templateList.length > 0 && !selectedTemplate) {
          setSelectedTemplate(templateList[0]);
        }
      }
    } catch (error) {
      console.error('Failed to fetch templates:', error);
    } finally {
      setLoadingTemplates(false);
    }
  }
  
  async function validateApiKey() {
    if (!selectedTemplate || !apiKey) return;
    
    setValidatingKey(true);
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'validate-key',
          templateId: selectedTemplate.id,
          apiKey,
        }),
      });
      
      const data = await res.json();
      setKeyValidation({ valid: data.valid, message: data.message });
    } catch (error) {
      setKeyValidation({ valid: false, message: '验证失败' });
    } finally {
      setValidatingKey(false);
    }
  }
  
  async function handleAddModel() {
    if (!selectedTemplate) {
      toast({
        title: "请选择模型模板",
        variant: "destructive",
      });
      return;
    }
    
    if (selectedTemplate.requiresApiKey && !apiKey) {
      toast({
        title: "请输入 API Key",
        variant: "destructive",
      });
      return;
    }
    
    setSubmitting(true);
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'from-template',
          templateId: selectedTemplate.id,
          apiKey: apiKey || undefined,
          customEndpoint: customEndpoint || undefined,
          customModelName: customModelName || undefined,
          name: modelName || undefined,
          customProtocol,
        }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "添加成功",
          description: data.message,
        });
        setDialogOpen(false);
        resetForm();
        fetchModels();
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({
        title: "添加失败",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }
  
  async function handleAddCustomModel() {
    // 验证必填字段
    if (!customName.trim()) {
      toast({ title: "请输入模型名称", variant: "destructive" });
      return;
    }
    if (!customEndpointInput.trim()) {
      toast({ title: "请输入端点 URL", variant: "destructive" });
      return;
    }
    if (!customEndpointInput.startsWith('http://') && !customEndpointInput.startsWith('https://')) {
      toast({ title: "端点 URL 必须以 http:// 或 https:// 开头", variant: "destructive" });
      return;
    }
    if (!customModelNameInput.trim()) {
      toast({ title: "请输入模型名称（API 调用用）", variant: "destructive" });
      return;
    }
    
    // 验证 extraConfig JSON
    if (customExtraConfig.trim()) {
      try { JSON.parse(customExtraConfig); }
      catch {
        toast({ title: "额外配置 JSON 格式无效", variant: "destructive" });
        return;
      }
    }
    
    setSubmitting(true);
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'custom-model',
          name: customName.trim(),
          provider: customProvider.trim() || 'custom',
          providerName: customProviderName.trim() || '自定义',
          type: customType,
          modelName: customModelNameInput.trim(),
          endpoint: customEndpointInput.trim(),
          authType: customAuthType,
          authHeader: customAuthHeader.trim() || 'Authorization',
          apiKey: customApiKey || undefined,
          maxTokens: customMaxTokens,
          contextWindow: customContextWindow,
          speed: customSpeed,
          costPer1kInput: customCostIn,
          costPer1kOutput: customCostOut,
          capabilities: customCapabilities,
          extraConfig: customExtraConfig.trim() || undefined,
        }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({ title: "添加成功", description: data.message });
        setDialogOpen(false);
        resetCustomForm();
        fetchModels();
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({ title: "添加失败", description: error.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }
  
  function resetCustomForm() {
    setCustomName('');
    setCustomProvider('custom');
    setCustomProviderName('自定义');
    setCustomType('chat');
    setCustomModelNameInput('');
    setCustomEndpointInput('');
    setCustomAuthType('bearer_token');
    setCustomAuthHeader('Authorization');
    setCustomApiKey('');
    setCustomCapabilities({
      chat: true, streaming: true, functionCalling: false,
      vision: false, codeGeneration: false, longContext: false,
      reasoning: false, jsonMode: false,
    });
    setCustomMaxTokens(4096);
    setCustomContextWindow(8192);
    setCustomSpeed('medium');
    setCustomCostIn(0);
    setCustomCostOut(0);
    setCustomExtraConfig('{}');
    setCustomExtraConfigError('');
    setShowCustomAdvanced(false);
  }
  
  async function toggleModelStatus(modelId: string, currentStatus: string) {
    const newStatus = currentStatus === 'active' ? 'standby' : 'active';
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: modelId, status: newStatus }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "状态更新成功",
        });
        fetchModels();
      }
    } catch (error) {
      toast({
        title: "更新失败",
        variant: "destructive",
      });
    }
  }
  
  /** 保存已有模型的 API Key（PUT 仅传 apiKey，不动其他字段与状态） */
  async function saveModelApiKey() {
    if (!keyTargetModel) return;
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      toast({ title: "请输入 API Key", variant: "destructive" });
      return;
    }
    setKeySaving(true);
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: keyTargetModel.id, apiKey: trimmed }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || '保存失败');
      }
      toast({
        title: "API Key 已保存",
        description: `${keyTargetModel.name} 现在会真正调用模型`,
      });
      setKeyDialogOpen(false);
      setKeyDraft('');
      fetchModels();
    } catch (error: any) {
      toast({
        title: "保存失败",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setKeySaving(false);
    }
  }

  async function deleteModel(modelId: string) {    if (!confirm('确定要删除这个模型吗？')) return;
    
    try {
      const res = await fetchWithAuth('/api/ai-hub/models', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: modelId }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "删除成功",
        });
        fetchModels();
      }
    } catch (error) {
      toast({
        title: "删除失败",
        variant: "destructive",
      });
    }
  }
  
  function resetForm() {
    setSelectedProvider('');
    setSelectedTemplate(null);
    setApiKey('');
    setCustomEndpoint('');
    setCustomModelName('');
    setModelName('');
    setShowAdvanced(false);
    setKeyValidation(null);
    setSearchQuery('');
    setCustomProtocol(false);
    setPreviewUrl('');
    setPreviewBy('');
    setTestResult(null);
  }

  /**
   * 当前选择对应的接入协议。
   * 只有少数厂商需要专属协议，其余统一走 OpenAI 兼容。
   */
  function currentProtocol(): string {
    if (selectedProvider === 'anthropic') return 'anthropic';
    if (selectedProvider === 'ollama') return 'ollama';
    return 'openai-compatible';
  }

  /** 当前生效的基础地址（用户没填自定义端点时用模板地址） */
  function currentBaseUrl(): string {
    if (customEndpoint && customEndpoint.trim()) return customEndpoint.trim();
    return selectedTemplate?.endpoint?.baseUrl || '';
  }

  /** 预览解析后的最终请求地址 */
  async function fetchPreview() {
    const baseUrl = currentBaseUrl();
    if (!baseUrl) return;
    try {
      const res = await fetchWithAuth('/api/ai-hub/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview',
          baseUrl,
          protocol: currentProtocol(),
          customProtocol,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPreviewUrl(data.url);
        setPreviewBy(data.resolvedBy);
      }
    } catch {
      // 预览失败不阻断流程
    }
  }

  /** 连通性测试：真正发一个最小请求验证配置是否可用 */
  async function testConnection() {
    const baseUrl = currentBaseUrl();
    if (!baseUrl) {
      setTestResult({ ok: false, message: '请先填写接口地址' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetchWithAuth('/api/ai-hub/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          baseUrl,
          protocol: currentProtocol(),
          customProtocol,
          apiKey,
          modelName: customModelName || selectedTemplate?.modelName,
        }),
      });
      const data = await res.json();
      setTestResult({ ok: !!data.ok, message: data.message || '测试完成' });
      if (data.url) setPreviewUrl(data.url);
    } catch {
      setTestResult({ ok: false, message: '测试请求失败' });
    } finally {
      setTesting(false);
    }
  }
  
  const filteredProviders = useMemo(() => {
    let result = providers;
    
    if (selectedCategory && PROVIDER_CATEGORIES[selectedCategory as keyof typeof PROVIDER_CATEGORIES]) {
      const categoryProviders = PROVIDER_CATEGORIES[selectedCategory as keyof typeof PROVIDER_CATEGORIES].providers;
      result = result.filter(p => categoryProviders.includes(p.id));
    }
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(p => 
        p.name.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query)
      );
    }
    
    return result;
  }, [providers, selectedCategory, searchQuery]);
  
  const formatCost = (cost: number) => {
    if (cost === 0) return '免费';
    if (cost < 0.001) return `$${cost.toFixed(6)}`;
    if (cost < 0.01) return `$${cost.toFixed(4)}`;
    return `$${cost.toFixed(3)}`;
  };

  const sortedTemplates = useMemo(() => {
    let result = [...templates];

    if (showOnlyNew) {
      result = result.filter(t => t.tags.includes('最新'));
    }

    switch (sortBy) {
      case 'name':
        result.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'cost':
        result.sort((a, b) => (a.costPer1kInput + a.costPer1kOutput) - (b.costPer1kInput + b.costPer1kOutput));
        break;
      case 'context':
        result.sort((a, b) => b.contextWindow - a.contextWindow);
        break;
      case 'newest':
        result.sort((a, b) => {
          const aIsNew = a.tags.includes('最新') ? 1 : 0;
          const bIsNew = b.tags.includes('最新') ? 1 : 0;
          return bIsNew - aIsNew;
        });
        break;
    }

    return result;
  }, [templates, sortBy, showOnlyNew]);

  const isNewModel = (template: ModelTemplate) => {
    return template.tags.includes('最新');
  };

  return (
    <MainLayout title="模型管理">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.total || 0}</p>
                  <p className="text-sm text-muted-foreground">已配置模型</p>
                </div>
                <Cpu className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.active || 0}</p>
                  <p className="text-sm text-muted-foreground">启用中</p>
                </div>
                <Activity className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{providers.length}</p>
                  <p className="text-sm text-muted-foreground">支持平台</p>
                </div>
                <Globe className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.cacheHitRate ? `${(stats.cacheHitRate * 100).toFixed(0)}%` : '0%'}</p>
                  <p className="text-sm text-muted-foreground">缓存命中率</p>
                </div>
                <Zap className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>已配置模型</CardTitle>
                <CardDescription>管理您的 AI 模型配置</CardDescription>
              </div>
              
              <Dialog open={dialogOpen} onOpenChange={(open) => {
                setDialogOpen(open);
                if (!open) resetForm();
              }}>
                <DialogTrigger asChild>
                  <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    添加模型
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl h-[85vh] p-0 flex flex-col overflow-hidden">
                  <DialogHeader className="p-4 border-b shrink-0">
                    <DialogTitle>添加新模型</DialogTitle>
                    <DialogDescription>
                      选择模型模板，填写 API Key 即可完成配置
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="flex flex-1 min-h-0">
                    {/* 左侧：提供商和模板选择 */}
                    <div className="w-1/2 border-r flex flex-col min-h-0">
                      {/* 分类和搜索 */}
                      <div className="p-3 border-b space-y-2 shrink-0">
                        <div className="flex gap-1 flex-wrap">
                          {Object.entries(PROVIDER_CATEGORIES).map(([key, value]) => (
                            <Button
                              key={key}
                              variant={selectedCategory === key ? "default" : "outline"}
                              size="sm"
                              className="text-xs h-7"
                              onClick={() => {
                                setSelectedCategory(key);
                                setSelectedProvider('');
                                setSelectedTemplate(null);
                              }}
                            >
                              {value.name}
                            </Button>
                          ))}
                        </div>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder="搜索提供商..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-9 h-8"
                          />
                        </div>
                      </div>
                      
                      {/* 提供商列表 */}
                      <ScrollArea className="flex-1 min-h-0">
                        <div className="p-2">
                          {filteredProviders.map((provider) => (
                            <div key={provider.id}>
                              <button
                                className={`w-full text-left p-2.5 rounded-lg hover:bg-accent transition-colors ${
                                  selectedProvider === provider.id ? 'bg-accent' : ''
                                }`}
                                onClick={() => {
                                  setSelectedProvider(provider.id);
                                  setSelectedTemplate(null);
                                }}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex-1 min-w-0">
                                    <div className="font-medium text-sm truncate">{provider.name}</div>
                                    <div className="text-xs text-muted-foreground truncate">
                                      {provider.description}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                    <Badge variant="secondary" className="text-[10px] h-5">
                                      {provider.templateCount}
                                    </Badge>
                                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                  </div>
                                </div>
                              </button>
                            </div>
                          ))}
                          
                          {filteredProviders.length === 0 && (
                            <div className="text-center py-8 text-muted-foreground text-sm">
                              未找到匹配的提供商
                            </div>
                          )}
                        </div>
                      </ScrollArea>
                    </div>
                    
                    {/* 右侧：模板选择和配置 */}
                    <div className="w-1/2 flex flex-col min-h-0">
                      {selectedProvider ? (
                        <>
                          <div className="p-3 border-b shrink-0 space-y-2">
                            <div className="flex items-center justify-between">
                              <h3 className="font-medium text-sm">选择模型</h3>
                              {templates.length > 0 && (
                                <span className="text-xs text-muted-foreground">共 {templates.length} 个</span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {providers.find(p => p.id === selectedProvider)?.name} 的可用模型
                            </p>
                            
                            {/* 排序和过滤控制 */}
                            <div className="flex flex-wrap gap-2 pt-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-muted-foreground">排序:</span>
                                <select
                                  value={sortBy}
                                  onChange={(e) => setSortBy(e.target.value as any)}
                                  className="text-xs border rounded px-1.5 py-0.5 bg-background"
                                >
                                  <option value="newest">最新优先</option>
                                  <option value="cost">价格从低到高</option>
                                  <option value="context">上下文从大到小</option>
                                  <option value="name">名称排序</option>
                                </select>
                              </div>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showOnlyNew}
                                  onChange={(e) => setShowOnlyNew(e.target.checked)}
                                  className="w-3 h-3"
                                />
                                <span className="text-xs">只看最新</span>
                              </label>
                            </div>
                          </div>
                          
                          <ScrollArea className="flex-1 min-h-0">
                            <div className="p-2 space-y-2">
                              {loadingTemplates ? (
                                <div className="flex items-center justify-center py-8">
                                  <Loader2 className="h-6 w-6 animate-spin" />
                                </div>
                              ) : sortedTemplates.length > 0 ? (
                                sortedTemplates.map((template) => (
                                  <div
                                    key={template.id}
                                    className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                                      selectedTemplate?.id === template.id 
                                        ? 'border-primary bg-primary/5' 
                                        : 'hover:border-primary/50'
                                    }`}
                                    onClick={() => setSelectedTemplate(template)}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-medium text-sm">{template.name}</span>
                                          {isNewModel(template) && (
                                            <Badge className="h-4 px-1.5 text-[10px] bg-amber-500 hover:bg-amber-600">
                                              NEW
                                            </Badge>
                                          )}
                                        </div>
                                        <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                                          {template.description}
                                        </div>
                                        <div className="flex flex-wrap gap-0.5 mt-1.5">
                                          {template.tags.slice(0, 3).map((tag) => (
                                            <Badge key={tag} variant="outline" className="text-[10px] h-4 px-1">
                                              {tag}
                                            </Badge>
                                          ))}
                                          {/* 显示能力标签 */}
                                          {template.capabilities.vision && (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 bg-blue-50 dark:bg-blue-950/50 border-blue-200">
                                              👁️视觉
                                            </Badge>
                                          )}
                                          {template.capabilities.reasoning && (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 bg-purple-50 dark:bg-purple-950/50 border-purple-200">
                                              🧠推理
                                            </Badge>
                                          )}
                                          {template.capabilities.codeGeneration && (
                                            <Badge variant="outline" className="text-[10px] h-4 px-1 bg-green-50 dark:bg-green-950/50 border-green-200">
                                              💻代码
                                            </Badge>
                                          )}
                                        </div>
                                      </div>
                                      {selectedTemplate?.id === template.id && (
                                        <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
                                      <span>{Math.round(template.contextWindow / 1000)}K上下文</span>
                                      <span>输入:{formatCost(template.costPer1kInput)}</span>
                                      <span>输出:{formatCost(template.costPer1kOutput)}</span>
                                    </div>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-8 text-muted-foreground text-sm">
                                  没有找到符合条件的模型
                                </div>
                              )}
                              
                              {templates.length === 0 && !loadingTemplates && (
                                <div className="text-center py-8 text-muted-foreground text-sm">
                                  该提供商暂无可用模板
                                </div>
                              )}
                            </div>
                          </ScrollArea>
                          
                          {selectedTemplate && (
                            <ScrollArea className="border-t max-h-[35vh] shrink-0">
                              <div className="p-3 space-y-3">
                                <div className="space-y-1.5">
                                  <Label className="text-xs">模型名称</Label>
                                  <Input
                                    value={modelName}
                                    onChange={(e) => setModelName(e.target.value)}
                                    placeholder="自定义显示名称（可选）"
                                    className="h-8"
                                  />
                                </div>
                                
                                {selectedTemplate.requiresApiKey && (
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">API Key *</Label>
                                    <div className="relative">
                                      <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                                      <Input
                                        type={showApiKey ? 'text' : 'password'}
                                        value={apiKey}
                                        onChange={(e) => {
                                          setApiKey(e.target.value);
                                          setKeyValidation(null);
                                        }}
                                        onBlur={validateApiKey}
                                        placeholder={selectedTemplate.apiKeyPlaceholder}
                                        className="pl-8 pr-8 h-8 text-xs"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowApiKey(!showApiKey)}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                      >
                                        {showApiKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                                      </button>
                                    </div>
                                    <p className="text-[10px] text-muted-foreground">
                                      {selectedTemplate.apiKeyHelp}
                                    </p>
                                    {keyValidation && (
                                      <p className={`text-[10px] flex items-center gap-1 ${
                                        keyValidation.valid ? 'text-green-600' : 'text-destructive'
                                      }`}>
                                        {keyValidation.valid ? (
                                          <Check className="h-3 w-3" />
                                        ) : (
                                          <AlertCircle className="h-3 w-3" />
                                        )}
                                        {keyValidation.message}
                                      </p>
                                    )}
                                  </div>
                                )}
                                
                                {!selectedTemplate.requiresApiKey && (
                                  <div className="p-2 bg-green-500/10 rounded flex items-center gap-2">
                                    <Check className="h-3 w-3 text-green-600" />
                                    <span className="text-xs text-green-600">
                                      该模型无需 API Key，可直接使用
                                    </span>
                                  </div>
                                )}
                                
                                <div>
                                  <button
                                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() => setShowAdvanced(!showAdvanced)}
                                  >
                                    <ChevronRight className={`h-3 w-3 transition-transform ${showAdvanced ? 'rotate-90' : ''}`} />
                                    高级配置
                                  </button>
                                  
                                  {showAdvanced && (
                                    <div className="mt-2 space-y-3">
                                      <div className="space-y-1.5">
                                        <Label className="text-xs">自定义端点</Label>
                                        <Input
                                          value={customEndpoint}
                                          onChange={(e) => {
                                            setCustomEndpoint(e.target.value);
                                            setPreviewUrl('');
                                            setTestResult(null);
                                          }}
                                          placeholder={selectedTemplate.endpoint.baseUrl}
                                          className="h-8 text-xs"
                                        />
                                      </div>
                                      <div className="space-y-1.5">
                                        <Label className="text-xs">自定义模型名称</Label>
                                        <Input
                                          value={customModelName}
                                          onChange={(e) => setCustomModelName(e.target.value)}
                                          placeholder={selectedTemplate.modelName}
                                          className="h-8 text-xs"
                                        />
                                      </div>

                                      {/* 自定义协议开关：关闭时按协议标准路径自动补全，开启时直接使用填写的地址 */}
                                      <div className="flex items-start justify-between gap-3 p-2 rounded border bg-muted/40">
                                        <div className="flex-1 min-w-0">
                                          <div className="text-xs font-medium">自定义协议</div>
                                          <p className="text-[10px] text-muted-foreground mt-0.5">
                                            {customProtocol
                                              ? '直接使用上方填写的地址发起请求，跳过路径校验与补全'
                                              : `按 ${currentProtocol()} 协议的标准路径自动补全接口地址`}
                                          </p>
                                        </div>
                                        <Switch
                                          checked={customProtocol}
                                          onCheckedChange={(v) => {
                                            setCustomProtocol(v);
                                            setPreviewUrl('');
                                            setTestResult(null);
                                          }}
                                          className="mt-0.5"
                                        />
                                      </div>

                                      {/* 解析后的真实请求地址 */}
                                      <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs"
                                            onClick={fetchPreview}
                                          >
                                            预览请求地址
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-xs"
                                            onClick={testConnection}
                                            disabled={testing}
                                          >
                                            {testing && <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />}
                                            测试连通
                                          </Button>
                                        </div>
                                        {previewUrl && (
                                          <div className="p-2 rounded bg-muted/60 break-all text-[10px] font-mono">
                                            {previewUrl}
                                            {previewBy === 'protocol-path' && (
                                              <span className="ml-1 text-muted-foreground">（已自动补全）</span>
                                            )}
                                            {previewBy === 'custom-protocol' && (
                                              <span className="ml-1 text-muted-foreground">（自定义协议，原样使用）</span>
                                            )}
                                          </div>
                                        )}
                                        {testResult && (
                                          <p className={`text-[10px] flex items-center gap-1 ${
                                            testResult.ok ? 'text-green-600' : 'text-destructive'
                                          }`}>
                                            {testResult.ok ? (
                                              <Check className="h-3 w-3" />
                                            ) : (
                                              <AlertCircle className="h-3 w-3" />
                                            )}
                                            {testResult.message}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </ScrollArea>
                          )}
                          
                          {selectedTemplate && (
                            <div className="p-3 border-t shrink-0">
                              <Button 
                                className="w-full h-8"
                                size="sm"
                                onClick={handleAddModel}
                                disabled={submitting || (selectedTemplate.requiresApiKey && !apiKey)}
                              >
                                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                添加模型
                              </Button>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="flex-1 flex items-center justify-center text-muted-foreground">
                          <div className="text-center">
                            <Cpu className="h-10 w-10 mx-auto mb-3 opacity-50" />
                            <p className="text-sm">请从左侧选择一个提供商</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : models.length === 0 ? (
              <div className="text-center py-8">
                <Cpu className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                <p className="text-muted-foreground mb-4">暂无已配置的模型</p>
                <Button onClick={() => setDialogOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  添加第一个模型
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {models.map((model) => (
                  <div key={model.id} className="flex items-center justify-between p-4 rounded-lg border">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Cpu className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium">{model.name}</h3>
                          <Badge variant="outline" className="text-xs">
                            {model.providerName}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {model.modelName} · 上下文 {Math.round(model.contextWindow / 1000)}K
                          {!model.hasApiKey && model.status !== 'disabled' && (
                            <span className="text-amber-500 ml-2">· 未配置 API Key</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right text-sm">
                        <div>
                          输入: {formatCost(model.costPer1kInput)}/1K
                        </div>
                        <div className="text-muted-foreground">
                          输出: {formatCost(model.costPer1kOutput)}/1K
                        </div>
                      </div>
                      <Badge 
                        variant={model.status === "active" ? "default" : "secondary"}
                        className="cursor-pointer"
                        onClick={() => toggleModelStatus(model.id, model.status)}
                      >
                        {model.status === "active" ? "启用" : model.status === "standby" ? "备用" : "禁用"}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        title={model.hasApiKey ? "更新 API Key" : "配置 API Key"}
                        onClick={() => {
                          setKeyTargetModel({ id: model.id, name: model.name });
                          setKeyDraft('');
                          setKeyDialogOpen(true);
                        }}
                      >
                        <Key className={`h-4 w-4 ${model.hasApiKey ? "text-muted-foreground" : "text-amber-500"}`} />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon"
                        onClick={() => deleteModel(model.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>支持的平台</CardTitle>
            <CardDescription>支持主流 AI 模型和第三方平台</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              {Object.entries(PROVIDER_CATEGORIES).map(([key, category]) => (
                <div key={key} className="space-y-2">
                  <h4 className="font-medium text-sm">{category.name}</h4>
                  <div className="flex flex-wrap gap-1">
                    {category.providers.map((providerId) => {
                      const provider = providers.find(p => p.id === providerId);
                      return provider ? (
                        <Badge key={providerId} variant="secondary" className="text-xs">
                          {provider.name}
                        </Badge>
                      ) : null;
                    })}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={keyDialogOpen} onOpenChange={setKeyDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>配置 API Key</DialogTitle>
            <DialogDescription>
              {keyTargetModel?.name} 保存后将真正调用模型；未配置时对话会退化为本地模板回复。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="model-api-key">API Key</Label>
            <Input
              id="model-api-key"
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="sk-..."
              autoComplete="off"
            />
            <p className="text-xs text-muted-foreground">
              仅保存在服务端，不会回显到页面。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setKeyDialogOpen(false)} disabled={keySaving}>
              取消
            </Button>
            <Button onClick={saveModelApiKey} disabled={keySaving}>
              {keySaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}