"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Users,
  Sparkles,
  Cpu,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Bot,
  Brain,
  Hammer,
  Zap,
  CheckCheck,
  ListTodo,
  FileText,
  Package,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CollaborationData, CollaborationTask } from "./types";

interface CollaborationMessageProps {
  collaboration: CollaborationData;
  isStreaming?: boolean;
}

const statusConfig = {
  analyzing: { label: "分析中", color: "text-blue-600", bgColor: "bg-blue-50", borderColor: "border-blue-200", iconBg: "bg-blue-100" },
  planning: { label: "规划中", color: "text-amber-600", bgColor: "bg-amber-50", borderColor: "border-amber-200", iconBg: "bg-amber-100" },
  executing: { label: "执行中", color: "text-sky-600", bgColor: "bg-sky-50", borderColor: "border-sky-200", iconBg: "bg-sky-100" },
  reviewing: { label: "评审中", color: "text-violet-600", bgColor: "bg-violet-50", borderColor: "border-violet-200", iconBg: "bg-violet-100" },
  completed: { label: "已完成", color: "text-emerald-600", bgColor: "bg-emerald-50", borderColor: "border-emerald-200", iconBg: "bg-emerald-100" },
  error: { label: "出错", color: "text-rose-600", bgColor: "bg-rose-50", borderColor: "border-rose-200", iconBg: "bg-rose-100" },
};

const modeConfig = {
  simple: { label: "简单模式", description: "快速回答", icon: Sparkles, color: "text-emerald-600", bgColor: "bg-emerald-50", borderColor: "border-emerald-200" },
  medium: { label: "专业模式", description: "单智能体处理", icon: Cpu, color: "text-blue-600", bgColor: "bg-blue-50", borderColor: "border-blue-200" },
  complex: { label: "协作模式", description: "多智能体协作", icon: Users, color: "text-violet-600", bgColor: "bg-violet-50", borderColor: "border-violet-200" },
};

const taskStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  pending: { label: "等待中", color: "text-muted-foreground", bgColor: "bg-muted/50" },
  in_progress: { label: "进行中", color: "text-sky-600", bgColor: "bg-sky-100" },
  running: { label: "进行中", color: "text-sky-600", bgColor: "bg-sky-100" },
  completed: { label: "已完成", color: "text-emerald-600", bgColor: "bg-emerald-100" },
  failed: { label: "失败", color: "text-rose-600", bgColor: "bg-rose-100" },
  error: { label: "出错", color: "text-rose-600", bgColor: "bg-rose-100" },
};

function StatusIcon({ status, size = 16 }: { status: string; size?: number }) {
  const iconClass = `h-${size / 4} w-${size / 4}`;
  switch (status) {
    case "analyzing":
    case "planning":
    case "executing":
      return <Loader2 className={`${iconClass} animate-spin`} />;
    case "reviewing":
      return <Brain className={iconClass} />;
    case "completed":
      return <CheckCircle2 className={iconClass} />;
    case "error":
      return <XCircle className={iconClass} />;
    default:
      return <Clock className={iconClass} />;
  }
}

function SimpleModeContent({ data }: { data: CollaborationData }) {
  const status = statusConfig[data.status];

  return (
    <div className="space-y-3">
      {data.status === "completed" && data.result ? (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-2 mb-2">
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-medium text-emerald-700">回答完成</span>
          </div>
          <p className="text-sm text-emerald-800/80 whitespace-pre-wrap leading-relaxed">
            {data.result}
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-card/50 border border-border/50">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", status.iconBg)}>
            <div className={status.color}>
              <StatusIcon status={data.status} />
            </div>
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground/90">{status.label}</p>
            <p className="text-xs text-muted-foreground">正在生成回答...</p>
          </div>
          <div className="flex gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-primary/50 animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
          </div>
        </div>
      )}
    </div>
  );
}

function MediumModeContent({ data }: { data: CollaborationData }) {
  const status = statusConfig[data.status];
  const team = data.team || [];
  const primaryAgent = team[0];
  const events = data.events || [];
  const thoughtEvents = events.filter(e => e.type === "thought" || e.type === "thinking");
  const toolEvents = events.filter(e => e.type === "tool_call" || e.type === "tool_result");

  return (
    <div className="space-y-3">
      {primaryAgent && (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-card/50 border border-border/50">
          <Avatar className="h-9 w-9 rounded-lg">
            <AvatarFallback className="text-xs font-medium rounded-lg bg-gradient-to-br from-blue-100 to-blue-50 text-blue-600">
              <Bot className="h-4 w-4" />
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground/90 truncate">{primaryAgent.name}</p>
            <p className="text-xs text-muted-foreground truncate">{primaryAgent.role}</p>
          </div>
          <Badge variant="secondary" className={cn("text-xs", status.bgColor, status.color, "border-0")}>
            {status.label}
          </Badge>
        </div>
      )}

      {thoughtEvents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 px-1">
            <Brain className="w-3.5 h-3.5 text-blue-500" />
            <span className="text-xs font-medium text-foreground/70">思考过程</span>
          </div>
          <div className="space-y-1.5">
            {thoughtEvents.slice(-3).map((event, idx) => (
              <div key={idx} className="text-xs text-foreground/60 bg-blue-50/50 rounded-lg px-3 py-2 border border-blue-100">
                {typeof event.data === "string" ? event.data : event.data?.content || event.data?.message || ""}
              </div>
            ))}
          </div>
        </div>
      )}

      {toolEvents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 px-1">
            <Hammer className="w-3.5 h-3.5 text-orange-500" />
            <span className="text-xs font-medium text-foreground/70">工具调用</span>
            <Badge variant="secondary" className="text-[10px] h-5">{toolEvents.length}</Badge>
          </div>
          <div className="space-y-1.5">
            {toolEvents.slice(-3).map((event, idx) => (
              <div key={idx} className="text-xs bg-orange-50/50 rounded-lg px-3 py-2 border border-orange-100">
                <span className="font-medium text-orange-700">
                  {event.data?.tool || event.type}
                </span>
                {event.type === "tool_result" && (
                  <CheckCircle2 className="w-3 h-3 inline ml-1.5 text-emerald-500" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {data.status === "completed" && data.result && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-2 mb-2">
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-medium text-emerald-700">处理完成</span>
          </div>
          <p className="text-sm text-emerald-800/80 whitespace-pre-wrap leading-relaxed">
            {data.result}
          </p>
        </div>
      )}
    </div>
  );
}

function TaskStatusIcon({ status }: { status: string }) {
  const cfg = taskStatusConfig[status] || taskStatusConfig.pending;
  if (status === "completed") return <CheckCircle2 className={cn("w-3 h-3", cfg.color)} />;
  if (status === "in_progress" || status === "running") return <Loader2 className={cn("w-3 h-3 animate-spin", cfg.color)} />;
  if (status === "failed" || status === "error") return <XCircle className={cn("w-3 h-3", cfg.color)} />;
  return <Clock className={cn("w-3 h-3", cfg.color)} />;
}

function TaskDetailItem({ task }: { task: CollaborationTask }) {
  const [expanded, setExpanded] = useState(false);
  const taskStatus = taskStatusConfig[task.status] || taskStatusConfig.pending;
  const hasDetails = !!(task.description || task.subTasks?.length || task.deliverables?.length);

  return (
    <div
      className={cn(
        "rounded-lg border overflow-hidden transition-all",
        taskStatus.bgColor,
        taskStatus.color.replace('text-', 'border-').replace('600', '200')
      )}
    >
      {/* 任务标题行 - 可点击展开 */}
      <button
        className="w-full flex items-center gap-2 p-2.5 text-left hover:bg-white/40 transition-colors"
        onClick={() => hasDetails && setExpanded(!expanded)}
      >
        <div className={cn("w-5 h-5 rounded flex items-center justify-center flex-shrink-0", taskStatus.bgColor)}>
          <TaskStatusIcon status={task.status} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium truncate">{task.title}</span>
            <Badge variant="secondary" className="text-[10px] h-4 px-1.5 border-0">
              {task.role}
            </Badge>
          </div>
          {/* 进度条 */}
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 h-1 bg-white/60 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  task.status === "completed" ? "bg-emerald-500" : "bg-sky-500"
                )}
                style={{ width: `${task.progress}%` }}
              />
            </div>
            <span className="text-[10px] font-medium flex-shrink-0 w-7 text-right">{task.progress}%</span>
          </div>
        </div>
        {hasDetails && (
          <ChevronRight
            className={cn(
              "h-3.5 w-3.5 text-muted-foreground flex-shrink-0 transition-transform duration-200",
              expanded && "rotate-90"
            )}
          />
        )}
      </button>

      {/* 展开的任务详情 */}
      {expanded && hasDetails && (
        <div className="border-t bg-white/40 px-3 py-3 space-y-3">
          {/* 任务描述 */}
          {task.description && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground/70">
                <Info className="w-3 h-3" />
                任务描述
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed pl-4">
                {task.description}
              </p>
            </div>
          )}

          {/* 子任务列表 */}
          {task.subTasks && task.subTasks.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground/70">
                <ListTodo className="w-3 h-3" />
                子任务 ({task.subTasks.filter(s => s.status === "completed").length}/{task.subTasks.length})
              </div>
              <div className="space-y-1 pl-4">
                {task.subTasks.map((sub, idx) => {
                  const subCfg = taskStatusConfig[sub.status] || taskStatusConfig.pending;
                  return (
                    <div key={sub.id || idx} className="flex items-center gap-2">
                      <div className={cn("w-3.5 h-3.5 rounded flex items-center justify-center flex-shrink-0", subCfg.bgColor)}>
                        <TaskStatusIcon status={sub.status} />
                      </div>
                      <span className="text-[11px] flex-1 truncate">{sub.title}</span>
                      {sub.progress > 0 && (
                        <span className="text-[10px] text-muted-foreground flex-shrink-0">{sub.progress}%</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 交付物列表 */}
          {task.deliverables && task.deliverables.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground/70">
                <Package className="w-3 h-3" />
                交付物 ({task.deliverables.length})
              </div>
              <div className="space-y-1 pl-4">
                {task.deliverables.map((del) => (
                  <div key={del.id} className="flex items-center gap-2">
                    <FileText className="w-3 h-3 text-primary flex-shrink-0" />
                    <span className="text-[11px] flex-1 truncate">{del.name}</span>
                    {del.size && (
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">{del.size}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ComplexModeContent({ data }: { data: CollaborationData }) {
  const tasks = data.tasks || [];
  const team = data.team || [];

  const completedTasks = tasks.filter(t => t.status === "completed").length;
  const totalTasks = tasks.length;

  return (
    <div className="space-y-3">
      {team.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {team.slice(0, 5).map((member, idx) => (
            <div
              key={member.id || idx}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-violet-50 border border-violet-200"
            >
              <Avatar className="h-5 w-5 rounded">
                <AvatarFallback className="text-[9px] font-medium rounded bg-violet-100 text-violet-700">
                  {member.name?.[0] || "A"}
                </AvatarFallback>
              </Avatar>
              <span className="text-[11px] font-medium text-violet-700">{member.name}</span>
            </div>
          ))}
          {team.length > 5 && (
            <Badge variant="secondary" className="text-[10px]">
              +{team.length - 5}
            </Badge>
          )}
        </div>
      )}

      {tasks.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-violet-500" />
              <span className="text-xs font-medium text-foreground/70">任务进度</span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {completedTasks}/{totalTasks}
            </span>
          </div>
          <div className="space-y-1.5">
            {tasks.map((task) => (
              <TaskDetailItem key={task.id} task={task} />
            ))}
          </div>
        </div>
      )}

      {data.status === "completed" && data.result && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-2 mb-2">
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-medium text-emerald-700">协作完成</span>
          </div>
          <p className="text-sm text-emerald-800/80 whitespace-pre-wrap leading-relaxed">
            {data.result}
          </p>
        </div>
      )}
    </div>
  );
}

export function CollaborationMessage({
  collaboration,
  isStreaming = false,
}: CollaborationMessageProps) {
  const [expanded, setExpanded] = useState(true);
  const mode = modeConfig[collaboration.mode];
  const status = statusConfig[collaboration.status];
  const ModeIcon = mode.icon;

  const renderContent = () => {
    switch (collaboration.mode) {
      case "simple":
        return <SimpleModeContent data={collaboration} />;
      case "medium":
        return <MediumModeContent data={collaboration} />;
      case "complex":
        return <ComplexModeContent data={collaboration} />;
      default:
        return null;
    }
  };

  return (
    <div className={cn(
      "w-full rounded-xl border overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)]",
      mode.bgColor,
      mode.borderColor
    )}>
      <button
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-white/30 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
            "bg-white/60",
            mode.color
          )}>
            <ModeIcon className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold text-foreground/90 truncate flex items-center gap-2">
              {mode.label}
              <Badge variant="secondary" className={cn(
                "text-[10px] h-5 font-medium",
                status.bgColor,
                status.color,
                "border-0"
              )}>
                {status.label}
              </Badge>
            </p>
            <p className="text-[11px] text-muted-foreground">
              {mode.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-2 min-w-[90px]">
            <div className="w-[70px] h-1.5 bg-white/50 rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  collaboration.status === "completed"
                    ? "bg-emerald-500"
                    : "bg-gradient-to-r from-sky-500 to-primary"
                )}
                style={{ width: `${collaboration.progress}%` }}
              />
            </div>
            <span className="text-[10px] font-medium text-muted-foreground w-5 text-right">
              {collaboration.progress}%
            </span>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          )}
        </div>
      </button>

      {expanded && (
        <div className={cn(
          "border-t",
          mode.borderColor
        )}>
          <div className="px-3.5 py-3 sm:hidden">
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-white/50 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    collaboration.status === "completed"
                      ? "bg-emerald-500"
                      : "bg-gradient-to-r from-sky-500 to-primary"
                  )}
                  style={{ width: `${collaboration.progress}%` }}
                />
              </div>
              <span className="text-[10px] font-medium text-muted-foreground w-5 text-right">
                {collaboration.progress}%
              </span>
            </div>
          </div>

          <div className="px-3.5 pb-3.5">
            {renderContent()}
          </div>

          <div className={cn(
            "px-3.5 py-2 border-t",
            mode.borderColor,
            "bg-white/30"
          )}>
            <div className="flex items-center justify-between">
              <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                {isStreaming && collaboration.status !== "completed" && collaboration.status !== "error" ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                    <span>{status.label}中...</span>
                  </>
                ) : collaboration.status === "completed" ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    <span className="text-emerald-600">协作已完成</span>
                  </>
                ) : collaboration.status === "error" ? (
                  <>
                    <XCircle className="h-3 w-3 text-rose-500" />
                    <span className="text-rose-600">协作出错</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" />
                    <span>{status.label}</span>
                  </>
                )}
              </p>
              {collaboration.sessionId && (
                <p className="text-[10px] text-muted-foreground/70 font-mono">
                  #{collaboration.sessionId.slice(0, 8)}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CollaborationMessage;
