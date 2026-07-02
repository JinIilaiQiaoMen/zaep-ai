/**
 * RAG 引擎
 * 
 * 整合文档解析、文本切块、向量化、向量存储、搜索等功能，
 * 提供完整的 RAG（检索增强生成）能力。
 */

import {
  RAGConfig,
  RAGSearchOptions,
  RAGSearchResult,
  RAGAnswerResult,
  Document,
  TextChunk,
  Vector,
} from "./types";
import { TextChunker } from "./text-chunker";
import { VectorStore } from "./vector-store";
import { EmbeddingClient } from "./embedding-client";

export class RAGEngine {
  private config: RAGConfig;
  private chunker: TextChunker;
  private vectorStore: VectorStore;
  private embeddingClient: EmbeddingClient;

  constructor(config?: Partial<RAGConfig>) {
    this.config = {
      chunkConfig: {
        strategy: "recursive",
        chunkSize: 1000,
        chunkOverlap: 200,
        ...config?.chunkConfig,
      },
      embeddingConfig: {
        provider: "ollama",
        model: "nomic-embed-text",
        ...config?.embeddingConfig,
      },
      vectorStoreConfig: {
        dimension: 768,
        similarityMetric: "cosine",
        storageType: "memory",
        ...config?.vectorStoreConfig,
      },
      topK: config?.topK ?? 5,
      minScore: config?.minScore ?? 0.0,
      rerank: {
        enabled: false,
        ...config?.rerank,
      },
      hybridSearch: {
        enabled: false,
        keywordWeight: 0.3,
        vectorWeight: 0.7,
        ...config?.hybridSearch,
      },
    };

    this.chunker = new TextChunker(this.config.chunkConfig);
    this.vectorStore = new VectorStore(this.config.vectorStoreConfig);
    this.embeddingClient = new EmbeddingClient(this.config.embeddingConfig);
  }

  /**
   * 添加文档到知识库
   */
  async addDocument(document: Document): Promise<{
    success: boolean;
    chunkCount: number;
    documentId: string;
    error?: string;
  }> {
    const startTime = Date.now();

    try {
      // 1. 文本切块
      const chunks = this.chunker.chunk(
        document.content,
        document.metadata.id,
        document.metadata.name
      );

      if (chunks.length === 0) {
        return {
          success: false,
          chunkCount: 0,
          documentId: document.metadata.id,
          error: "No chunks generated from document",
        };
      }

      // 2. 批量向量化
      const texts = chunks.map((chunk) => chunk.content);
      const embeddings = await this.embeddingClient.embedBatch(texts);

      // 3. 创建向量并存储
      const vectors: Vector[] = chunks.map((chunk, index) =>
        VectorStore.createVector(chunk, embeddings[index])
      );

      this.vectorStore.addAll(vectors);

      return {
        success: true,
        chunkCount: chunks.length,
        documentId: document.metadata.id,
      };
    } catch (error) {
      return {
        success: false,
        chunkCount: 0,
        documentId: document.metadata.id,
        error: (error as Error).message,
      };
    }
  }

  /**
   * 批量添加文档
   */
  async addDocuments(documents: Document[]): Promise<{
    success: boolean;
    totalChunks: number;
    results: { documentId: string; success: boolean; chunkCount: number; error?: string }[];
  }> {
    const results: { documentId: string; success: boolean; chunkCount: number; error?: string }[] = [];
    let totalChunks = 0;

    for (const doc of documents) {
      const result = await this.addDocument(doc);
      results.push(result);
      if (result.success) {
        totalChunks += result.chunkCount;
      }
    }

    return {
      success: results.every((r) => r.success),
      totalChunks,
      results,
    };
  }

  /**
   * 搜索知识库
   */
  async search(query: string, options?: RAGSearchOptions): Promise<RAGSearchResult> {
    const startTime = Date.now();
    const topK = options?.topK ?? this.config.topK;
    const minScore = options?.minScore ?? this.config.minScore;
    const useHybridSearch = options?.hybridSearch ?? this.config.hybridSearch?.enabled;

    try {
      // 1. 生成查询向量
      const embeddingStartTime = Date.now();
      const queryVector = await this.embeddingClient.embed(query);
      const embeddingTime = Date.now() - embeddingStartTime;

      // 2. 搜索
      const searchStartTime = Date.now();
      let results;

      if (useHybridSearch) {
        results = this.vectorStore.hybridSearch(
          query,
          queryVector,
          topK,
          this.config.hybridSearch?.keywordWeight ?? 0.3,
          this.config.hybridSearch?.vectorWeight ?? 0.7
        );
      } else {
        results = this.vectorStore.search(queryVector, topK, minScore);
      }
      const searchTime = Date.now() - searchStartTime;

      // 3. 重排序（如果启用）
      let rerankTime: number | undefined;
      if (this.config.rerank?.enabled && results.length > 1) {
        const rerankStartTime = Date.now();
        results = this.rerank(query, results, this.config.rerank.topN ?? topK);
        rerankTime = Date.now() - rerankStartTime;
      }

      return {
        query,
        results,
        totalCount: results.length,
        searchTime: Date.now() - startTime,
        metadata: {
          embeddingTime,
          searchTime,
          rerankTime,
        },
      };
    } catch (error) {
      throw new Error(`Search failed: ${(error as Error).message}`);
    }
  }

  /**
   * 生成 RAG 回答
   * 注意：这需要 LLM 客户端配合，这里只提供检索和格式化功能
   */
  async retrieveForAnswer(query: string, options?: RAGSearchOptions): Promise<{
    query: string;
    context: string;
    sources: RAGSearchResult["results"];
    searchTime: number;
  }> {
    const searchResult = await this.search(query, options);

    // 格式化上下文
    const context = this.formatContext(searchResult.results);

    return {
      query,
      context,
      sources: searchResult.results,
      searchTime: searchResult.searchTime,
    };
  }

  /**
   * 根据文档 ID 删除文档
   */
  deleteDocument(documentId: string): number {
    return this.vectorStore.deleteByDocumentId(documentId);
  }

  /**
   * 获取知识库统计信息
   */
  getStats(): {
    totalVectors: number;
    totalDocuments: number;
    config: RAGConfig;
  } {
    const vectors = this.vectorStore.getAll();
    const documentIds = new Set(vectors.map((v) => v.metadata.documentId));

    return {
      totalVectors: vectors.length,
      totalDocuments: documentIds.size,
      config: this.config,
    };
  }

  /**
   * 清空知识库
   */
  clear(): void {
    this.vectorStore.clear();
  }

  /**
   * 获取文本切块器
   */
  getChunker(): TextChunker {
    return this.chunker;
  }

  /**
   * 获取向量存储
   */
  getVectorStore(): VectorStore {
    return this.vectorStore;
  }

  /**
   * 获取 Embedding 客户端
   */
  getEmbeddingClient(): EmbeddingClient {
    return this.embeddingClient;
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<RAGConfig>): void {
    if (config.chunkConfig) {
      this.config.chunkConfig = { ...this.config.chunkConfig, ...config.chunkConfig };
      this.chunker.updateConfig(this.config.chunkConfig);
    }
    if (config.embeddingConfig) {
      this.config.embeddingConfig = { ...this.config.embeddingConfig, ...config.embeddingConfig };
      this.embeddingClient.updateConfig(this.config.embeddingConfig);
    }
    if (config.vectorStoreConfig) {
      this.config.vectorStoreConfig = { ...this.config.vectorStoreConfig, ...config.vectorStoreConfig };
    }
    if (config.topK !== undefined) {
      this.config.topK = config.topK;
    }
    if (config.minScore !== undefined) {
      this.config.minScore = config.minScore;
    }
    if (config.rerank) {
      this.config.rerank = { ...this.config.rerank, ...config.rerank };
    }
    if (config.hybridSearch) {
      this.config.hybridSearch = { ...this.config.hybridSearch, ...config.hybridSearch };
    }
  }

  // ==================== 私有方法 ====================

  /**
   * 格式化上下文
   */
  private formatContext(results: RAGSearchResult["results"]): string {
    if (results.length === 0) {
      return "未找到相关信息。";
    }

    const contextParts = results.map((result, index) => {
      const source = result.chunk.metadata.documentName || "未知来源";
      return `【来源 ${index + 1}: ${source}】\n${result.chunk.content}`;
    });

    return contextParts.join("\n\n---\n\n");
  }

  /**
   * 简单的重排序
   * 注意：这是简化实现，实际应该用专门的 rerank 模型
   */
  private rerank(query: string, results: RAGSearchResult["results"], topN: number): RAGSearchResult["results"] {
    // 简化的重排序：基于关键词匹配调整分数
    const keywords = query.toLowerCase().split(/\s+/).filter((k) => k.length > 1);

    const reranked = results.map((result) => {
      const content = result.chunk.content.toLowerCase();
      let keywordScore = 0;

      for (const keyword of keywords) {
        if (content.includes(keyword)) {
          keywordScore += 0.1;
        }
      }

      return {
        ...result,
        score: result.score + keywordScore,
      };
    });

    // 重新排序
    reranked.sort((a, b) => b.score - a.score);

    return reranked.slice(0, topN);
  }
}

export default RAGEngine;
