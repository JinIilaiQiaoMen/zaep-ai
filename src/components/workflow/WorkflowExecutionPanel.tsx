"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Play,
  Pause,
  Square,
  RefreshCw,
  RotateCcw,
  Clock,
  AlertCircle,
  CheckCircle,
  Loader2,
} from "lucide-react";
import type { WorkflowExecution } from "@/hooks/useWorkflowEngine";

interface WorkflowExecutionPanelProps {
  workflowId: string;
  execution: WorkflowExecution | null;
  onStart: (input?: Record<string, any>) => Promise<void>;
  onPause: (executionId: string) => Promise<void>;
  onResume: (executionId: string) => Promise<void>;
  onCancel: (executionId: string) => Promise<void>;
  onRetry: (executionId: string) => Promise<void>;
  loading?: boolean;
}

const statusConfig: Record<
  string,
  { label: string; color: string; bgColor: string; icon: React.ElementType }
> = {
  pending: {
    label: "待执行",
    color: "text-slate-600",
    bgColor: "bg-slate-100",
    icon: Clock,
  },
  running: {
    label: "执行中",
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    icon: Loader2,
  },
  paused: {
    label: "已暂停",
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    icon: Pause,
  },
  completed: {
    label: "已完成",
    color: "text-green-600",
    bgColor: "bg-green-100",
    icon: CheckCircle,
  },
  failed: {
    label: "失败",
    color: "text-red-600",
    bgColor: "bg-red-100",
    icon: AlertCircle,
  },
  cancelled: {
    label: "已取消",
    color: "text-gray-600",
    bgColor: "bg-gray-100",
    icon: Square,
  },
};

function formatDuration(ms: number | undefined | null): string {
  if (!ms) return "-";
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (minutes > 0) {
    return `${minutes}分${secs}秒`;
  }
  return `${secs}秒`;
}

export function WorkflowExecutionPanel({
  workflowId,
  execution,
  onStart,
  onPause,
  onResume,
  onCancel,
  onRetry,
  loading = false,
}: WorkflowExecutionPanelProps) {
  const status = execution?.status || "pending";
  const config = statusConfig[status] || statusConfig.pending;
  const StatusIcon = config.icon;

  const canStart = !execution || ["completed", "failed", "cancelled"].includes(status);
  const canPause = status === "running";
  const canResume = status === "paused";
  const canCancel = status === "running" || status === "paused";
  const canRetry = status === "failed" || status === "cancelled";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Badge
            variant="secondary"
            className={`${config.bgColor} ${config.color} px-3 py-1`}
          >
            <StatusIcon className="w-4 h-4 mr-1.5" />
            {config.label}
          </Badge>
          {execution && (
            <span className="text-sm text-muted-foreground">
              执行 ID: {execution.id.slice(0, 12)}...
            </span>
          )}
        </div>

        <div className="flex gap-2">
          {canStart && (
            <Button onClick={() => onStart()} disabled={loading}>
              <Play className="w-4 h-4 mr-2" />
              执行
            </Button>
          )}
          {canPause && (
            <Button
              variant="secondary"
              onClick={() => execution && onPause(execution.id)}
              disabled={loading}
            >
              <Pause className="w-4 h-4 mr-2" />
              暂停
            </Button>
          )}
          {canResume && (
            <Button
              variant="secondary"
              onClick={() => execution && onResume(execution.id)}
              disabled={loading}
            >
              <Play className="w-4 h-4 mr-2" />
              恢复
            </Button>
          )}
          {canCancel && (
            <Button
              variant="destructive"
              onClick={() => execution && onCancel(execution.id)}
              disabled={loading}
            >
              <Square className="w-4 h-4 mr-2" />
              取消
            </Button>
          )}
          {canRetry && (
            <Button
              variant="secondary"
              onClick={() => execution && onRetry(execution.id)}
              disabled={loading}
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              重试
            </Button>
          )}
        </div>
      </div>

      {execution && (
        <>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">
                进度: {execution.progress || 0}%
              </span>
              <span className="text-muted-foreground">
                步骤: {execution.currentStep || 0} / {execution.totalSteps || 0}
              </span>
            </div>
            <Progress value={execution.progress || 0} className="h-2" />
          </div>

          <div className="grid grid-cols-3 gap-4 text-sm">
            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="text-muted-foreground">耗时</div>
              <div className="font-medium mt-1">
                {formatDuration(execution.duration)}
              </div>
            </div>
            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="text-muted-foreground">触发方式</div>
              <div className="font-medium mt-1">
                {execution.triggerType || "手动"}
              </div>
            </div>
            <div className="p-3 bg-muted/50 rounded-lg">
              <div className="text-muted-foreground">触发者</div>
              <div className="font-medium mt-1">
                {execution.triggerBy || "system"}
              </div>
            </div>
          </div>

          {execution.errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium text-red-700">执行错误</div>
                  <div className="text-sm text-red-600 mt-1">
                    {execution.errorMessage}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
