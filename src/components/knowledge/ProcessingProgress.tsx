"use client";

import { Check, Loader2, X, AlertCircle, SkipForward } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { ProcessingStep } from "./types";
import { processingStepStatusConfig } from "./types";

interface ProcessingProgressProps {
  steps: ProcessingStep[];
  className?: string;
}

function StepIcon({ status }: { status: ProcessingStep["status"] }) {
  switch (status) {
    case "completed":
      return <Check className="h-4 w-4 text-white" />;
    case "running":
      return <Loader2 className="h-4 w-4 text-white animate-spin" />;
    case "failed":
      return <X className="h-4 w-4 text-white" />;
    case "skipped":
      return <SkipForward className="h-4 w-4 text-white" />;
    default:
      return <div className="h-2 w-2 rounded-full bg-current" />;
  }
}

function StepStatusBadge({ status }: { status: ProcessingStep["status"] }) {
  const config = processingStepStatusConfig[status];
  return (
    <span className={cn("text-xs font-medium", config.color)}>
      {config.label}
    </span>
  );
}

export function ProcessingProgress({ steps, className }: ProcessingProgressProps) {
  const completedCount = steps.filter((s) => s.status === "completed").length;
  const totalProgress = steps.length > 0
    ? Math.round(steps.reduce((sum, s) => sum + s.progress, 0) / steps.length)
    : 0;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          处理进度 {completedCount}/{steps.length}
        </span>
        <span className="font-medium">{totalProgress}%</span>
      </div>
      <Progress value={totalProgress} className="h-2" />

      <div className="space-y-2">
        {steps.map((step, index) => {
          const config = processingStepStatusConfig[step.status];
          const isRunning = step.status === "running";

          return (
            <div
              key={step.id}
              className={cn(
                "flex items-start gap-3 p-3 rounded-lg border transition-colors",
                isRunning ? "bg-primary/5 border-primary/20" : "bg-muted/30"
              )}
            >
              <div
                className={cn(
                  "flex items-center justify-center w-6 h-6 rounded-full shrink-0 mt-0.5",
                  step.status === "completed" && "bg-green-500",
                  step.status === "running" && "bg-blue-500",
                  step.status === "failed" && "bg-red-500",
                  step.status === "skipped" && "bg-orange-400",
                  step.status === "pending" && "bg-gray-300 text-gray-600"
                )}
              >
                <StepIcon status={step.status} />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">步骤 {index + 1}</span>
                    <span className="font-medium text-sm">{step.label}</span>
                  </div>
                  <StepStatusBadge status={step.status} />
                </div>

                {step.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">{step.description}</p>
                )}

                {step.status !== "pending" && step.status !== "skipped" && (
                  <div className="mt-2">
                    <Progress value={step.progress} className="h-1" />
                  </div>
                )}

                {step.error && (
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-destructive">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{step.error}</span>
                  </div>
                )}

                {(step.startedAt || step.completedAt) && (
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                    {step.startedAt && <span>开始: {formatTime(step.startedAt)}</span>}
                    {step.completedAt && <span>完成: {formatTime(step.completedAt)}</span>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatTime(timeStr: string): string {
  try {
    return new Date(timeStr).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return timeStr;
  }
}

/**
 * 根据文档状态生成处理步骤
 */
export function buildProcessingSteps(status: ProcessingStep["status"] | string): ProcessingStep[] {
  const steps: ProcessingStep[] = [
    {
      id: "upload",
      label: "文件上传",
      description: "接收并保存原始文件",
      status: "completed",
      progress: 100,
    },
    {
      id: "parse",
      label: "内容解析",
      description: "提取文本内容和元数据",
      status: "pending",
      progress: 0,
    },
    {
      id: "chunk",
      label: "文本分块",
      description: "按策略切分文档片段",
      status: "pending",
      progress: 0,
    },
    {
      id: "embed",
      label: "向量化",
      description: "生成 Embedding 向量",
      status: "pending",
      progress: 0,
    },
    {
      id: "index",
      label: "索引存储",
      description: "保存向量到知识库",
      status: "pending",
      progress: 0,
    },
  ];

  switch (status) {
    case "pending":
      steps[1].status = "running";
      steps[1].progress = 30;
      break;
    case "parsing":
      steps[1].status = "running";
      steps[1].progress = 70;
      steps[2].status = "pending";
      steps[2].progress = 10;
      break;
    case "analyzed":
      steps.forEach((s) => {
        s.status = "completed";
        s.progress = 100;
      });
      break;
    case "failed":
      steps[1].status = "failed";
      steps[1].progress = 0;
      steps[1].error = "处理失败，请检查文件格式或重试";
      break;
    default:
      break;
  }

  return steps;
}
