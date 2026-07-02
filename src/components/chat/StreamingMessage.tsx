"use client";

import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface StreamingMessageProps {
  content: string;
  isStreaming: boolean;
  className?: string;
  isUser?: boolean;
}

function CodeBlock({ children, className, ...props }: React.HTMLAttributes<HTMLElement> & { children?: React.ReactNode }) {
  const match = /language-(\w+)/.exec(className || "");
  const lang = match ? match[1] : "";
  const codeStr = String(children).replace(/\n$/, "");

  return (
    <div className="relative group/code rounded-lg overflow-hidden border border-border/40 my-3">
      {lang && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-muted/60 border-b border-border/30">
          <span className="text-[11px] font-medium text-muted-foreground/70">{lang}</span>
          <button
            className="text-[11px] text-muted-foreground/60 hover:text-foreground transition-colors opacity-0 group-hover/code:opacity-100"
            onClick={() => navigator.clipboard.writeText(codeStr)}
          >
            复制
          </button>
        </div>
      )}
      <pre className="bg-muted/50 p-3 overflow-x-auto text-sm font-mono leading-relaxed">
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
}

export default function StreamingMessage({
  content,
  isStreaming,
  className,
  isUser = false,
}: StreamingMessageProps) {
  const hasMarkdown = useMemo(() => {
    if (!content) return false;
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
  }, [content]);

  if (!content) {
    if (isStreaming) {
      return (
        <div className={cn("flex items-center gap-2", className)}>
          <div className="flex gap-1">
            <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: "0ms" }} />
            <div className="w-2 h-2 rounded-full bg-primary/50 animate-bounce" style={{ animationDelay: "150ms" }} />
            <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        </div>
      );
    }
    return null;
  }

  return (
    <div className={cn("relative", className)}>
      {hasMarkdown ? (
        <div className={cn(
          "prose prose-sm max-w-none",
          isUser
            ? "prose-invert prose-headings:text-primary-foreground prose-strong:text-primary-foreground prose-code:bg-primary-foreground/15 prose-code:text-primary-foreground prose-pre:bg-black/20 prose-blockquote:border-primary-foreground/30 prose-blockquote:text-primary-foreground/80"
            : "prose-slate dark:prose-invert prose-headings:text-foreground prose-strong:text-foreground prose-code:bg-muted prose-code:text-foreground prose-pre:bg-muted/60 prose-blockquote:border-primary/30"
        )}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ node, inline, className, children, ...props }) {
                if (!inline && (className || String(children).includes("\n"))) {
                  return <CodeBlock className={className}>{children}</CodeBlock>;
                }
                return (
                  <code className={cn("px-1.5 py-0.5 rounded-md text-[13px] font-mono", className)} {...props}>
                    {children}
                  </code>
                );
              },
              table({ children, ...props }) {
                return (
                  <div className="overflow-x-auto my-4">
                    <table className={cn("min-w-full border-collapse border border-border/50", "text-sm")} {...props}>
                      {children}
                    </table>
                  </div>
                );
              },
              th({ children, ...props }) {
                return (
                  <th className={cn("border border-border/50 px-3 py-2 bg-muted/60 font-semibold text-left text-sm")} {...props}>
                    {children}
                  </th>
                );
              },
              td({ children, ...props }) {
                return (
                  <td className={cn("border border-border/50 px-3 py-2 text-sm")} {...props}>
                    {children}
                  </td>
                );
              },
              blockquote({ children, ...props }) {
                return (
                  <blockquote className={cn("border-l-3 pl-4 py-1 my-3 text-foreground/70 italic")} {...props}>
                    {children}
                  </blockquote>
                );
              },
            }}
          >
            {content}
          </ReactMarkdown>
        </div>
      ) : (
        <div className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">
          {content}
        </div>
      )}

      {/* Streaming cursor */}
      {isStreaming && (
        <span className="inline-block ml-0.5 w-[2px] h-[18px] bg-primary/70 animate-pulse-stream rounded-sm" />
      )}
    </div>
  );
}
