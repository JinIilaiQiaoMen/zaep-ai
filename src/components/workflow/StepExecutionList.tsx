"use client";

import {
  CheckCircle,
  Clock,
  Loader2,
  AlertCircle,
  SkipForward,
  PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkflowExecution } from "@/hooks/useWorkflowEngine";

interface StepExecutionListProps {
  execution: WorkflowExecution | null;
}

const stepStatusConfig: Record<
  string,
  { label: string; color: string; icon: React.ElementType }
> = {
  pending: {
    label: "待执行",
    color: "text-slate-400",
    icon: Clock,
  },
  running: {
    label: "执行中",
    color: "text-blue-500",
    icon: Loader2,
  },
  completed: {
    label: "已完成",
    color: "text-green-500",
    icon: CheckCircle,
  },
  failed: {
    label: "失败",
    color: "text-red-500",
    icon: AlertCircle,
  },
  skipped: {
    label: "已跳过",
    color: "text-gray-400",
    icon: SkipForward,
  },
};

function formatDuration(ms: number | undefined | null): string {
  if (!ms) return "-";
  if (ms < 1000) return `${ms}ms`;
  return (ms / 1000).toFixed(2) + "s";
}

export function StepExecutionList({ execution }: StepExecutionListProps) {
  const steps = execution?.steps || [];

  if (steps.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <PlayCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p>暂无执行步骤记录</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {steps.map((step, index) => {
        const config = stepStatusConfig[step.status] || stepStatusConfig.pending;
        const StatusIcon = config.icon;

        return (
          <div
            key={step.id || index}
            className={cn(
              "p-3 rounded-lg border transition-colors",
              step.status === "running" && "bg-blue-50 border-blue-200",
              step.status === "failed" && "bg-red-50 border-red-200",
              step.status === "completed" && "bg-green-50 border-green-200",
              step.status === "pending" && "bg-slate-50 border-slate-200",
              step.status === "skipped" && "bg-gray-50 border-gray-200"
            )}
          >
            <div className="flex items-start gap-3">
              <div className={cn("mt-0.5", config.color)}>
                <StatusIcon
                  className={cn(
                    "w-5 h-5",
                    step.status === "running" && "animate-spin"
                  )}
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <div className="font-medium truncate">
                    {step.nodeName || `步骤 ${index + 1}`}
                  </div>
                  <div className={cn("text-sm font-medium", config.color)}>
                    {config.label}
                  </div>
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  节点类型: {step.nodeType || "unknown"}
                  {step.duration && (
                    <span className="ml-3">耗时: {formatDuration(step.duration)}</span>
                  )}
                </div>
                {step.errorMessage && (
                  <div className="mt-2 text-sm text-red-600 bg-red-50 p-2 rounded">
                    {step.errorMessage}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
