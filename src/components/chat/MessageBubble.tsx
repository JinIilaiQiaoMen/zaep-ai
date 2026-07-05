"use client";

import { useState, useMemo } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  User,
  Bot,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Wrench,
  Clock,
  Globe,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Message, ToolCall, ThinkingStep } from "./types";
import SafeMarkdown from "./SafeMarkdown";
import StreamingMessage from "./StreamingMessage";

interface MessageBubbleProps {
  message: Message;
  agentName?: string;
  onCopy?: (content: string) => void;
  onRegenerate?: (messageId: string) => void;
  onFeedback?: (messageId: string, feedback: "up" | "down") => void;
  isStreaming?: boolean;
}

function ToolCallItem({ toolCall }: { toolCall: ToolCall }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mt-2 rounded-xl border border-border/70 bg-card/50 overflow-hidden">
      <button
        className="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <Wrench className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-foreground/90">
              {toolCall.toolName}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {toolCall.status === "pending" && "调用中..."}
              {toolCall.status === "success" && "调用成功"}
              {toolCall.status === "error" && "调用失败"}
            </p>
          </div>
        </div>
        {toolCall.result && (
          expanded 
            ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
            : <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>
      {expanded && toolCall.result && (
        <div className="px-3 pb-3 pt-1 border-t border-border/50">
          <pre className="text-xs font-mono bg-muted/60 rounded-lg p-2.5 overflow-x-auto text-foreground/80">
            {typeof toolCall.result === "string" 
              ? toolCall.result 
              : JSON.stringify(toolCall.result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

function ThinkingBlock({ steps }: { steps: ThinkingStep[] }) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="mb-3 rounded-xl border border-primary/15 bg-primary/[0.03] overflow-hidden">
      <button
        className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-primary/[0.05] transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-foreground/90">
              思考过程
            </p>
            <p className="text-[11px] text-muted-foreground">
              共 {steps.length} 步
            </p>
          </div>
        </div>
        {expanded 
          ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
          : <ChevronDown className="h-4 w-4 text-muted-foreground" />
        }
      </button>
      {expanded && (
        <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-primary/10">
          {steps.map((step, idx) => (
            <div key={idx} className="flex gap-2.5">
              <div className="flex flex-col items-center">
                <div className="w-5 h-5 rounded-full bg-primary/15 flex items-center justify-center flex-shrink-0">
                  <span className="text-[10px] font-medium text-primary">
                    {idx + 1}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <div className="w-px flex-1 bg-primary/15 mt-1" />
                )}
              </div>
              <div className="flex-1 pb-2">
                {step.content && (
                  <p className="text-sm text-foreground/75 leading-relaxed">
                    {step.content}
                  </p>
                )}
                {step.time && (
                  <p className="text-[11px] text-muted-foreground/80 mt-1 flex items-center gap-1">
                    <Clock className="h-2.5 w-2.5" />
                    {step.time}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  siteName: string;
  publishTime?: string;
}

function WebSearchBadge({ results }: { results: WebSearchResult[] }) {
  const [expanded, setExpanded] = useState(false);

  if (!results || results.length === 0) return null;

  return (
    <div className="mb-2 rounded-xl border border-blue-200/60 bg-blue-50/50 dark:bg-blue-950/20 dark:border-blue-800/30 overflow-hidden">
      <button
        className="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-blue-100/50 dark:hover:bg-blue-900/20 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-blue-500/10 flex items-center justify-center">
            <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-left">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
              已联网搜索 · {results.length} 条结果
            </p>
          </div>
        </div>
        {expanded
          ? <ChevronUp className="h-3.5 w-3.5 text-blue-500" />
          : <ChevronDown className="h-3.5 w-3.5 text-blue-500" />
        }
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 space-y-2 border-t border-blue-200/40 dark:border-blue-800/20">
          {results.map((item, idx) => (
            <a
              key={idx}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block p-2.5 rounded-lg bg-white/70 dark:bg-blue-950/30 border border-blue-100/50 dark:border-blue-800/20 hover:border-blue-300/60 dark:hover:border-blue-700/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-foreground line-clamp-1 flex-1">
                  {item.title}
                </p>
                <ExternalLink className="h-3 w-3 text-muted-foreground flex-shrink-0 mt-0.5" />
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  {item.siteName || "未知来源"}
                </span>
                {item.publishTime && (
                  <>
                    <span>·</span>
                    <span>{item.publishTime}</span>
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">
                {item.snippet}
              </p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessageBubble({
  message,
  agentName = "AI 助手",
  onCopy,
  onRegenerate,
  onFeedback,
  isStreaming = false,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  const isUser = message.role === "user";
  const isError = message.content?.startsWith("抱歉，消息发送失败") || message.content?.startsWith("❌") || message.isError;

  const thinkingSteps = useMemo<ThinkingStep[]>(() => {
    if (message.thinkingSteps && message.thinkingSteps.length > 0) {
      return message.thinkingSteps;
    }
    if (message.thinking && message.thinking.length > 0) {
      return message.thinking
        .split(/\n\n|\n(?=\d+\.|\d+、|步骤)/)
        .filter(s => s.trim().length > 0)
        .map((content, idx) => ({
          content: content.trim().replace(/^\d+[.、]\s*/, ""),
        }));
    }
    return [];
  }, [message.thinking, message.thinkingSteps]);

  const webSearchResults = useMemo<WebSearchResult[]>(() => {
    if (!message.toolResults || !Array.isArray(message.toolResults)) {
      return [];
    }
    const webSearchResult = message.toolResults.find(
      (r: any) => r.type === "web_search" && r.results
    );
    return webSearchResult?.results || [];
  }, [message.toolResults]);

  const hasMarkdown = useMemo(() => {
    const content = message.content || "";
    return content.includes("`") || 
           content.includes("*") || 
           content.includes("#") ||
           content.includes("|") ||
           content.includes("\n-") ||
           content.includes("```") ||
           content.includes("\n\n") ||
           content.includes("> ") ||
           content.includes("**") ||
           content.includes("__");
  }, [message.content]);

  const handleCopy = () => {
    if (onCopy) {
      onCopy(message.content);
    } else {
      navigator.clipboard.writeText(message.content);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFeedback = (type: "up" | "down") => {
    const newFeedback = feedback === type ? null : type;
    setFeedback(newFeedback);
    if (onFeedback && newFeedback) {
      onFeedback(message.id, newFeedback);
    }
  };

  const handleRegenerate = () => {
    if (onRegenerate) {
      onRegenerate(message.id);
    }
  };

  const formatTime = (date: Date | string) => {
    const dateObj = typeof date === "string" ? new Date(date) : date;
    if (isNaN(dateObj.getTime())) return "";
    return dateObj.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  };

  const messageTime = formatTime(message.timestamp);

  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex gap-3 max-w-4xl group",
          isUser ? "ml-auto flex-row-reverse" : "mr-auto"
        )}
      >
        <div className="flex-shrink-0">
          <Avatar className={cn(
            "h-9 w-9 rounded-xl"
          )}>
            <AvatarFallback className={cn(
              "text-sm font-medium rounded-xl",
              isUser 
                ? "bg-gradient-to-br from-sky-500/15 to-sky-500/5 text-sky-600"
                : "bg-gradient-to-br from-primary/15 to-primary/5 text-primary"
            )}>
              {isUser ? (
                <User className="h-4 w-4" />
              ) : (
                <Bot className="h-4 w-4" />
              )}
            </AvatarFallback>
          </Avatar>
        </div>

        <div className={cn("flex flex-col gap-1.5", isUser ? "items-end" : "items-start")}>
          <div className="flex items-center gap-2 px-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              {isUser ? "你" : agentName}
            </span>
            {messageTime && (
              <span className="text-[10px] text-muted-foreground/60">
                {messageTime}
              </span>
            )}
            {isError && !isUser && (
              <span className="text-[10px] text-rose-500 font-medium flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                发送失败
              </span>
            )}
          </div>

          {thinkingSteps.length > 0 && !isUser && (
            <ThinkingBlock steps={thinkingSteps} />
          )}

          {webSearchResults.length > 0 && !isUser && (
            <WebSearchBadge results={webSearchResults} />
          )}

          {message.toolCalls && message.toolCalls.length > 0 && !isUser && (
            <div className="w-full space-y-1.5 mb-1">
              {message.toolCalls.map((tc, idx) => (
                <ToolCallItem key={idx} toolCall={tc} />
              ))}
            </div>
          )}

          <div
            className={cn(
              "relative px-4.5 py-3.5 rounded-2xl max-w-[720px]",
              "text-[14.5px] leading-relaxed",
              "shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.04)]",
              isUser
                ? "bg-gradient-to-br from-primary to-primary/92 text-primary-foreground rounded-tr-lg shadow-[0_2px_8px_rgba(37,99,235,0.25)]"
                : isError
                  ? "bg-rose-50/80 border border-rose-200 text-rose-900 rounded-tl-lg"
                  : "bg-card border border-border/55 text-foreground rounded-tl-lg"
            )}
          >
            {/* Use StreamingMessage for assistant messages (M2-2.2) */}
            {!isUser ? (
              <StreamingMessage
                content={message.content}
                isStreaming={isStreaming}
                isUser={false}
              />
            ) : hasMarkdown ? (
              <div className={cn(
                "prose prose-sm max-w-none",
                "prose-invert prose-headings:text-primary-foreground prose-strong:text-primary-foreground prose-code:bg-primary-foreground/15 prose-code:text-primary-foreground prose-pre:bg-black/20 prose-blockquote:border-primary-foreground/30 prose-blockquote:text-primary-foreground/80"
              )}>
                <SafeMarkdown content={message.content} />
              </div>
            ) : (
              <div className="whitespace-pre-wrap break-words">{message.content}</div>
            )}
          </div>

          {!isUser && (
            <div className="flex items-center gap-0.5 px-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 hover:bg-muted/60"
                    onClick={handleCopy}
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p className="text-xs">{copied ? "已复制" : "复制"}</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 hover:bg-muted/60"
                    onClick={handleRegenerate}
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p className="text-xs">重新生成</p>
                </TooltipContent>
              </Tooltip>

              <div className="w-px h-4 bg-border mx-1" />

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-7 w-7 hover:bg-muted/60",
                      feedback === "up" && "text-emerald-500"
                    )}
                    onClick={() => handleFeedback("up")}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p className="text-xs">有帮助</p>
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-7 w-7 hover:bg-muted/60",
                      feedback === "down" && "text-rose-500"
                    )}
                    onClick={() => handleFeedback("down")}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <p className="text-xs">没帮助</p>
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
