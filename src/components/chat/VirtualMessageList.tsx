"use client";

import { useRef, useEffect, useCallback } from "react";
import { Loader2, Brain, SparklesIcon, Database } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { MessageBubble } from "./MessageBubble";
import ToolCallCard from "./ToolCallCard";
import CitationCard from "./CitationCard";
import { QuickCommands } from "./QuickCommands";
import CollaborationMessage from "./CollaborationMessage";
import type { Message, Agent, OfficeContext, AutoInvokeResult } from "./types";

interface VirtualMessageListProps {
  messages: Message[];
  selectedAgent: Agent;
  isLoadingMessages: boolean;
  isGenerating: boolean;
  officeContext?: OfficeContext;
  autoInvokeResult?: AutoInvokeResult;
  onCopy: (content: string, id: string) => void;
  onRegenerate: (messageId: string) => void;
  onFeedback: (messageId: string, rating: "positive" | "negative") => void;
  onQuickCommand?: (text: string) => void;
}

export function VirtualMessageList({
  messages,
  selectedAgent,
  isLoadingMessages,
  isGenerating,
  officeContext,
  autoInvokeResult,
  onCopy,
  onRegenerate,
  onFeedback,
  onQuickCommand,
}: VirtualMessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    const timer = setTimeout(scrollToBottom, 50);
    return () => clearTimeout(timer);
  }, [messages, scrollToBottom]);

  const registerRef = useCallback((node: HTMLDivElement | null, id: string) => {
    if (node) {
      node.setAttribute("data-message-id", id);
      messageRefs.current.set(id, node);
    } else {
      messageRefs.current.delete(id);
    }
  }, []);

  const renderMessage = (message: Message) => {
    const isLastAssistantMsg = message.role === "assistant" && message.id === messages[messages.length - 1]?.id;
    const isCurrentlyStreaming = isLastAssistantMsg && isGenerating;

    return (
      <div
        key={message.id}
        ref={(node) => registerRef(node, message.id)}
        className="space-y-2 animate-slide-up"
      >
        {message.collaboration && message.role === "assistant" ? (
          <CollaborationMessage
            collaboration={message.collaboration}
            isStreaming={isCurrentlyStreaming}
          />
        ) : (
          <>
            {message.toolCalls && message.toolCalls.length > 0 && (
              <div className="space-y-1.5">
                {message.toolCalls.map((tc, idx) => (
                  <ToolCallCard
                    key={`tc-${message.id}-${idx}`}
                    toolName={tc.toolName}
                    status={tc.status === "pending" ? "running" : tc.status === "error" ? "error" : "success"}
                    thought={tc.thought}
                    params={tc.params}
                    result={tc.result}
                    duration={tc.duration}
                    error={tc.error}
                  />
                ))}
              </div>
            )}

            <MessageBubble
              message={message}
              agentName={selectedAgent.name}
              onCopy={(content) => onCopy(content, message.id)}
              onRegenerate={onRegenerate}
              onFeedback={(id, feedback) => onFeedback(id, feedback === "up" ? "positive" : "negative")}
              isStreaming={isCurrentlyStreaming}
            />

            {message.citations && message.citations.length > 0 && (
              <CitationCard
                citations={message.citations}
                onViewOriginal={(id) => {
                  console.log(`查看引用原文 #${id}`);
                }}
              />
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto scrollbar-thin">
      <div className="max-w-4xl mx-auto space-y-6 px-4 py-6 pb-8">
        {isLoadingMessages && (
          <div className="flex justify-center items-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">加载对话中...</span>
          </div>
        )}

        {!isLoadingMessages && messages.map((message) => renderMessage(message))}

        {!isLoadingMessages && messages.length === 1 && messages[0].role === "assistant" && messages[0].id.startsWith("welcome") && (
          <div className="mt-4 animate-fade-in">
            <QuickCommands
              agent={selectedAgent}
              onSelect={(text) => {
                onQuickCommand?.(text);
              }}
            />
          </div>
        )}

        {isGenerating && messages[messages.length - 1]?.role === "user" && (
          <div className="flex gap-3 justify-start max-w-4xl mr-auto">
            <div className="flex-shrink-0">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center">
                <Brain className="h-4 w-4 text-primary" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 items-start">
              <span className="text-[11px] font-medium text-muted-foreground px-1">
                {selectedAgent.name}
              </span>
              <div className="bg-card border border-border/60 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-2 h-2 rounded-full bg-primary/50 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-sm text-muted-foreground">正在思考...</span>
                </div>
                {officeContext && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground/80 bg-muted/40 rounded-lg px-2.5 py-1.5">
                    <Database className="h-3 w-3" />
                    <span>已加载 {officeContext.activeAgents} 位智能体 · {officeContext.pendingTasks} 个任务 · {officeContext.knowledgeBases} 个知识库</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {autoInvokeResult && (
          <div className="flex gap-3 justify-start max-w-4xl mr-auto">
            <div className="flex-shrink-0">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center">
                <SparklesIcon className="h-4 w-4 text-primary" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 items-start">
              <span className="text-[11px] font-medium text-muted-foreground px-1">
                自动技能调用
              </span>
              <div className="bg-primary/5 border border-primary/20 rounded-2xl rounded-tl-md px-4 py-3 max-w-[78%]">
                <div className="flex items-center gap-2 mb-1.5">
                  <Badge variant="secondary" className="text-xs bg-primary/10 text-primary border-0">
                    {autoInvokeResult.skill || autoInvokeResult.intent}
                  </Badge>
                </div>
                <p className="text-sm text-foreground/80 whitespace-pre-wrap">
                  {autoInvokeResult.message}
                </p>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}