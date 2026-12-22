"use client";

import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Sparkles } from "lucide-react";

const roleOptions = [
  "CEO", "CTO", "CFO", "产品经理", "开发工程师", "设计师", 
  "销售经理", "客服", "运营", "财务", "人事"
];

const departmentOptions = [
  "管理层", "技术部", "产品部", "销售部", "客服部", "运营部", "财务部", "人事部"
];

const capabilityOptions = [
  "战略决策", "任务分配", "团队协调", "技术决策", "代码审查", 
  "架构设计", "需求分析", "产品规划", "竞品分析", "前端开发",
  "后端开发", "UI实现", "性能优化", "客户沟通", "报价生成",
  "合同管理", "问题解答", "工单处理", "数据分析", "文档生成"
];

const modelOptions = [
  { value: "doubao-pro-32k", label: "Doubao Pro 32K" },
  { value: "doubao-pro-128k", label: "Doubao Pro 128K" },
  { value: "doubao-lite-32k", label: "Doubao Lite 32K" },
];

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  type: "general" | "specific";
  createdAt: string;
}

export interface AgentFormData {
  name: string;
  role: string;
  department: string;
  parentId: string;
  capabilities: string[];
  knowledgeBase: string;
  description: string;
  systemPrompt: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

interface AgentFormProps {
  formData: AgentFormData;
  onFormDataChange: (data: AgentFormData) => void;
  agents: Array<{ id: string; name: string; role: string }>;
  knowledgeBases: KnowledgeBase[];
  isEdit?: boolean;
  selectedAgentId?: string;
  isGeneratingDescription: boolean;
  isGeneratingSystemPrompt: boolean;
  isGeneratingAll: boolean;
  onGenerateDescription: () => void;
  onGenerateSystemPrompt: () => void;
  onGenerateAll: () => void;
  NO_PARENT_VALUE: string;
  NO_KNOWLEDGE_BASE_VALUE: string;
  isLoadingKnowledgeBases: boolean;
}

export function AgentForm({
  formData,
  onFormDataChange,
  agents,
  knowledgeBases,
  isEdit = false,
  selectedAgentId,
  isGeneratingDescription,
  isGeneratingSystemPrompt,
  isGeneratingAll,
  onGenerateDescription,
  onGenerateSystemPrompt,
  onGenerateAll,
  NO_PARENT_VALUE,
  NO_KNOWLEDGE_BASE_VALUE,
  isLoadingKnowledgeBases,
}: AgentFormProps) {
  const handleFieldChange = <K extends keyof AgentFormData>(
    field: K,
    value: AgentFormData[K]
  ) => {
    onFormDataChange({ ...formData, [field]: value } as AgentFormData);
  };

  const toggleCapability = (capability: string) => {
    const newCapabilities = formData.capabilities.includes(capability)
      ? formData.capabilities.filter(c => c !== capability)
      : [...formData.capabilities, capability];
    onFormDataChange({ ...formData, capabilities: newCapabilities });
  };

  return (
    <ScrollArea className="h-full max-h-[65vh] overflow-y-auto">
      <div className="grid gap-4 py-4 pr-4">
        <div className="grid gap-2">
          <Label htmlFor="name">名称 <span className="text-destructive">*</span></Label>
          <Input
            id="name"
            placeholder="输入智能体名称"
            value={formData.name}
            onChange={(e) => handleFieldChange("name", e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="role">角色 <span className="text-destructive">*</span></Label>
            <Select
              value={formData.role}
              onValueChange={(value) => handleFieldChange("role", value)}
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
              onValueChange={(value) => handleFieldChange("department", value)}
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
            onValueChange={(value) => handleFieldChange("parentId", value)}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择上级（可选）" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_PARENT_VALUE}>无上级</SelectItem>
              {agents
                .filter((a) => isEdit ? a.id !== selectedAgentId : true)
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
            onClick={onGenerateAll}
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
              onClick={onGenerateDescription}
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
            onChange={(e) => handleFieldChange("description", e.target.value)}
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
            onValueChange={(value) => handleFieldChange("knowledgeBase", value)}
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
                  onClick={onGenerateSystemPrompt}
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
                onChange={(e) => handleFieldChange("systemPrompt", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="model">模型</Label>
                <Select
                  value={formData.model}
                  onValueChange={(value) => handleFieldChange("model", value)}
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
                  step="0.1"
                  min="0"
                  max="2"
                  value={formData.temperature}
                  onChange={(e) => handleFieldChange("temperature", parseFloat(e.target.value))}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="maxTokens">最大Token数</Label>
                <Input
                  id="maxTokens"
                  type="number"
                  value={formData.maxTokens}
                  onChange={(e) => handleFieldChange("maxTokens", parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
}