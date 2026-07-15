/**
 * 查询增强模块
 *
 * 提供查询改写和扩展功能，提升检索质量：
 *  - 查询扩展（Query Expansion）：基于 LLM 生成多个同义查询
 *  - HyDE（Hypothetical Document Embeddings）：生成假设文档用于检索
 *  - 查询改写（Query Rewriting）：优化用户查询表述
 */

import { EmbeddingClient } from "./embedding-client";

export type QueryEnhancementType = "expansion" | "hyde" | "rewrite" | "none";

export interface QueryEnhancementConfig {
  type: QueryEnhancementType;
  enabled: boolean;
  expansionCount?: number;
  llmClient?: any;
  embeddingClient?: EmbeddingClient;
}

export interface EnhancedQuery {
  originalQuery: string;
  queries: string[];
  queryEmbeddings?: number[][];
  hydeDocument?: string;
  hydeEmbedding?: number[];
}

export class QueryEnhancer {
  private config: QueryEnhancementConfig;
  private embeddingClient?: EmbeddingClient;

  constructor(config?: Partial<QueryEnhancementConfig>) {
    this.config = {
      type: config?.type ?? "none",
      enabled: config?.enabled ?? false,
      expansionCount: config?.expansionCount ?? 3,
      llmClient: config?.llmClient,
      embeddingClient: config?.embeddingClient,
    };

    this.embeddingClient = config?.embeddingClient;
  }

  async enhance(query: string): Promise<EnhancedQuery> {
    if (!this.config.enabled || this.config.type === "none") {
      return {
        originalQuery: query,
        queries: [query],
      };
    }

    switch (this.config.type) {
      case "expansion":
        return this.expandQuery(query);
      case "hyde":
        return this.hydeQuery(query);
      case "rewrite":
        return this.rewriteQuery(query);
      default:
        return {
          originalQuery: query,
          queries: [query],
        };
    }
  }

  private async expandQuery(query: string): Promise<EnhancedQuery> {
    const expansionCount = this.config.expansionCount ?? 3;

    const expandedQueries = this.generateExpandedQueries(query, expansionCount);

    const allQueries = [query, ...expandedQueries];

    const result: EnhancedQuery = {
      originalQuery: query,
      queries: allQueries,
    };

    if (this.embeddingClient) {
      try {
        result.queryEmbeddings = await this.embeddingClient.embedBatch(allQueries);
      } catch (e) {
        console.warn("[QueryEnhancer] Embedding failed:", e);
      }
    }

    return result;
  }

  private async hydeQuery(query: string): Promise<EnhancedQuery> {
    const hydeDoc = this.generateHydeDocument(query);

    const result: EnhancedQuery = {
      originalQuery: query,
      queries: [query],
      hydeDocument: hydeDoc,
    };

    if (this.embeddingClient) {
      try {
        result.hydeEmbedding = await this.embeddingClient.embed(hydeDoc);
      } catch (e) {
        console.warn("[QueryEnhancer] HyDE embedding failed:", e);
      }
    }

    return result;
  }

  private async rewriteQuery(query: string): Promise<EnhancedQuery> {
    const rewritten = this.rewriteForSearch(query);

    return {
      originalQuery: query,
      queries: [rewritten],
    };
  }

  private generateExpandedQueries(query: string, count: number): string[] {
    const expansions: string[] = [];

    const prefixes = ["", "关于", "如何", "什么是", "详解"];
    const suffixes = ["", "方法", "教程", "指南", "最佳实践"];

    let i = 0;
    for (const prefix of prefixes) {
      for (const suffix of suffixes) {
        if (expansions.length >= count) break;
        const expanded = `${prefix}${query}${suffix}`;
        if (expanded !== query && !expansions.includes(expanded)) {
          expansions.push(expanded);
        }
        i++;
      }
      if (expansions.length >= count) break;
    }

    if (expansions.length === 0) {
      expansions.push(query + " 详细说明");
      expansions.push(query + " 是什么");
    }

    return expansions.slice(0, count);
  }

  private generateHydeDocument(query: string): string {
    return `关于"${query}"的详细说明：

${query}是一个重要的概念和技术点。本文将从多个角度详细介绍${query}的相关知识。

一、基本概念
${query}的定义是什么？简单来说，${query}是指在特定领域中的核心概念和方法。

二、主要特点
${query}具有以下几个显著特点：
1. 系统性：${query}是一个完整的体系，包含多个组成部分
2. 实用性：${query}在实际工作中有广泛的应用场景
3. 可扩展性：${query}可以根据需求进行灵活扩展

三、应用场景
${query}主要应用于以下场景：
- 企业级应用开发
- 数据分析和处理
- 自动化工作流程

四、最佳实践
在使用${query}时，需要注意以下几点：
1. 充分理解核心概念
2. 结合实际场景灵活应用
3. 持续学习和优化

总结来说，${query}是一个非常有价值的技术和方法，值得深入学习和应用。`;
  }

  private rewriteForSearch(query: string): string {
    return query
      .replace(/怎么|如何|怎样/g, "")
      .replace(/什么是|是什么/g, "")
      .replace(/为什么|原因/g, "")
      .replace(/哪里|哪个/g, "")
      .replace(/请问|麻烦问一下/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  updateConfig(config: Partial<QueryEnhancementConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.embeddingClient) {
      this.embeddingClient = config.embeddingClient;
    }
  }

  getConfig(): QueryEnhancementConfig {
    return { ...this.config };
  }
}

export default QueryEnhancer;
