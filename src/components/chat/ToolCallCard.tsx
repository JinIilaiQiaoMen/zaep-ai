"use client";

import { useState } from "react";
import {
  Wrench,
  CheckCircle2,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Brain,
  Clock,
  Code2,
  Eye,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ToolCallCardProps {
  toolName: string;
  status: "pending" | "running" | "success" | "error";
  thought?: string;
  params?: Record<string, unknown> | string;
  result?: unknown;
  duration?: number;
  error?: string;
}

const toolIconMap: Record<string, string> = {
  web_search: "🌐",
  knowledge_search: "📚",
  create_task: "📋",
  create_agent: "🤖",
  send_email: "📧",
  calendar: "📅",
  calculator: "🧮",
  file_read: "📄",
  code_execute: "⚡",
  database_query: "🗄️",
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.floor((ms % 60000) / 1000)}s`;
}

function formatParams(params: Record<string, unknown> | string | undefined): string {
  if (!params) return "";
  if (typeof params === "string") return params;
  return JSON.stringify(params, null, 2);
}

function formatResult(result: unknown): string {
  if (!result) return "";
  if (typeof result === "string") return result;
  return JSON.stringify(result, null, 2);
}

export default function ToolCallCard({
  toolName,
  status,
  thought,
  params,
  result,
  duration,
  error,
}: ToolCallCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [thoughtExpanded, setThoughtExpanded] = useState(false);

  const statusConfig = {
    pending: { icon: Loader2, label: "等待中", color: "text-muted-foreground", bg: "bg-muted/40", spin: true },
    running: { icon: Loader2, label: "运行中", color: "text-primary", bg: "bg-primary/10", spin: true },
    success: { icon: CheckCircle2, label: "成功", color: "text-emerald-500", bg: "bg-emerald-500/10", spin: false },
    error: { icon: XCircle, label: "失败", color: "text-rose-500", bg: "bg-rose-500/10", spin: false },
  };

  const cfg = statusConfig[status];
  const StatusIcon = cfg.icon;
  const toolEmoji = toolIconMap[toolName] || "🔧";
  const hasDetails = thought || params || result || error;

  return (
    <div className={cn(
      "rounded-xl border overflow-hidden transition-all duration-200",
      status === "error"
        ? "border-rose-500/30 bg-rose-500/[0.03]"
        : status === "success"
          ? "border-emerald-500/30 bg-emerald-500/[0.03]"
          : "border-border/70 bg-card/50"
    )}>
      {/* Header - always visible */}
      <button
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-muted/40 transition-colors"
        onClick={() => hasDetails && setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-8 h-8 rounded-lg flex items-center justify-center text-sm",
            cfg.bg
          )}>
            <span className="text-base">{toolEmoji}</span>
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-medium text-foreground/90 truncate">
              {toolName}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <StatusIcon className={cn("h-3 w-3", cfg.color, cfg.spin && "animate-spin")} />
              <span className={cn("text-[11px]", cfg.color)}>
                {cfg.label}
              </span>
              {duration && (
                <span className="text-[11px] text-muted-foreground/70 flex items-center gap-0.5">
                  <Clock className="h-2.5 w-2.5" />
                  {formatDuration(duration)}
                </span>
              )}
            </div>
          </div>
        </div>
        {hasDetails && (
          expanded
            ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
            : <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {/* Expanded content */}
      {expanded && hasDetails && (
        <div className="px-3.5 pb-3.5 space-y-2.5 border-t border-border/40">
          {/* Thought (思考过程) */}
          {thought && (
            <div>
              <button
                className="flex items-center gap-1.5 text-xs font-medium text-primary/80 mb-1 hover:text-primary transition-colors"
                onClick={() => setThoughtExpanded(!thoughtExpanded)}
              >
                <Brain className="h-3.5 w-3.5" />
                思考过程
                {thoughtExpanded
                  ? <ChevronUp className="h-3 w-3" />
                  : <ChevronDown className="h-3 w-3" />
                }
              </button>
              {thoughtExpanded && (
                <div className="bg-primary/[0.05] rounded-lg p-2.5 border border-primary/10">
                  <p className="text-sm text-foreground/75 leading-relaxed whitespace-pre-wrap">
                    {thought}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Action (工具名+参数) */}
          {params && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-foreground/70 mb-1">
                <Code2 className="h-3.5 w-3.5" />
                调用参数
              </div>
              <pre className="text-xs font-mono bg-muted/60 rounded-lg p-2.5 overflow-x-auto text-foreground/80 border border-border/40">
                {formatParams(params)}
              </pre>
            </div>
          )}

          {/* Observation (工具返回结果) */}
          {result && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-foreground/70 mb-1">
                <Eye className="h-3.5 w-3.5" />
                返回结果
              </div>
              <pre className="text-xs font-mono bg-muted/60 rounded-lg p-2.5 overflow-x-auto text-foreground/80 border border-border/40 max-h-[200px] overflow-y-auto">
                {formatResult(result)}
              </pre>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-rose-500/[0.08] rounded-lg p-2.5 border border-rose-500/20">
              <div className="flex items-center gap-1.5 text-xs font-medium text-rose-500 mb-1">
                <XCircle className="h-3.5 w-3.5" />
                错误信息
              </div>
              <p className="text-sm text-rose-600/80 whitespace-pre-wrap">
                {error}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
