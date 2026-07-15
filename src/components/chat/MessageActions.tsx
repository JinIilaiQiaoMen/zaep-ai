"use client";

import { useState } from "react";
import { Copy, Check, RefreshCw, Edit3, Trash2, ThumbsUp, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MessageActionsProps {
  content: string;
  role: "user" | "assistant";
  onRegenerate?: () => void;
  onEdit?: (newContent: string) => void;
  onDelete?: () => void;
  onCopy?: () => void;
  className?: string;
}

export function MessageActions({
  content,
  role,
  onRegenerate,
  onEdit,
  onDelete,
  onCopy,
  className,
}: MessageActionsProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(content);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      onCopy?.();
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Copy failed:", e);
    }
  };

  const handleSaveEdit = () => {
    onEdit?.(editContent);
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setEditContent(content);
    setIsEditing(false);
  };

  const handleFeedback = (type: "up" | "down") => {
    setFeedback(feedback === type ? null : type);
  };

  if (isEditing) {
    return (
      <div className="flex items-center gap-2 mt-2">
        <textarea
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          className="flex-1 p-2 text-sm border rounded-md resize-none min-h-[80px] focus:outline-none focus:ring-2 focus:ring-primary/20"
          autoFocus
        />
        <div className="flex flex-col gap-2">
          <Button size="sm" onClick={handleSaveEdit}>
            保存
          </Button>
          <Button size="sm" variant="secondary" onClick={handleCancelEdit}>
            取消
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1 mt-1 opacity-0 group-hover:opacity-100 transition-opacity", className)}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        onClick={handleCopy}
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 mr-1 text-green-500" />
        ) : (
          <Copy className="w-3.5 h-3.5 mr-1" />
        )}
        {copied ? "已复制" : "复制"}
      </Button>

      {role === "assistant" && onRegenerate && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onRegenerate}
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1" />
          重新生成
        </Button>
      )}

      {role === "user" && onEdit && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={() => setIsEditing(true)}
        >
          <Edit3 className="w-3.5 h-3.5 mr-1" />
          编辑
        </Button>
      )}

      {role === "assistant" && (
        <>
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-7 px-2 text-xs", feedback === "up" && "text-green-500")}
            onClick={() => handleFeedback("up")}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-7 px-2 text-xs", feedback === "down" && "text-red-500")}
            onClick={() => handleFeedback("down")}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
          </Button>
        </>
      )}

      {onDelete && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs hover:text-red-500"
          onClick={onDelete}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      )}
    </div>
  );
}

export default MessageActions;
