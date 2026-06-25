"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  X,
  Database,
  Users,
  ListChecks,
  CheckCircle,
  BookOpen,
  Sparkles,
} from "lucide-react";

interface OfficeContext {
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  pendingTasks: number;
  completedTasks: number;
  knowledgeBases: number;
  hasData: boolean;
}

interface ContextPanelProps {
  officeContext: OfficeContext;
  modelInfo?: { name: string; provider: string } | null;
  onClose: () => void;
}

export function ContextPanel({
  officeContext,
  modelInfo,
  onClose,
}: ContextPanelProps) {
  const stats = [
    {
      label: "智能体",
      value: officeContext.activeAgents,
      total: officeContext.totalAgents,
      icon: Users,
      color: "text-primary",
    },
    {
      label: "进行中任务",
      value: officeContext.pendingTasks,
      total: officeContext.totalTasks,
      icon: ListChecks,
      color: "text-amber-500",
    },
    {
      label: "已完成",
      value: officeContext.completedTasks,
      icon: CheckCircle,
      color: "text-emerald-500",
    },
    {
      label: "知识库",
      value: officeContext.knowledgeBases,
      icon: BookOpen,
      color: "text-violet-500",
    },
  ];

  return (
    <div className="border-b bg-muted/30 px-4 py-3">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Database className="h-4 w-4 text-primary" />
            <span>办公数据上下文</span>
            {modelInfo && (
              <Badge variant="secondary" className="text-xs font-normal gap-1">
                <Sparkles className="h-3 w-3" />
                {modelInfo.name}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 hover:bg-background"
            onClick={onClose}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="bg-background rounded-lg p-2.5 border border-border/60"
            >
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                <stat.icon className={`h-3 w-3 ${stat.color}`} />
                {stat.label}
              </div>
              <p className="text-lg font-semibold">
                {stat.value}
                {stat.total !== undefined && (
                  <span className="text-xs font-normal text-muted-foreground">
                    /{stat.total}
                  </span>
                )}
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-2.5">
          模型回答将基于以上实时办公数据进行决策和推荐
        </p>
      </div>
    </div>
  );
}
