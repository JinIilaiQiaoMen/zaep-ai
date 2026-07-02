"use client";

import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Percent,
  FileText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface Citation {
  id: number;
  title: string;
  page?: number;
  similarity: number;
  snippet: string;
}

interface CitationCardProps {
  citations: Citation[];
  onViewOriginal?: (citationId: number) => void;
}

export default function CitationCard({
  citations,
  onViewOriginal,
}: CitationCardProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [showAll, setShowAll] = useState(false);

  const toggleExpand = (id: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const visibleCitations = showAll ? citations : citations.slice(0, 3);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 space-y-2">
      {/* Header */}
      <div className="flex items-center gap-2 px-1">
        <BookOpen className="h-3.5 w-3.5 text-primary/70" />
        <span className="text-xs font-medium text-foreground/80">
          引用来源
        </span>
        <Badge variant="secondary" className="text-[10px] h-5 px-1.5 font-normal bg-primary/10 text-primary border-0">
          {citations.length}
        </Badge>
      </div>

      {/* Citation list */}
      <div className="space-y-1.5">
        {visibleCitations.map((citation) => (
          <div
            key={citation.id}
            className={cn(
              "rounded-xl border border-border/50 bg-card/60 overflow-hidden",
              "hover:border-primary/20 transition-colors"
            )}
          >
            {/* Citation header */}
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-muted/30 transition-colors"
              onClick={() => toggleExpand(citation.id)}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary text-xs font-bold flex-shrink-0">
                  {citation.id}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground/90 truncate">
                    {citation.title}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {citation.page && (
                      <span className="text-[11px] text-muted-foreground/70 flex items-center gap-0.5">
                        <FileText className="h-2.5 w-2.5" />
                        第{citation.page}页
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground/70 flex items-center gap-0.5">
                      <Percent className="h-2.5 w-2.5" />
                      相似度 {(citation.similarity * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {expandedIds.has(citation.id)
                  ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                  : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                }
              </div>
            </div>

            {/* Expanded snippet */}
            {expandedIds.has(citation.id) && (
              <div className="px-3 pb-3 pt-1 border-t border-border/30">
                <p className="text-sm text-foreground/70 leading-relaxed whitespace-pre-wrap">
                  {citation.snippet}
                </p>
                {onViewOriginal && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2 h-7 text-xs gap-1.5 text-primary/80 hover:text-primary"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewOriginal(citation.id);
                    }}
                  >
                    <ExternalLink className="h-3 w-3" />
                    查看原文
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Show more/less toggle */}
      {citations.length > 3 && (
        <button
          className="text-xs text-primary/70 hover:text-primary transition-colors flex items-center gap-1 px-1"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? (
            <>
              <ChevronUp className="h-3 w-3" />
              收起更多引用
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              展示全部 {citations.length} 个引用
            </>
          )}
        </button>
      )}
    </div>
  );
}

/**
 * Utility: Process content text to render inline citation markers [1][2] as superscript links
 */
export function processCitationMarkers(content: string, citations: Citation[]): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /\[(\d+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    // Add text before the citation marker
    if (match.index > lastIndex) {
      parts.push(content.slice(lastIndex, match.index));
    }

    const citationNum = parseInt(match[1], 10);
    const citation = citations.find(c => c.id === citationNum);

    parts.push(
      <sup
        key={`cite-${citationNum}-${match.index}`}
        className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-md bg-primary/15 text-primary text-[10px] font-bold cursor-pointer hover:bg-primary/25 transition-colors"
        title={citation ? `${citation.title} (相似度: ${(citation.similarity * 100).toFixed(1)}%)` : `引用 [${citationNum}]`}
      >
        {citationNum}
      </sup>
    );

    lastIndex = match.index + match[0].length;
  }

  // Add remaining text
  if (lastIndex < content.length) {
    parts.push(content.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [content];
}
