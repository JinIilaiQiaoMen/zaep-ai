"use client";

import { useState, useMemo } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import {
  ChevronDown,
  ChevronUp,
  Users,
  Layers,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  RotateCcw,
  Eye,
  Loader2,
  Bot,
  GitBranch,
  CheckCheck,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface CollaborationEvent {
  type: string;
  data: any;
  timestamp: number;
}

export interface SubTaskInfo {
  id: string;
  title: string;
  agentName?: string;
  agentRole?: string;
  status: "pending" | "running" | "review" | "completed" | "failed";
  progress?: number;
  depends_on?: string[];
}

interface CollaborationProgressProps {
  events: CollaborationEvent[];
  isStreaming?: boolean;
  onExpand?: () => void;
  defaultExpanded?: boolean;
}

const statusConfig = {
  pending: {
    label: "等待中",
    bgColor: "bg-muted",
    textColor: "text-muted-foreground",
    borderColor: "border-border/50",
    iconBg: "bg-muted/50",
    iconColor: "text-muted-foreground",
  },
  running: {
    label: "执行中",
    bgColor: "bg-sky-50",
    textColor: "text-sky-700",
    borderColor: "border-sky-200",
    iconBg: "bg-sky-100",
    iconColor: "text-sky-600",
  },
  review: {
    label: "评审中",
    bgColor: "bg-amber-50",
    textColor: "text-amber-700",
    borderColor: "border-amber-200",
    iconBg: "bg-amber-100",
    iconColor: "text-amber-600",
  },
  completed: {
    label: "已完成",
    bgColor: "bg-emerald-50",
    textColor: "text-emerald-700",
    borderColor: "border-emerald-200",
    iconBg: "bg-emerald-100",
    iconColor: "text-emerald-600",
  },
  failed: {
    label: "失败",
    bgColor: "bg-rose-50",
    textColor: "text-rose-700",
    borderColor: "border-rose-200",
    iconBg: "bg-rose-100",
    iconColor: "text-rose-600",
  },
};

function getStatusIcon(status: SubTaskInfo["status"], size: number = 16) {
  const iconClass = `h-${size / 4} w-${size / 4}`;
  switch (status) {
    case "pending":
      return <Clock className={iconClass} />;
    case "running":
      return <Loader2 className={`${iconClass} animate-spin`} />;
    case "review":
      return <Eye className={iconClass} />;
    case "completed":
      return <CheckCircle2 className={iconClass} />;
    case "failed":
      return <XCircle className={iconClass} />;
  }
}

function AgentAvatar({ name, role }: { name?: string; role?: string }) {
  const initials = name
    ? name
        .split(/\s+/)
        .map((s) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "AI";

  return (
    <div className="flex items-center gap-2">
      <Avatar className="h-7 w-7 rounded-lg border border-border/40">
        <AvatarFallback className="text-xs font-medium rounded-lg bg-gradient-to-br from-primary/15 to-primary/5 text-primary">
          {initials || <Bot className="h-3.5 w-3.5" />}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        {name && (
          <p className="text-sm font-medium text-foreground/90 truncate">
            {name}
          </p>
        )}
        {role && (
          <p className="text-[11px] text-muted-foreground truncate">{role}</p>
        )}
      </div>
    </div>
  );
}

function SubTaskCard({
  task,
  isLast,
  isActive,
}: {
  task: SubTaskInfo;
  isLast: boolean;
  isActive: boolean;
}) {
  const config = statusConfig[task.status];

  return (
    <div className="relative">
      {!isLast && (
        <div
          className={cn(
            "absolute left-4 top-10 bottom-0 w-px -ml-px",
            task.status === "completed"
              ? "bg-emerald-200"
              : task.status === "running"
                ? "bg-sky-200"
                : "bg-border/40"
          )}
        />
      )}

      <div
        className={cn(
          "relative ml-0 rounded-xl border overflow-hidden transition-all duration-300",
          config.borderColor,
          config.bgColor,
          isActive ? "ring-2 ring-sky-400/30 ring-offset-1" : ""
        )}
      >
        <div className="flex items-start gap-3 p-3">
          <div
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
              config.iconBg
            )}
          >
            <div className={config.iconColor}>
              {getStatusIcon(task.status, 16)}
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-medium text-foreground/90 leading-snug">
                  {task.title}
                </h4>
                {(task.agentName || task.agentRole) && (
                  <div className="mt-1.5">
                    <AgentAvatar name={task.agentName} role={task.agentRole} />
                  </div>
                )}
              </div>
              <span
                className={cn(
                  "text-[11px] font-medium px-2 py-0.5 rounded-full flex-shrink-0",
                  config.bgColor,
                  config.textColor,
                  "border",
                  config.borderColor
                )}
              >
                {config.label}
              </span>
            </div>

            {task.progress !== undefined && task.status === "running" && (
              <div className="mt-2.5">
                <Progress value={task.progress} className="h-1.5" />
                <p className="text-[11px] text-muted-foreground mt-1">
                  {task.progress}%
                </p>
              </div>
            )}

            {task.depends_on && task.depends_on.length > 0 && (
              <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground/70">
                <GitBranch className="h-3 w-3" />
                <span>依赖 {task.depends_on.length} 个子任务</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamDisplay({
  agents,
}: {
  agents: { name: string; role: string; avatar?: string }[];
}) {
  if (!agents || agents.length === 0) return null;

  return (
    <div className="mb-4 p-3 rounded-xl border border-border/50 bg-card/50">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-lg bg-violet-100 flex items-center justify-center">
          <Users className="h-3.5 w-3.5 text-violet-600" />
        </div>
        <div>
          <p className="text-sm font-medium text-foreground/90">协作团队</p>
          <p className="text-[11px] text-muted-foreground">
            共 {agents.length} 位智能体
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {agents.map((agent, idx) => (
          <div
            key={idx}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-muted/40 border border-border/30"
          >
            <Avatar className="h-6 w-6 rounded-md">
              <AvatarFallback className="text-[10px] font-medium rounded-md bg-gradient-to-br from-violet-100 to-violet-50 text-violet-600">
                {agent.name
                  .split(/\s+/)
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground/85 truncate max-w-[120px]">
                {agent.name}
              </p>
              <p className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                {agent.role}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultCard({ result }: { result: any }) {
  if (!result) return null;

  const summary =
    typeof result === "string"
      ? result
      : result.summary || result.output || JSON.stringify(result, null, 2);

  return (
    <div className="mt-4 p-4 rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-50/50">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center">
          <CheckCheck className="h-5 w-5 text-emerald-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-emerald-800">协作完成</p>
          <p className="text-[11px] text-emerald-600">所有任务已完成</p>
        </div>
      </div>
      <div className="text-sm text-emerald-800/80 leading-relaxed bg-white/60 rounded-lg p-3 border border-emerald-100">
        {typeof summary === "string" ? (
          <p className="whitespace-pre-wrap">{summary}</p>
        ) : (
          <pre className="text-xs font-mono overflow-x-auto">
            {JSON.stringify(summary, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export default function CollaborationProgress({
  events,
  isStreaming = false,
  onExpand,
  defaultExpanded = true,
}: CollaborationProgressProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const {
    taskTitle,
    taskDescription,
    subtasks,
    team,
    currentPhase,
    overallProgress,
    isComplete,
    result,
    isDecomposing,
    isReviewing,
    isIterating,
    isSummarizing,
  } = useMemo(() => {
    let taskTitle = "协作任务";
    let taskDescription = "";
    let subtasks: SubTaskInfo[] = [];
    let team: { name: string; role: string }[] = [];
    let currentPhase = "准备中";
    let overallProgress = 0;
    let isComplete = false;
    let result: any = null;
    let isDecomposing = false;
    let isReviewing = false;
    let isIterating = false;
    let isSummarizing = false;

    for (const event of events) {
      switch (event.type) {
        case "collaboration_started":
          taskTitle = event.data?.title || "协作任务";
          taskDescription = event.data?.description || "";
          currentPhase = "协作开始";
          break;

        case "decomposition_started":
          isDecomposing = true;
          currentPhase = "任务拆解中...";
          break;

        case "decomposition_complete":
          isDecomposing = false;
          subtasks = (event.data?.subtasks || []).map((st: any) => ({
            id: st.id,
            title: st.title,
            agentName: st.agentName,
            agentRole: st.agentRole,
            status: "pending" as const,
            progress: 0,
            depends_on: st.depends_on || [],
          }));
          currentPhase = "拆解完成，组建团队中...";
          break;

        case "team_formed":
          team = event.data?.agents || [];
          currentPhase = "团队组建完成";
          break;

        case "subtask_started":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? { ...st, status: "running" as const, progress: 0 }
              : st
          );
          const startedTask = subtasks.find((st) => st.id === event.data?.id);
          if (startedTask) {
            currentPhase = `正在执行: ${startedTask.title}`;
          }
          break;

        case "subtask_progress":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? {
                  ...st,
                  status: "running" as const,
                  progress: event.data?.progress ?? st.progress,
                }
              : st
          );
          break;

        case "subtask_completed":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? { ...st, status: "completed" as const, progress: 100 }
              : st
          );
          break;

        case "review_started":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? { ...st, status: "review" as const }
              : st
          );
          isReviewing = true;
          const reviewTask = subtasks.find((st) => st.id === event.data?.id);
          currentPhase = reviewTask
            ? `评审中: ${reviewTask.title}`
            : "评审中...";
          break;

        case "review_passed":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? { ...st, status: "completed" as const, progress: 100 }
              : st
          );
          isReviewing = false;
          break;

        case "review_failed":
          subtasks = subtasks.map((st) =>
            st.id === event.data?.id
              ? { ...st, status: "failed" as const }
              : st
          );
          isReviewing = false;
          break;

        case "iteration_started":
          isIterating = true;
          currentPhase = "迭代重做中...";
          if (event.data?.subtasks) {
            subtasks = event.data.subtasks.map((st: any) => ({
              id: st.id,
              title: st.title,
              agentName: st.agentName,
              agentRole: st.agentRole,
              status: "pending" as const,
              progress: 0,
              depends_on: st.depends_on || [],
            }));
          }
          break;

        case "summary_started":
          isSummarizing = true;
          currentPhase = "汇总结果中...";
          break;

        case "collaboration_complete":
          isComplete = true;
          isSummarizing = false;
          result = event.data?.result;
          currentPhase = "协作完成";
          subtasks = subtasks.map((st) =>
            st.status !== "failed" && st.status !== "completed"
              ? { ...st, status: "completed" as const, progress: 100 }
              : st
          );
          break;
      }
    }

    if (subtasks.length > 0) {
      const completedCount = subtasks.filter(
        (st) => st.status === "completed"
      ).length;
      const runningCount = subtasks.filter(
        (st) => st.status === "running"
      ).length;
      const reviewCount = subtasks.filter(
        (st) => st.status === "review"
      ).length;

      if (isComplete) {
        overallProgress = 100;
      } else if (runningCount > 0 || reviewCount > 0) {
        const totalProgress = subtasks.reduce((acc, st) => {
          if (st.status === "completed") return acc + 100;
          if (st.status === "review") return acc + 90;
          if (st.status === "running") return acc + (st.progress || 50);
          return acc;
        }, 0);
        overallProgress = Math.round(totalProgress / subtasks.length);
      } else if (completedCount > 0) {
        overallProgress = Math.round(
          (completedCount / subtasks.length) * 100
        );
      }
    } else if (isDecomposing) {
      overallProgress = 10;
    } else if (events.length > 0) {
      overallProgress = 5;
    }

    return {
      taskTitle,
      taskDescription,
      subtasks,
      team,
      currentPhase,
      overallProgress,
      isComplete,
      result,
      isDecomposing,
      isReviewing,
      isIterating,
      isSummarizing,
    };
  }, [events]);

  const activeSubtaskId = useMemo(() => {
    const running = subtasks.find((st) => st.status === "running");
    if (running) return running.id;
    const review = subtasks.find((st) => st.status === "review");
    if (review) return review.id;
    return null;
  }, [subtasks]);

  const handleToggleExpand = () => {
    const newExpanded = !expanded;
    setExpanded(newExpanded);
    if (newExpanded && onExpand) {
      onExpand();
    }
  };

  return (
    <div className="w-full rounded-xl border border-border/60 bg-card overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)]">
      <button
        className="w-full flex items-center justify-between gap-2 px-4 py-3 hover:bg-muted/20 transition-colors"
        onClick={handleToggleExpand}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0",
              isComplete
                ? "bg-gradient-to-br from-emerald-100 to-emerald-50"
                : isStreaming
                  ? "bg-gradient-to-br from-sky-100 to-sky-50"
                  : "bg-gradient-to-br from-primary/15 to-primary/5"
            )}
          >
            {isComplete ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : isStreaming ? (
              <Loader2 className="h-5 w-5 text-sky-600 animate-spin" />
            ) : (
              <Users className="h-5 w-5 text-primary" />
            )}
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold text-foreground/90 truncate">
              {taskTitle}
            </p>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
              {isStreaming && !isComplete && (
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                  {currentPhase}
                </span>
              )}
              {!isStreaming && !isComplete && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {currentPhase}
                </span>
              )}
              {isComplete && (
                <span className="flex items-center gap-1 text-emerald-600">
                  <CheckCheck className="h-3 w-3" />
                  协作完成
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 min-w-[100px]">
            <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  isComplete
                    ? "bg-emerald-500"
                    : "bg-gradient-to-r from-sky-500 to-primary"
                )}
                style={{ width: `${overallProgress}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-muted-foreground w-8 text-right">
              {overallProgress}%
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
        <div className="border-t border-border/50">
          <div className="px-4 py-3 sm:hidden">
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    isComplete
                      ? "bg-emerald-500"
                      : "bg-gradient-to-r from-sky-500 to-primary"
                  )}
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-muted-foreground w-8 text-right">
                {overallProgress}%
              </span>
            </div>
          </div>

          {taskDescription && (
            <div className="px-4 pb-3">
              <p className="text-sm text-foreground/70 leading-relaxed bg-muted/30 rounded-lg p-3 border border-border/30">
                {taskDescription}
              </p>
            </div>
          )}

          <div className="px-4 pb-4 space-y-3">
            {team.length > 0 && <TeamDisplay agents={team} />}

            {isDecomposing && (
              <div className="flex items-center gap-3 p-4 rounded-xl border border-sky-200 bg-sky-50/50">
                <div className="w-10 h-10 rounded-lg bg-sky-100 flex items-center justify-center">
                  <Loader2 className="h-5 w-5 text-sky-600 animate-spin" />
                </div>
                <div>
                  <p className="text-sm font-medium text-sky-800">任务拆解中</p>
                  <p className="text-[11px] text-sky-600">
                    正在分析任务需求，拆解为子任务...
                  </p>
                </div>
              </div>
            )}

            {isIterating && (
              <div className="flex items-center gap-3 p-4 rounded-xl border border-amber-200 bg-amber-50/50">
                <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center">
                  <RotateCcw className="h-5 w-5 text-amber-600 animate-spin" />
                </div>
                <div>
                  <p className="text-sm font-medium text-amber-800">迭代重做</p>
                  <p className="text-[11px] text-amber-600">
                    根据评审意见重新执行任务...
                  </p>
                </div>
              </div>
            )}

            {isSummarizing && (
              <div className="flex items-center gap-3 p-4 rounded-xl border border-violet-200 bg-violet-50/50">
                <div className="w-10 h-10 rounded-lg bg-violet-100 flex items-center justify-center">
                  <Sparkles className="h-5 w-5 text-violet-600 animate-pulse" />
                </div>
                <div>
                  <p className="text-sm font-medium text-violet-800">汇总结果中</p>
                  <p className="text-[11px] text-violet-600">
                    正在整理各子任务结果，生成最终输出...
                  </p>
                </div>
              </div>
            )}

            {subtasks.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-muted/60 flex items-center justify-center">
                      <Layers className="h-3.5 w-3.5 text-foreground/60" />
                    </div>
                    <p className="text-sm font-medium text-foreground/80">
                      子任务
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {subtasks.filter((s) => s.status === "completed").length}/
                    {subtasks.length} 完成
                  </span>
                </div>

                <div className="space-y-2.5">
                  {subtasks.map((task, idx) => (
                    <SubTaskCard
                      key={task.id}
                      task={task}
                      isLast={idx === subtasks.length - 1}
                      isActive={task.id === activeSubtaskId}
                    />
                  ))}
                </div>
              </div>
            )}

            {subtasks.length === 0 &&
              !isDecomposing &&
              events.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-12 h-12 rounded-xl bg-muted/50 flex items-center justify-center mb-3">
                    <Zap className="h-6 w-6 text-muted-foreground/50" />
                  </div>
                  <p className="text-sm text-muted-foreground">等待协作开始...</p>
                </div>
              )}

            {isComplete && result && <ResultCard result={result} />}
          </div>

          <div className="px-4 py-2.5 border-t border-border/40 bg-muted/20">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                {isStreaming ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
                    <span>{currentPhase}</span>
                  </>
                ) : isComplete ? (
                  <>
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    <span className="text-emerald-600">协作已完成</span>
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" />
                    <span>{currentPhase}</span>
                  </>
                )}
              </p>
              {subtasks.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  {events.length} 个事件
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
