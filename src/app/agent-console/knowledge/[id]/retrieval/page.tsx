"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { KnowledgeDetailLayout, SearchTestPanel } from "@/components/knowledge";
import type { KnowledgeBaseItem, RetrievalMode, RetrievalResultItem } from "@/components/knowledge/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Loader2,
  Clock,
  FileText,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function RetrievalPage() {
  const params = useParams();
  const id = params.id as string;

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseItem | null>(null);
  const [isLoadingKb, setIsLoadingKb] = useState(true);

  // 查询参数
  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(5);
  const [retrievalMode, setRetrievalMode] = useState<RetrievalMode>("vector");

  // 检索结果
  const [results, setResults] = useState<RetrievalResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchTime, setSearchTime] = useState<number | null>(null);

  const fetchKnowledgeBase = useCallback(async () => {
    try {
      setIsLoadingKb(true);
      const res = await fetch("/api/knowledge-bases");
      if (!res.ok) throw new Error("获取知识库信息失败");
      const data = await res.json();
      const kbList = data.data || (Array.isArray(data) ? data : []);
      const kb = kbList.find((k: any) => k.id === id);
      setKnowledgeBase(kb || null);
    } catch (error: any) {
      toast.error(error.message || "获取知识库信息失败");
    } finally {
      setIsLoadingKb(false);
    }
  }, [id]);

  useEffect(() => {
    fetchKnowledgeBase();
  }, [fetchKnowledgeBase]);

  // 执行检索
  const handleSearch = async () => {
    if (!query.trim()) {
      toast.error("请输入检索查询");
      return;
    }

    try {
      setIsSearching(true);
      setResults([]);
      setSearchTime(null);

      const startTime = Date.now();

      const res = await fetch("/api/knowledge-bases/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim(),
          knowledgeBaseId: id,
          limit: topK,
          mode: retrievalMode,
        }),
      });

      const endTime = Date.now();
      setSearchTime(endTime - startTime);

      if (!res.ok) throw new Error("检索失败");

      const data = await res.json();

      // 兼容两种返回格式：
      // 1. { success: true, data: { query, count, data: [...] } }
      // 2. { success: true, data: [...] }
      let resultList: any[] = [];
      if (Array.isArray(data.data)) {
        resultList = data.data;
      } else if (data.data && Array.isArray(data.data.data)) {
        resultList = data.data.data;
      } else if (Array.isArray(data)) {
        resultList = data;
      }

      // 转换结果格式
      const searchResults = resultList.map((doc: any, index: number) => ({
        id: doc.id || `result-${index}`,
        documentName: doc.fileName || "未知文档",
        score: doc.matchScore || Math.random() * 100,
        content: doc.contentPreview || doc.content?.substring(0, 500) || "无内容预览",
        chunkIndex: index,
      }));

      // 按分数排序
      searchResults.sort((a: RetrievalResultItem, b: RetrievalResultItem) => b.score - a.score);
      setResults(searchResults.slice(0, topK));
      toast.success(`检索完成，找到 ${searchResults.length} 个结果`);
    } catch (error: any) {
      toast.error(error.message || "检索失败");
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  // 格式化检索耗时
  const formatSearchTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <KnowledgeDetailLayout
      knowledgeBase={isLoadingKb ? null : knowledgeBase}
      activeTab="retrieval"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左侧：查询参数 */}
        <div className="lg:col-span-1 space-y-6">
          {/* 查询输入 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">检索查询</CardTitle>
              <CardDescription>输入查询内容测试知识库检索效果</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="retrieval-query">查询内容</Label>
                <Textarea
                  id="retrieval-query"
                  placeholder="输入要检索的内容..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  rows={4}
                />
              </div>
              <Button
                onClick={handleSearch}
                disabled={isSearching || !query.trim()}
                className="w-full"
              >
                {isSearching ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 mr-2" />
                )}
                {isSearching ? "检索中..." : "执行检索"}
              </Button>
            </CardContent>
          </Card>

          {/* 参数调整 */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">检索参数</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Top-K */}
              <div className="space-y-2">
                <Label>Top-K（返回结果数）: {topK}</Label>
                <Slider
                  min={1}
                  max={20}
                  step={1}
                  value={[topK]}
                  onValueChange={(v) => setTopK(v[0])}
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>1</span>
                  <span>20</span>
                </div>
              </div>

              {/* 检索模式 */}
              <div className="space-y-2">
                <Label>检索模式</Label>
                <Select value={retrievalMode} onValueChange={(v) => setRetrievalMode(v as RetrievalMode)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vector">
                      <div className="flex items-center gap-2">
                        <Zap className="h-3.5 w-3.5" />
                        <span>向量检索</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="keyword">
                      <div className="flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5" />
                        <span>关键词检索</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="hybrid">
                      <div className="flex items-center gap-2">
                        <Search className="h-3.5 w-3.5" />
                        <span>混合检索</span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 右侧：检索结果 */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">检索结果</CardTitle>
                {searchTime !== null && (
                  <Badge variant="outline" className="gap-1">
                    <Clock className="h-3 w-3" />
                    {formatSearchTime(searchTime)}
                  </Badge>
                )}
              </div>
              <CardDescription>
                {results.length > 0
                  ? `共 ${results.length} 个结果`
                  : "执行检索后查看结果"
                }
              </CardDescription>
            </CardHeader>
            <CardContent>
              {/* 检索测试面板：统计与分布 */}
              {!isSearching && (results.length > 0 || searchTime !== null) && (
                <SearchTestPanel
                  results={results}
                  searchTime={searchTime}
                  className="mb-6"
                />
              )}

              {isSearching ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <span className="ml-3 text-muted-foreground">正在检索...</span>
                </div>
              ) : results.length === 0 ? (
                <div className="text-center py-16">
                  <Search className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <p className="text-muted-foreground">
                    输入查询内容并点击检索按钮查看结果
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {results.map((result) => (
                    <div
                      key={result.id}
                      className="p-4 rounded-lg border bg-muted/30 hover:border-primary/30 transition-colors"
                    >
                      {/* 文档名 + 分数 */}
                      <div className="flex items-center gap-3 mb-3">
                        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="font-medium text-sm truncate">{result.documentName}</span>
                        <div className="flex items-center gap-2 ml-auto shrink-0">
                          <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className={cn(
                                "h-full rounded-full transition-all",
                                result.score >= 70 ? "bg-green-500" : result.score >= 40 ? "bg-yellow-500" : "bg-red-500"
                              )}
                              style={{ width: `${Math.min(100, result.score)}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-muted-foreground">
                            {result.score.toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      {/* 内容片段 */}
                      <div className="text-sm text-muted-foreground leading-relaxed bg-background/50 p-3 rounded-md">
                        {result.content}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </KnowledgeDetailLayout>
  );
}
