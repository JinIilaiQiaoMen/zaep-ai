/**
 * RAG 引擎 v2 - 生产级
 *
 * 升级内容：
 *  - 可插拔向量存储后端（Memory / SQLite / Chroma / Qdrant）
 *  - 高级文本切块（父子块、语义分块增强）
 *  - 生产级重排序（BGE-Rerank 兼容）
 *  - 查询增强（Query Expansion / HyDE）
 *  - 元数据过滤支持
 */

import {
  RAGConfig,
  RAGSearchOptions,
  RAGSearchResult,
  Document,
  TextChunk,
  Vector,
} from "./types";
import { IVectorStore } from "./stores/base";
import { createVectorStore, getVectorStoreType } from "./stores";
import { EmbeddingClient } from "./embedding-client";
import { AdvancedTextChunker } from "./advanced-chunker";
import { Reranker } from "./reranker";
import { QueryEnhancer } from "./query-enhancer";

export class RAGEngine {
  private config: RAGConfig;
  private chunker: AdvancedTextChunker;
  private vectorStore: IVectorStore;
  private embeddingClient: EmbeddingClient;
  private reranker: Reranker;
  private queryEnhancer: QueryEnhancer;

  constructor(config?: Partial<RAGConfig> & {
    useParentChildChunking?: boolean;
    vectorStoreType?: string;
    collectionName?: string;
  }) {
    const dimension = config?.vectorStoreConfig?.dimension ?? 768;
    const collectionName = config?.collectionName ?? "default";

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
        dimension,
        similarityMetric: "cosine",
        storageType: "sqlite",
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

    this.chunker = new AdvancedTextChunker({
      ...this.config.chunkConfig,
      useParentChild: (config as any)?.useParentChildChunking ?? false,
    });

    const storeType = getVectorStoreType(this.config.vectorStoreConfig);

    this.vectorStore = createVectorStore({
      type: storeType,
      dimension: this.config.vectorStoreConfig.dimension,
      similarityMetric: this.config.vectorStoreConfig.similarityMetric,
      collectionName,
      dbPath: this.config.vectorStoreConfig.storagePath,
    });

    this.embeddingClient = new EmbeddingClient(this.config.embeddingConfig);

    this.reranker = new Reranker({
      enabled: this.config.rerank?.enabled ?? false,
      strategy: "keyword",
      topN: this.config.rerank?.topN,
      model: this.config.rerank?.model,
    });

    this.queryEnhancer = new QueryEnhancer({
      type: "none",
      enabled: false,
    });
  }

  async addDocument(document: Document): Promise<{
    success: boolean;
    chunkCount: number;
    documentId: string;
    error?: string;
  }> {
    const startTime = Date.now();

    try {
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

      const texts = chunks.map((chunk) => chunk.content);
      const embeddings = await this.embeddingClient.embedBatch(texts);

      const vectors: Vector[] = chunks.map((chunk, index) => ({
        id: chunk.id,
        values: embeddings[index],
        content: chunk.content,
        metadata: {
          ...chunk.metadata,
          knowledgeBaseId: document.metadata.knowledgeBaseId,
          documentType: document.metadata.type,
          tags: document.metadata.tags,
          source: document.metadata.source,
          author: document.metadata.author,
          ...document.metadata.customMetadata,
        },
      }));

      await this.vectorStore.addAll(vectors);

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

  async search(query: string, options?: RAGSearchOptions): Promise<RAGSearchResult> {
    const startTime = Date.now();
    const topK = options?.topK ?? this.config.topK;
    const minScore = options?.minScore ?? this.config.minScore;
    const useHybridSearch = options?.hybridSearch ?? this.config.hybridSearch?.enabled;
    const useRerank = options?.rerank ?? this.config.rerank?.enabled;

    const filter: Record<string, any> = {};
    if (options?.knowledgeBaseId) {
      filter.knowledgeBaseId = options.knowledgeBaseId;
    }
    if (options?.filters) {
      Object.assign(filter, options.filters);
    }

    // 第一步：生成查询向量。失败时不直接中断，尝试降级为关键词检索。
    const embeddingStartTime = Date.now();
    let queryVector: number[] | null = null;
    let degraded = false;
    let degradedReason: string | undefined;

    try {
      queryVector = await this.embeddingClient.embed(query);
    } catch (embeddingError) {
      const keywordSearch = this.vectorStore.keywordSearch;
      if (typeof keywordSearch !== "function") {
        throw new Error(
          `Search failed: Embedding 服务不可用，且当前向量存储不支持关键词降级检索（${(embeddingError as Error).message}）`,
        );
      }
      degraded = true;
      degradedReason = `embedding-unavailable: ${(embeddingError as Error).message}`;
      console.warn(
        "[RAG] Embedding 服务不可用，已降级为关键词检索：",
        (embeddingError as Error).message,
      );
    }
    const embeddingTime = Date.now() - embeddingStartTime;

    try {
      const searchStartTime = Date.now();
      let results;

      if (queryVector) {
        if (useHybridSearch) {
          results = await this.vectorStore.hybridSearch(
            query,
            queryVector,
            topK * 2,
            this.config.hybridSearch?.keywordWeight ?? 0.3,
            this.config.hybridSearch?.vectorWeight ?? 0.7,
            filter
          );
        } else {
          results = await this.vectorStore.search(queryVector, topK * 2, minScore, filter);
        }
      } else {
        results = await this.vectorStore.keywordSearch!(query, topK * 2, filter);
      }
      const searchTime = Date.now() - searchStartTime;

      let rerankTime: number | undefined;
      if (useRerank && results.length > 1) {
        const rerankStartTime = Date.now();
        results = await this.reranker.rerank(query, results, topK);
        rerankTime = Date.now() - rerankStartTime;
      } else {
        results = results.slice(0, topK);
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
          ...(degraded ? { degraded: true, degradedReason } : {}),
        },
      };
    } catch (error) {
      throw new Error(`Search failed: ${(error as Error).message}`);
    }
  }

  async retrieveForAnswer(query: string, options?: RAGSearchOptions): Promise<{
    query: string;
    context: string;
    sources: RAGSearchResult["results"];
    searchTime: number;
  }> {
    const searchResult = await this.search(query, options);

    const context = this.formatContext(searchResult.results);

    return {
      query,
      context,
      sources: searchResult.results,
      searchTime: searchResult.searchTime,
    };
  }

  async deleteDocument(documentId: string): Promise<number> {
    return this.vectorStore.deleteByDocumentId(documentId);
  }

  async getStats(): Promise<{
    totalVectors: number;
    totalDocuments: number;
    config: RAGConfig;
  }> {
    const vectors = await this.vectorStore.getAll();
    const documentIds = new Set(vectors.map((v) => v.metadata.documentId));

    return {
      totalVectors: vectors.length,
      totalDocuments: documentIds.size,
      config: this.config,
    };
  }

  async clear(): Promise<void> {
    await this.vectorStore.clear();
  }

  getChunker(): AdvancedTextChunker {
    return this.chunker;
  }

  getVectorStore(): IVectorStore {
    return this.vectorStore;
  }

  getEmbeddingClient(): EmbeddingClient {
    return this.embeddingClient;
  }

  getReranker(): Reranker {
    return this.reranker;
  }

  getQueryEnhancer(): QueryEnhancer {
    return this.queryEnhancer;
  }

  updateConfig(config: Partial<RAGConfig> & {
    useParentChildChunking?: boolean;
  }): void {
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
      this.reranker.updateConfig({
        enabled: this.config.rerank.enabled ?? false,
        topN: this.config.rerank.topN,
        model: this.config.rerank.model,
      });
    }
    if (config.hybridSearch) {
      this.config.hybridSearch = { ...this.config.hybridSearch, ...config.hybridSearch };
    }
    if ((config as any).useParentChildChunking !== undefined) {
      this.chunker.updateConfig({
        useParentChild: (config as any).useParentChildChunking,
      });
    }
  }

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
}

export default RAGEngine;
