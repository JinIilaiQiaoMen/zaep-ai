"use client";

import { useMemo } from "react";
import SafeMarkdown from "./SafeMarkdown";
import { cn } from "@/lib/utils";

interface StreamingMessageProps {
  content: string;
  isStreaming: boolean;
  className?: string;
  isUser?: boolean;
}

function preprocessMarkdown(content: string): string {
  if (!content || !content.includes("|")) return content;

  const lines = content.split("\n");
  const processedLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {
      processedLines.push(line);
      continue;
    }

    const pipeCount = (trimmed.match(/\|/g) || []).length;
    if (pipeCount < 4) {
      processedLines.push(line);
      continue;
    }

    const cells = trimmed.split("|").slice(1, -1);
    if (cells.length < 3) {
      processedLines.push(line);
      continue;
    }

    const separatorIndices: number[] = [];
    for (let j = 0; j < cells.length; j++) {
      if (/^\s*:?-{2,}:?\s*$/.test(cells[j])) {
        separatorIndices.push(j);
      }
    }

    if (separatorIndices.length < 2) {
      processedLines.push(line);
      continue;
    }

    let headerColCount = 0;
    let firstSepIdx = separatorIndices[0];

    for (let j = 0; j < firstSepIdx; j++) {
      if (cells[j].trim() !== "") {
        headerColCount++;
      }
    }

    if (headerColCount < 2) {
      processedLines.push(line);
      continue;
    }

    const sepCount = separatorIndices.length;
    if (sepCount < headerColCount) {
      processedLines.push(line);
      continue;
    }

    const totalCellsAfterHeader = cells.length - firstSepIdx;
    const expectedRows = Math.ceil(totalCellsAfterHeader / headerColCount);
    if (expectedRows < 1) {
      processedLines.push(line);
      continue;
    }

    const rows: string[][] = [];
    let currentRow: string[] = [];
    let headerBuilt = false;

    for (let j = 0; j < firstSepIdx; j++) {
      if (cells[j].trim() !== "" || currentRow.length < headerColCount - 1) {
        currentRow.push(cells[j]);
      }
      if (currentRow.length === headerColCount) {
        break;
      }
    }

    while (currentRow.length < headerColCount) {
      currentRow.push("");
    }
    rows.push([...currentRow]);
    currentRow = [];
    headerBuilt = true;

    let sepIdx = 0;
    for (let j = firstSepIdx; j < firstSepIdx + headerColCount && j < cells.length; j++) {
      currentRow.push(cells[j]);
      sepIdx++;
    }
    while (currentRow.length < headerColCount) {
      currentRow.push("---");
    }
    rows.push([...currentRow]);
    currentRow = [];

    let dataIdx = firstSepIdx + headerColCount;
    while (dataIdx < cells.length) {
      currentRow.push(cells[dataIdx]);
      dataIdx++;

      if (currentRow.length === headerColCount) {
        rows.push([...currentRow]);
        currentRow = [];
      }
    }

    if (currentRow.length > 0) {
      while (currentRow.length < headerColCount) {
        currentRow.push("");
      }
      rows.push(currentRow);
    }

    if (rows.length >= 2) {
      for (const row of rows) {
        processedLines.push("|" + row.join("|") + "|");
      }
      continue;
    }

    processedLines.push(line);
  }

  return processedLines.join("\n");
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
  const processedContent = useMemo(() => {
    return preprocessMarkdown(content || "");
  }, [content]);

  const hasMarkdown = useMemo(() => {
    if (!processedContent) return false;
    return processedContent.includes("`") ||
      processedContent.includes("*") ||
      processedContent.includes("#") ||
      processedContent.includes("|") ||
      processedContent.includes("\n-") ||
      processedContent.includes("```") ||
      processedContent.includes("\n\n") ||
      processedContent.includes("> ") ||
      processedContent.includes("**") ||
      processedContent.includes("__");
  }, [processedContent]);

  if (!processedContent) {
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
          <style>{`
            .prose table {
              border-collapse: collapse;
              width: 100%;
              margin: 1rem 0;
              font-size: 0.875rem;
              border-radius: 0.75rem;
              overflow: hidden;
              box-shadow: 0 1px 3px rgba(0,0,0,0.05);
            }
            .prose thead {
              background: linear-gradient(135deg, hsl(221, 83%, 53%) 0%, hsl(224, 76%, 48%) 100%);
            }
            .prose thead th {
              color: white;
              font-weight: 600;
              padding: 0.75rem 1rem;
              text-align: left;
              border: none;
              white-space: nowrap;
              letter-spacing: 0.01em;
            }
            .prose tbody tr {
              transition: background-color 0.15s ease;
            }
            .prose tbody tr:nth-child(even) {
              background-color: hsl(210, 40%, 96%);
            }
            .dark .prose tbody tr:nth-child(even),
            .prose-invert tbody tr:nth-child(even) {
              background-color: rgba(255,255,255,0.06);
            }
            .prose tbody tr:hover {
              background-color: hsl(210, 40%, 94%);
            }
            .dark .prose tbody tr:hover,
            .prose-invert tbody tr:hover {
              background-color: rgba(255,255,255,0.1);
            }
            .prose tbody td {
              padding: 0.625rem 1rem;
              border-bottom: 1px solid hsl(214, 32%, 91%);
              border-right: 1px solid hsl(214, 32%, 91%);
              vertical-align: middle;
            }
            .dark .prose tbody td,
            .prose-invert tbody td {
              border-bottom-color: rgba(255,255,255,0.1);
              border-right-color: rgba(255,255,255,0.1);
            }
            .prose tbody td:last-child {
              border-right: none;
            }
            .prose tbody tr:last-child td {
              border-bottom: none;
            }
            .prose-invert table {
              box-shadow: 0 1px 3px rgba(0,0,0,0.15);
            }
            .prose-invert thead {
              background: linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.15) 100%);
            }
            .prose h1 {
              font-size: 1.5rem;
              font-weight: 700;
              margin-top: 1.5rem;
              margin-bottom: 0.75rem;
              letter-spacing: -0.02em;
            }
            .prose h2 {
              font-size: 1.25rem;
              font-weight: 600;
              margin-top: 1.25rem;
              margin-bottom: 0.625rem;
              letter-spacing: -0.01em;
              padding-bottom: 0.375rem;
              border-bottom: 1px solid hsl(214, 32%, 91%);
            }
            .dark .prose h2,
            .prose-invert h2 {
              border-bottom-color: rgba(255,255,255,0.15);
            }
            .prose h3 {
              font-size: 1.0625rem;
              font-weight: 600;
              margin-top: 1rem;
              margin-bottom: 0.5rem;
              letter-spacing: -0.01em;
            }
            .prose h4 {
              font-size: 1rem;
              font-weight: 600;
              margin-top: 0.875rem;
              margin-bottom: 0.375rem;
            }
            .prose p {
              margin-top: 0.5rem;
              margin-bottom: 0.5rem;
              line-height: 1.75;
            }
            .prose ul, .prose ol {
              margin-top: 0.5rem;
              margin-bottom: 0.5rem;
              padding-left: 1.5rem;
            }
            .prose li {
              margin-top: 0.25rem;
              margin-bottom: 0.25rem;
            }
            .prose hr {
              margin: 1.25rem 0;
              border-color: hsl(214, 32%, 91%);
            }
            .dark .prose hr,
            .prose-invert hr {
              border-color: rgba(255,255,255,0.15);
            }
            .prose blockquote {
              margin: 0.875rem 0;
              padding-left: 1rem;
              border-left-width: 3px;
              border-left-color: hsl(221, 83%, 53%);
              font-style: italic;
              color: inherit;
              opacity: 0.85;
            }
            .prose-invert blockquote {
              border-left-color: rgba(255,255,255,0.5);
            }
            .prose a {
              color: hsl(221, 83%, 53%);
              text-decoration: none;
              font-weight: 500;
            }
            .prose-invert a {
              color: rgba(255,255,255,0.9);
              text-decoration: underline;
            }
            .prose a:hover {
              text-decoration: underline;
            }
            .prose strong {
              font-weight: 600;
            }
            .prose code {
              font-family: 'JetBrains Mono', 'Roboto Mono', monospace;
            }
          `}</style>
          <SafeMarkdown
            content={processedContent}
            components={{
              code: ({ className, children, ...props }: any) => {
                const isBlock = className || String(children).includes("\n");
                if (isBlock) {
                  return <CodeBlock className={className}>{children}</CodeBlock>;
                }
                return (
                  <code className={cn("px-1.5 py-0.5 rounded-md text-[13px] font-mono bg-muted/70 border border-border/40", className)} {...props}>
                    {children}
                  </code>
                );
              },
              table: ({ children, ...props }: any) => (
                <div className="overflow-x-auto my-4 rounded-xl border border-border/40 shadow-sm">
                  <table className="min-w-full border-collapse text-sm" {...props}>
                    {children}
                  </table>
                </div>
              ),
              th: ({ children, ...props }: any) => (
                <th className="px-4 py-3 font-semibold text-left text-sm bg-gradient-to-r from-primary to-primary/90 text-white first:rounded-tl-xl last:rounded-tr-xl" {...props}>
                  {children}
                </th>
              ),
              td: ({ children, ...props }: any) => (
                <td className="px-4 py-2.5 text-sm border-b border-border/40 last:border-r-0 align-middle" {...props}>
                  {children}
                </td>
              ),
              tr: ({ children, ...props }: any) => (
                <tr className="hover:bg-muted/50 transition-colors even:bg-muted/30" {...props}>
                  {children}
                </tr>
              ),
              thead: ({ children, ...props }: any) => (
                <thead className="bg-gradient-to-r from-primary to-primary/90" {...props}>
                  {children}
                </thead>
              ),
              tbody: ({ children, ...props }: any) => (
                <tbody className="divide-y divide-border/40" {...props}>
                  {children}
                </tbody>
              ),
              blockquote: ({ children, ...props }: any) => (
                <blockquote className="border-l-4 border-primary pl-4 py-1.5 my-3 text-foreground/75 italic bg-primary/[0.02] rounded-r-lg" {...props}>
                  {children}
                </blockquote>
              ),
              hr: ({ ...props }: any) => (
                <hr className="my-6 border-t border-border/60" {...props} />
              ),
              ul: ({ children, ...props }: any) => (
                <ul className="list-disc pl-6 my-3 space-y-1" {...props}>
                  {children}
                </ul>
              ),
              ol: ({ children, ...props }: any) => (
                <ol className="list-decimal pl-6 my-3 space-y-1" {...props}>
                  {children}
                </ol>
              ),
              li: ({ children, ...props }: any) => (
                <li className="leading-relaxed" {...props}>
                  {children}
                </li>
              ),
              h1: ({ children, ...props }: any) => (
                <h1 className="text-xl font-bold mt-5 mb-3 tracking-tight" {...props}>
                  {children}
                </h1>
              ),
              h2: ({ children, ...props }: any) => (
                <h2 className="text-lg font-semibold mt-4 mb-2.5 tracking-tight pb-2 border-b border-border/50" {...props}>
                  {children}
                </h2>
              ),
              h3: ({ children, ...props }: any) => (
                <h3 className="text-base font-semibold mt-3.5 mb-2 tracking-tight" {...props}>
                  {children}
                </h3>
              ),
              p: ({ children, ...props }: any) => (
                <p className="my-2.5 leading-relaxed text-[14.5px]" {...props}>
                  {children}
                </p>
              ),
            }}
          />
        </div>
      ) : (
        <div className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed">
          {processedContent}
        </div>
      )}

      {isStreaming && (
        <span className="inline-block ml-0.5 w-[2px] h-[18px] bg-primary/70 animate-pulse-stream rounded-sm" />
      )}
    </div>
  );
}
