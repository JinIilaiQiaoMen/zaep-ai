"use client";

import { Sparkles, ClipboardList, Bot, Users } from "lucide-react";
import type { Agent } from "./types";

interface QuickCommandsProps {
  agent: Agent;
  onSelect: (text: string) => void;
}

const quickCommandTemplates = [
  {
    icon: ClipboardList,
    label: "创建任务",
    text: "帮我创建一个任务：",
  },
  {
    icon: Bot,
    label: "创建智能体",
    text: "帮我创建一个智能体",
  },
  {
    icon: Users,
    label: "查看任务",
    text: "查看所有待办任务",
  },
];

export function QuickCommands({ agent, onSelect }: QuickCommandsProps) {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-2 mb-4 justify-center">
        <Sparkles className="h-4 w-4 text-primary/60" />
        <span className="text-xs font-medium text-muted-foreground/80">快捷操作</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {quickCommandTemplates.map((cmd) => {
          const Icon = cmd.icon;
          return (
            <button
              key={cmd.label}
              onClick={() => onSelect(cmd.text)}
              className="group flex flex-col items-center gap-3 p-5 rounded-2xl border border-border/60 hover:border-primary/30 hover:bg-primary/[0.03] transition-all hover:shadow-md hover:-translate-y-0.5 text-center bg-card/50 backdrop-blur-sm"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary group-hover:from-primary/20 group-hover:to-primary/10 transition-all shadow-sm">
                <Icon className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground mb-1">
                  {cmd.label}
                </p>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {cmd.text}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
