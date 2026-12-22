/**
 * RAG 重排序器
 *
 * 支持多种重排序策略：
 *  - 关键词重排序（轻量，无额外依赖）
 *  - BGE-Rerank 模型（生产级，需要外部 API）
 *  - 交叉编码器（CrossEncoder）
 */

import { SearchResult } from "./types";

export type RerankStrategy = "keyword" | "bge" | "cross_encoder" | "llm";

export interface RerankConfig {
  strategy: RerankStrategy;
  enabled: boolean;
  topN?: number;
  model?: string;
  apiUrl?: string;
  apiKey?: string;
}

export class Reranker {
  private config: Required<RerankConfig>;

  constructor(config?: Partial<RerankConfig>) {
    this.config = {
      strategy: config?.strategy ?? "keyword",
      enabled: config?.enabled ?? false,
      topN: config?.topN ?? 10,
      model: config?.model ?? "bge-reranker-base",
      apiUrl: config?.apiUrl ?? "",
      apiKey: config?.apiKey ?? "",
    };
  }

  async rerank(
    query: string,
    results: SearchResult[],
    topN?: number
  ): Promise<SearchResult[]> {
    if (!this.config.enabled || results.length <= 1) {
      return results;
    }

    const n = topN ?? this.config.topN ?? results.length;

    switch (this.config.strategy) {
      case "keyword":
        return this.rerankByKeyword(query, results, n);
      case "bge":
      case "cross_encoder":
        return this.rerankByModel(query, results, n);
      case "llm":
        return this.rerankByLLM(query, results, n);
      default:
        return this.rerankByKeyword(query, results, n);
    }
  }

  private rerankByKeyword(
    query: string,
    results: SearchResult[],
    topN: number
  ): SearchResult[] {
    const keywords = this.extractKeywords(query);
    if (keywords.length === 0) return results.slice(0, topN);

    const reranked = results.map((result) => {
      const content = result.chunk.content.toLowerCase();
      let keywordScore = 0;

      for (const keyword of keywords) {
        const lowerKeyword = keyword.toLowerCase();
        if (content.includes(lowerKeyword)) {
          keywordScore += 0.1;
          const occurrences = content.split(lowerKeyword).length - 1;
          keywordScore += Math.min(occurrences * 0.02, 0.1);
        }
      }

      return {
        ...result,
        score: result.score * 0.7 + keywordScore * 0.3,
      };
    });

    reranked.sort((a, b) => b.score - a.score);
    return reranked.slice(0, topN);
  }

  private async rerankByModel(
    query: string,
    results: SearchResult[],
    topN: number
  ): Promise<SearchResult[]> {
    if (!this.config.apiUrl) {
      return this.rerankByKeyword(query, results, topN);
    }

    try {
      const texts = results.map((r) => r.chunk.content);

      const response = await fetch(this.config.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: this.config.model,
          query,
          documents: texts,
        }),
      });

      if (!response.ok) {
        console.warn("[Reranker] API call failed, falling back to keyword rerank");
        return this.rerankByKeyword(query, results, topN);
      }

      const data = await response.json();

      if (data.scores && Array.isArray(data.scores)) {
        const scored = results.map((result, index) => ({
          ...result,
          score: data.scores[index] ?? result.score,
        }));

        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, topN);
      }

      return results.slice(0, topN);
    } catch (error) {
      console.warn("[Reranker] Rerank failed:", error);
      return this.rerankByKeyword(query, results, topN);
    }
  }

  private async rerankByLLM(
    query: string,
    results: SearchResult[],
    topN: number
  ): Promise<SearchResult[]> {
    return this.rerankByKeyword(query, results, topN);
  }

  private extractKeywords(query: string): string[] {
    const stopWords = new Set([
      "的", "是", "在", "了", "和", "与", "或", "等", "也", "都",
      "the", "a", "an", "is", "are", "was", "were", "be", "been",
      "and", "or", "but", "in", "on", "at", "to", "for", "of",
      "什么", "怎么", "如何", "为什么", "哪里", "哪个", "谁",
      "what", "how", "why", "where", "which", "who",
    ]);

    const words = query
      .toLowerCase()
      .split(/[\s,，。！？.!?;:；：、]+/)
      .filter((word) => word.length >= 2 && !stopWords.has(word));

    return [...new Set(words)];
  }

  updateConfig(config: Partial<RerankConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): RerankConfig {
    return { ...this.config };
  }
}

export default Reranker;
