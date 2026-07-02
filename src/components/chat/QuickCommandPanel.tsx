"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Eraser,
  HelpCircle,
  FileText,
  Languages,
  Lightbulb,
  Code2,
  Search,
  BookOpen,
  Workflow,
  Settings,
  Slash,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickCommand {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  prefix: string;
  color: string;
}

const quickCommands: QuickCommand[] = [
  { name: "清屏", icon: Eraser, description: "清空当前对话所有消息", prefix: "/clear", color: "text-slate-500" },
  { name: "帮助", icon: HelpCircle, description: "查看可用指令和功能说明", prefix: "/help", color: "text-blue-500" },
  { name: "摘要", icon: FileText, description: "对当前对话内容生成摘要", prefix: "/summary", color: "text-emerald-500" },
  { name: "翻译", icon: Languages, description: "翻译选中的文本内容", prefix: "/translate", color: "text-violet-500" },
  { name: "解释", icon: Lightbulb, description: "详细解释某个概念或代码", prefix: "/explain", color: "text-amber-500" },
  { name: "代码", icon: Code2, description: "生成代码或分析代码片段", prefix: "/code", color: "text-primary" },
  { name: "搜索", icon: Search, description: "联网搜索相关信息", prefix: "/search", color: "text-cyan-500" },
  { name: "知识库", icon: BookOpen, description: "从知识库检索相关文档", prefix: "/knowledge", color: "text-violet-500" },
  { name: "工作流", icon: Workflow, description: "查看或执行自动化工作流", prefix: "/workflow", color: "text-pink-500" },
  { name: "设置", icon: Settings, description: "调整对话和智能体设置", prefix: "/settings", color: "text-slate-500" },
];

interface QuickCommandPanelProps {
  onSelect: (command: QuickCommand) => void;
  onClose: () => void;
  filter?: string;
}

export default function QuickCommandPanel({
  onSelect,
  onClose,
  filter = "",
}: QuickCommandPanelProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState(filter.replace("/", ""));
  const panelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  const filteredCommands = quickCommands.filter(
    (cmd) =>
      !searchQuery ||
      cmd.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cmd.prefix.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cmd.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Reset selected index when filter changes
  useEffect(() => {
    setSelectedIndex(0);
  }, [searchQuery]);

  // Scroll selected item into view
  useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(prev =>
          prev < filteredCommands.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(prev =>
          prev > 0 ? prev - 1 : filteredCommands.length - 1
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          onSelect(filteredCommands[selectedIndex]);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    },
    [filteredCommands, selectedIndex, onSelect, onClose]
  );

  useEffect(() => {
    // Attach keydown listener to capture keyboard events while panel is open
    const handler = (e: KeyboardEvent) => {
      if (["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key)) {
        // Create a synthetic React-like event object
        handleKeyDown({
          key: e.key,
          preventDefault: () => e.preventDefault(),
          stopPropagation: () => e.stopPropagation(),
        } as React.KeyboardEvent);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleKeyDown]);

  return (
    <div
      ref={panelRef}
      className={cn(
        "absolute bottom-full left-0 right-0 mb-2 z-50",
        "bg-card border border-border/70 rounded-2xl shadow-xl",
        "overflow-hidden animate-fade-in"
      )}
      style={{ maxHeight: "320px" }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border/40 bg-muted/30">
        <Slash className="h-4 w-4 text-primary/70" />
        <span className="text-xs font-medium text-foreground/80">快捷指令</span>
        <span className="text-[11px] text-muted-foreground/60">
          输入关键词搜索 · ↑↓ 导航 · Enter 确认 · Esc 关闭
        </span>
      </div>

      {/* Search input */}
      <div className="px-3 pt-2.5 pb-1">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索指令..."
            className="w-full h-8 pl-9 pr-3 text-sm bg-muted/50 border border-border/40 rounded-lg focus:outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/10 transition-all"
            autoFocus
          />
        </div>
      </div>

      {/* Command list */}
      <div className="overflow-y-auto px-2 pb-2" style={{ maxHeight: "240px" }}>
        {filteredCommands.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-sm text-muted-foreground/60">未找到匹配的指令</p>
          </div>
        ) : (
          filteredCommands.map((cmd, idx) => {
            const Icon = cmd.icon;
            return (
              <div
                key={cmd.prefix}
                ref={(el) => { itemRefs.current[idx] = el; }}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all",
                  idx === selectedIndex
                    ? "bg-primary/10 border border-primary/20"
                    : "hover:bg-muted/50 border border-transparent"
                )}
                onClick={() => onSelect(cmd)}
                onMouseEnter={() => setSelectedIndex(idx)}
              >
                <div className={cn(
                  "w-8 h-8 rounded-lg flex items-center justify-center",
                  idx === selectedIndex ? "bg-primary/15" : "bg-muted/60"
                )}>
                  <Icon className={cn("h-4 w-4", idx === selectedIndex ? cmd.color : "text-muted-foreground")} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      "text-sm font-medium",
                      idx === selectedIndex ? "text-foreground" : "text-foreground/80"
                    )}>
                      {cmd.name}
                    </span>
                    <span className="text-[11px] text-muted-foreground/60 font-mono">
                      {cmd.prefix}
                    </span>
                  </div>
                  <p className={cn(
                    "text-xs mt-0.5",
                    idx === selectedIndex ? "text-foreground/70" : "text-muted-foreground/60"
                  )}>
                    {cmd.description}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
