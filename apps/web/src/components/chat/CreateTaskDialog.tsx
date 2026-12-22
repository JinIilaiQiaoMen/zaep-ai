"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Sparkles, Bot, Wand2, ListTodo } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Agent } from "./types";

interface CreateTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedAgent?: Agent | null;
  agents: Agent[];
  initialMessage?: string;
}

type TaskPriority = "urgent" | "high" | "medium" | "low";

const PRIORITY_OPTIONS: Array<{
  value: TaskPriority;
  label: string;
  color: string;
  description: string;
}> = [
  { value: "urgent", label: "紧急", color: "bg-red-500", description: "需立即处理" },
  { value: "high", label: "高", color: "bg-orange-500", description: "今日内完成" },
  { value: "medium", label: "中", color: "bg-blue-500", description: "本周内完成" },
  { value: "low", label: "低", color: "bg-gray-500", description: "有空时处理" },
];

// 常见任务模板（用于快速创建）
const TASK_TEMPLATES = [
  {
    icon: "📰",
    title: "AI行业热点新闻每日采集",
    description: "每天收集搜索今日AI行业的热点新闻，覆盖：1.重要产品发布或功能更新（如OpenAI、Google、Anthropic等公司动态）2.融资事件与行业并购3.技术突破或重要论文发布4.行业标准与规范动态（如AI安全框架、数据治理标准的进展）",
    priority: "high" as TaskPriority,
  },
  {
    icon: "📊",
    title: "周报生成",
    description: "收集本周的客户沟通记录、订单数据和团队协作情况，生成结构化周报，包含：1.本周关键成果 2.数据指标分析 3.客户反馈 4.下周计划",
    priority: "medium" as TaskPriority,
  },
  {
    icon: "🔍",
    title: "竞品分析报告",
    description: "分析主要竞争对手的产品功能、定价策略、市场表现和最新动态，输出竞品分析报告，包含：1.竞品概览 2.功能对比 3.优劣势分析 4.应对建议",
    priority: "medium" as TaskPriority,
  },
];

export function CreateTaskDialog({
  open,
  onOpenChange,
  selectedAgent,
  agents,
  initialMessage = "",
}: CreateTaskDialogProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assignedAgentId, setAssignedAgentId] = useState<string>(
    selectedAgent?.id || ""
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);

  useEffect(() => {
    if (open) {
      if (initialMessage && !title) {
        setTitle(initialMessage.slice(0, 60));
        setDescription(initialMessage);
      }
      if (selectedAgent) {
        setAssignedAgentId(selectedAgent.id);
      }
    }
  }, [open, initialMessage, selectedAgent]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    if (!title.trim()) {
      toast.error("请输入任务标题");
      return;
    }
    if (!description.trim()) {
      toast.error("请输入任务描述");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          priority,
          assignedAgentId: assignedAgentId || undefined,
          status: assignedAgentId ? "assigned" : "pending",
          createdBy: "chat-center",
          metadata: {
            source: "chat-center",
            sourceAgent: selectedAgent?.id,
            autoExecute: autoExecute,
            createdAt: new Date().toISOString(),
          },
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || data.details || "创建失败");
      }

      const data = await response.json();
      const taskId = data.data?.id;

      toast.success("任务创建成功", {
        description: autoExecute ? "正在启动任务执行..." : "",
      });

      if (autoExecute && taskId) {
        try {
          const executeResponse = await fetch(`/api/tasks/${taskId}/auto-execute`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customHeaders: {},
            }),
          });
          
          if (!executeResponse.ok) {
            const executeData = await executeResponse.json().catch(() => ({}));
            console.warn("[CreateTask] 启动执行失败:", executeData);
            toast.warning("任务创建成功，但启动执行失败，请手动触发", {
              description: executeData.error || "未知错误",
            });
          }
        } catch (executeError) {
          console.warn("[CreateTask] 启动执行异常:", executeError);
          toast.warning("任务创建成功，但启动执行失败，请手动触发");
        }
        
        setTimeout(() => {
          onOpenChange(false);
          router.push(`/agent-console/tasks?taskId=${taskId}`);
        }, 800);
      } else {
        onOpenChange(false);
        setTitle("");
        setDescription("");
        setPriority("medium");
        setAutoExecute(true);
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "未知错误";
      toast.error("任务创建失败", { description: errMsg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTemplate = (template: typeof TASK_TEMPLATES[0]) => {
    setTitle(template.title);
    setDescription(template.description);
    setPriority(template.priority);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ListTodo className="h-5 w-5 text-primary" />
            创建自动化任务
          </DialogTitle>
          <DialogDescription>
            将对话需求转化为自动化任务，智能体团队将按照设计文档规范异步执行
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 任务模板 */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">快速模板</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {TASK_TEMPLATES.map((template, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleTemplate(template)}
                  className="flex items-start gap-2 p-2 text-left border rounded-md hover:border-primary/50 hover:bg-primary/5 transition-colors"
                >
                  <span className="text-lg flex-shrink-0">{template.icon}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{template.title}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 任务标题 */}
          <div className="space-y-2">
            <Label htmlFor="task-title">任务标题 *</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：AI行业热点新闻每日采集"
              maxLength={100}
              required
            />
          </div>

          {/* 任务描述 */}
          <div className="space-y-2">
            <Label htmlFor="task-description">任务描述 *</Label>
            <Textarea
              id="task-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="详细描述任务目标、要求和预期成果..."
              className="min-h-[120px] resize-none"
              maxLength={2000}
              required
            />
            <p className="text-xs text-muted-foreground">
              {description.length} / 2000
            </p>
          </div>

          {/* 优先级与负责人 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>优先级</Label>
              <div className="grid grid-cols-4 gap-1.5">
                {PRIORITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPriority(opt.value)}
                    className={cn(
                      "flex flex-col items-center gap-1 p-2 rounded-md border text-xs transition-all",
                      priority === opt.value
                        ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                        : "border-border hover:border-primary/40 hover:bg-muted/50"
                    )}
                  >
                    <div className={cn("w-2 h-2 rounded-full", opt.color)} />
                    <span className="font-medium">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="task-agent">负责人智能体</Label>
              <Select
                value={assignedAgentId || "auto"}
                onValueChange={(value) => setAssignedAgentId(value === "auto" ? "" : value)}
              >
                <SelectTrigger id="task-agent">
                  <SelectValue placeholder="自动分配" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    <div className="flex items-center gap-2">
                      <Wand2 className="h-3.5 w-3.5 text-primary" />
                      <span>自动分配（推荐）</span>
                    </div>
                  </SelectItem>
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.id}>
                      <div className="flex items-center gap-2">
                        <Bot className="h-3.5 w-3.5" />
                        <span>{agent.name}</span>
                        <span className="text-xs text-muted-foreground">· {agent.role}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* 高级选项 */}
          <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
            <div className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p className="text-sm font-medium">异步执行模式</p>
                <p className="text-xs text-muted-foreground">
                  任务将在后台异步执行，支持实时进度推送、30分钟超时检测和自动重试
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer pl-6">
              <input
                type="checkbox"
                checked={autoExecute}
                onChange={(e) => setAutoExecute(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-xs">创建后立即开始执行</span>
            </label>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !title.trim() || !description.trim()}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  创建中...
                </>
              ) : (
                <>
                  <ListTodo className="h-4 w-4 mr-2" />
                  创建任务
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
