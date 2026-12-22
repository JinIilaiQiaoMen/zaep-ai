"use client";

import { useMemo } from "react";
import { FileText, Zap, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RetrievalResultItem, RetrievalScoreDistribution } from "./types";

interface SearchTestPanelProps {
  results: RetrievalResultItem[];
  searchTime?: number | null;
  className?: string;
}

export function SearchTestPanel({ results, searchTime, className }: SearchTestPanelProps) {
  const distribution = useMemo<RetrievalScoreDistribution>(() => {
    const ranges = [
      { min: 90, max: 100, label: "高度相关", count: 0 },
      { min: 70, max: 90, label: "相关", count: 0 },
      { min: 50, max: 70, label: "弱相关", count: 0 },
      { min: 0, max: 50, label: "低相关", count: 0 },
    ];

    const byDocumentMap = new Map<string, { count: number; totalScore: number }>();

    for (const result of results) {
      const score = Math.min(100, Math.max(0, result.score));
      const range = ranges.find((r) => score >= r.min && score < r.max) || ranges[ranges.length - 1];
      range.count++;

      const existing = byDocumentMap.get(result.documentName) || { count: 0, totalScore: 0 };
      existing.count++;
      existing.totalScore += score;
      byDocumentMap.set(result.documentName, existing);
    }

    const byDocument = Array.from(byDocumentMap.entries())
      .map(([documentName, data]) => ({
        documentName,
        count: data.count,
        avgScore: data.totalScore / data.count,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);

    return { ranges, byDocument };
  }, [results]);

  if (results.length === 0 && searchTime === null) {
    return null;
  }

  const formatSearchTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <div className={cn("space-y-5", className)}>
      {/* 顶部统计 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="返回结果"
          value={String(results.length)}
          icon={<Search className="h-4 w-4" />}
        />
        {searchTime !== null && searchTime !== undefined && (
          <StatCard
            label="检索耗时"
            value={formatSearchTime(searchTime)}
            icon={<Zap className="h-4 w-4" />}
          />
        )}
        <StatCard
          label="平均相关度"
          value={results.length > 0
            ? `${(results.reduce((s, r) => s + r.score, 0) / results.length).toFixed(1)}%`
            : "-"}
          icon={<FileText className="h-4 w-4" />}
        />
        <StatCard
          label="高度相关"
          value={String(distribution.ranges[0].count)}
          icon={<Zap className="h-4 w-4" />}
          highlight
        />
      </div>

      {/* 相似度热力图 */}
      {results.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium">相关度分布</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {distribution.ranges.map((range) => (
              <div
                key={range.label}
                className={cn(
                  "rounded-lg border p-3 text-center transition-colors",
                  range.count > 0 ? "bg-muted/50" : "bg-muted/20 opacity-60"
                )}
              >
                <div className="text-2xl font-bold">{range.count}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{range.label}</div>
                <div className="text-xs text-muted-foreground">{range.min}-{range.max}%</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 文档来源分布 */}
      {distribution.byDocument.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium">来源文档</h4>
          <div className="space-y-2">
            {distribution.byDocument.map((doc) => (
              <div
                key={doc.documentName}
                className="flex items-center justify-between p-2 rounded-md border bg-muted/30"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="text-sm truncate">{doc.documentName}</span>
                  <Badge variant="secondary" className="text-xs shrink-0">{doc.count} 片段</Badge>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        doc.avgScore >= 70 ? "bg-green-500" : doc.avgScore >= 50 ? "bg-yellow-500" : "bg-red-500"
                      )}
                      style={{ width: `${Math.min(100, doc.avgScore)}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground w-10 text-right">
                    {doc.avgScore.toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  highlight,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className={cn(
      "rounded-lg border p-3",
      highlight ? "bg-primary/5 border-primary/20" : "bg-muted/30"
    )}>
      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <div className={cn("text-xl font-bold", highlight && "text-primary")}>{value}</div>
    </div>
  );
}
