"use client";

import { useState } from "react";
import {
  BookOpen,
  FileText,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface Citation {
  index: number;
  documentName: string;
  knowledgeBaseId?: string;
  score?: number;
  content?: string;
  sourceUrl?: string;
}

interface CitationListProps {
  citations: Citation[];
  className?: string;
}

export function CitationList({ citations, className }: CitationListProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (!citations || citations.length === 0) {
    return null;
  }

  const toggleExpand = (index: number) => {
    setExpandedIndex(expandedIndex === index ? null : index);
  };

  return (
    <div className={cn("mt-4 space-y-2", className)}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <BookOpen className="w-4 h-4" />
        <span>参考来源（{citations.length}）</span>
      </div>

      <div className="grid gap-2">
        {citations.map((citation) => (
          <div
            key={citation.index}
            className="border rounded-lg overflow-hidden transition-colors hover:border-primary/30"
          >
            <button
              className="w-full flex items-start justify-between p-3 text-left hover:bg-muted/50"
              onClick={() => toggleExpand(citation.index)}
            >
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 text-primary text-xs flex items-center justify-center font-medium">
                  {citation.index}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate flex items-center gap-2">
                    <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                    <span className="truncate">{citation.documentName}</span>
                  </div>
                  {citation.score !== undefined && (
                    <div className="text-xs text-muted-foreground mt-1">
                      相关度: {(citation.score * 100).toFixed(1)}%
                    </div>
                  )}
                </div>
              </div>
              <div className="flex-shrink-0 ml-2">
                {expandedIndex === citation.index ? (
                  <ChevronUp className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-muted-foreground" />
                )}
              </div>
            </button>

            {expandedIndex === citation.index && citation.content && (
              <div className="px-3 pb-3">
                <div className="p-3 bg-muted/30 rounded-md text-sm text-muted-foreground whitespace-pre-wrap border-l-2 border-primary/30">
                  {citation.content}
                </div>
                {citation.sourceUrl && (
                  <a
                    href={citation.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-xs text-primary hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    查看原文
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default CitationList;
