"use client";

import { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  SendHorizontal,
  Paperclip,
  Mic,
  StopCircle,
  Sparkles,
  Globe,
  BookOpen,
  Image,
  File,
  X,
  CornerDownLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Attachment } from "./types";

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onFileSelect: (files: FileList | null) => void;
  onWebSearch: () => void;
  onKnowledgeBase: () => void;
  onVoiceInput: () => void;
  attachments: Attachment[];
  onRemoveAttachment: (id: string) => void;
  isLoading: boolean;
  isVoiceRecording: boolean;
  showWebSearch: boolean;
  showKnowledgeBase: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  onFileSelect,
  onWebSearch,
  onKnowledgeBase,
  onVoiceInput,
  attachments,
  onRemoveAttachment,
  isLoading,
  isVoiceRecording,
  showWebSearch,
  showKnowledgeBase,
  disabled,
  placeholder = "输入消息...",
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!isLoading && value.trim()) {
        onSend();
      }
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    const newHeight = Math.min(Math.max(textarea.scrollHeight, 56), 200);
    textarea.style.height = `${newHeight}px`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const canSend = value.trim() && !isLoading && !disabled;

  useEffect(() => {
    if (textareaRef.current) {
      const textarea = textareaRef.current;
      textarea.style.height = "auto";
      const newHeight = Math.min(Math.max(textarea.scrollHeight, 56), 200);
      textarea.style.height = `${newHeight}px`;
    }
  }, [value]);

  return (
    <div className="border-t bg-background/80 backdrop-blur-xl p-4">
      <div className="max-w-4xl mx-auto">
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {attachments.map((file) => {
              const isImage = file.type.startsWith("image/");
              return (
                <div
                  key={file.id}
                  className="relative group flex items-center gap-2.5 bg-muted/70 rounded-xl px-3 py-2 text-sm border border-border/50 hover:border-border/80 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-background flex items-center justify-center">
                    {isImage && file.url ? (
                      <Image className="h-3.5 w-3.5 text-foreground/70" />
                    ) : (
                      <File className="h-3.5 w-3.5 text-foreground/70" />
                    )}
                  </div>
                  <span className="max-w-[180px] truncate font-medium text-sm">{file.name}</span>
                  <span className="text-xs text-muted-foreground/80">
                    {formatFileSize(file.size)}
                  </span>
                  <button
                    onClick={() => onRemoveAttachment(file.id)}
                    className="ml-1 opacity-0 group-hover:opacity-100 transition-opacity w-5 h-5 rounded-full hover:bg-muted-foreground/10 flex items-center justify-center"
                  >
                    <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div
          className={cn(
            "relative rounded-2xl border border-border bg-card transition-all duration-200",
            "focus-within:border-primary/30 focus-within:ring-4 focus-within:ring-primary/10",
            "hover:border-border/70",
            "medium-shadow"
          )}
        >
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            rows={1}
            className="resize-none border-0 bg-transparent px-4 py-3.5 focus-visible:ring-0 focus-visible:outline-none text-[14.5px] leading-relaxed placeholder:text-muted-foreground/50 overflow-y-auto"
          />

          <div className="flex items-center justify-between px-3 pb-3">
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-xl"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isLoading}
                  >
                    <Paperclip className="h-[18px] w-[18px]" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">上传文件</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-xl",
                      showWebSearch && "text-primary bg-primary/10 hover:bg-primary/15"
                    )}
                    onClick={onWebSearch}
                    disabled={isLoading}
                  >
                    <Globe className="h-[18px] w-[18px]" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">联网搜索</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-xl",
                      showKnowledgeBase && "text-primary bg-primary/10 hover:bg-primary/15"
                    )}
                    onClick={onKnowledgeBase}
                    disabled={isLoading}
                  >
                    <BookOpen className="h-[18px] w-[18px]" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">知识库</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-xl",
                      isVoiceRecording && "text-rose-500 bg-rose-500/10 hover:bg-rose-500/15"
                    )}
                    onClick={onVoiceInput}
                    disabled={isLoading}
                  >
                    <Mic className={cn("h-[18px] w-[18px]", isVoiceRecording && "animate-pulse")} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {isVoiceRecording ? "停止录音" : "语音输入"}
                </TooltipContent>
              </Tooltip>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1 text-[11px] text-muted-foreground/60">
                <span>Enter 发送</span>
                <CornerDownLeft className="h-3 w-3" />
                <span>Shift+Enter 换行</span>
              </div>

              {isLoading ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon"
                      className="h-9 w-9 bg-rose-500 hover:bg-rose-500/90 text-white rounded-xl shadow-sm"
                      onClick={onStop}
                    >
                      <StopCircle className="h-4.5 w-4.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">停止生成</TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon"
                      className={cn(
                        "h-9 w-9 rounded-xl transition-all duration-200",
                        canSend
                          ? "gradient-primary hover:opacity-90 text-primary-foreground shadow-md hover:shadow-lg"
                          : "bg-muted/70 text-muted-foreground cursor-not-allowed"
                      )}
                      onClick={canSend ? onSend : undefined}
                      disabled={!canSend}
                    >
                      <SendHorizontal className="h-[18px] w-[18px]" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">发送消息</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          onFileSelect(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
