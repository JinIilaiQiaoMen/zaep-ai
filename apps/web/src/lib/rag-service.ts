/**
 * RAG 服务
 *
 * 提供统一的 RAG 服务入口，供 API 路由和其他模块调用
 * 支持多个知识库、可配置的检索策略
 */

import { RAGEngineV2 } from "./rag";
import { Document, RAGSearchOptions, RAGSearchResult } from "./rag/types";
import path from "path";
import fs from "fs";

interface KnowledgeBaseConfig {
  id: string;
  name: string;
  engine: typeof RAGEngineV2.prototype;
}

class RAGService {
  private knowledgeBases: Map<string, KnowledgeBaseConfig> = new Map();
  private commonKnowledgeBase: KnowledgeBaseConfig | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    try {
      await this.initCommonKnowledgeBase();
      this.initialized = true;
    } catch (error) {
      console.error("[RAGService] Init failed:", error);
    }
  }

  private async initCommonKnowledgeBase(): Promise<void> {
    const commonKb = this.createRAGEngine("common");

    this.commonKnowledgeBase = {
      id: "common",
      name: "通用知识库",
      engine: commonKb,
    };

    this.knowledgeBases.set("common", this.commonKnowledgeBase);

    await this.loadExistingDocuments("common");
  }

  private createRAGEngine(knowledgeBaseId: string): typeof RAGEngineV2.prototype {
    const dimension = Number(process.env.EMBEDDING_DIMENSION || 768);
    const provider = (process.env.EMBEDDING_PROVIDER as any) || "ollama";
    const model = process.env.EMBEDDING_MODEL || "nomic-embed-text";
    const apiUrl = process.env.EMBEDDING_API_URL;
    const storageType = (process.env.VECTOR_STORE_TYPE as any) || "sqlite";
    const storagePath = path.join(process.cwd(), "data", "vector-store.db");

    return new RAGEngineV2({
      collectionName: knowledgeBaseId,
      chunkConfig: {
        strategy: "recursive",
        chunkSize: 1000,
        chunkOverlap: 200,
      },
      embeddingConfig: {
        provider,
        model,
        apiUrl,
        dimension,
      },
      vectorStoreConfig: {
        dimension,
        similarityMetric: "cosine",
        storageType,
        storagePath,
      },
      topK: 5,
      minScore: 0.3,
      hybridSearch: {
        enabled: true,
        keywordWeight: 0.3,
        vectorWeight: 0.7,
      },
      rerank: {
        enabled: true,
        topN: 5,
      },
    } as any);
  }

  private async loadExistingDocuments(knowledgeBaseId: string): Promise<void> {
    try {
      // 统一从 PostgreSQL documents 表读取，与管理页同源，
      // 不再读本地 data/knowledge_documents.json
      const { documentManager } = await import("@/storage/database");
      const docs = await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId);
      if (!Array.isArray(docs) || docs.length === 0) return;

      const kb = this.knowledgeBases.get(knowledgeBaseId);
      if (!kb) return;

      const stats = await kb.engine.getStats();
      if (stats.totalDocuments > 0) return;

      console.log(`[RAGService] Loading ${docs.length} documents into ${knowledgeBaseId} KB...`);

      const documents: Document[] = docs
        .filter((doc: any) => doc.fullContent || doc.content)
        .map((doc: any, index: number) => ({
          metadata: {
            id: doc.id || `doc-${index}`,
            name: doc.title || doc.fileName || doc.name || `document-${index}`,
            type: (doc.type || "text") as any,
            size: doc.size || 0,
            createdAt: doc.uploadedAt || new Date().toISOString(),
            updatedAt: doc.uploadedAt || new Date().toISOString(),
            knowledgeBaseId,
            tags: doc.tags || [],
            source: doc.source,
            customMetadata: doc.metadata,
          },
          content: doc.fullContent || doc.content || "",
        }));

      if (documents.length > 0) {
        const result = await kb.engine.addDocuments(documents);
        console.log(`[RAGService] Loaded ${result.totalChunks} chunks from ${documents.length} documents`);
      }
    } catch (error) {
      console.error("[RAGService] Load existing documents failed:", error);
    }
  }

  async getOrCreateKnowledgeBase(knowledgeBaseId: string, name?: string): Promise<KnowledgeBaseConfig> {
    await this.init();

    if (this.knowledgeBases.has(knowledgeBaseId)) {
      return this.knowledgeBases.get(knowledgeBaseId)!;
    }

    const engine = this.createRAGEngine(knowledgeBaseId);
    const kb: KnowledgeBaseConfig = {
      id: knowledgeBaseId,
      name: name || knowledgeBaseId,
      engine,
    };

    this.knowledgeBases.set(knowledgeBaseId, kb);
    return kb;
  }

  async search(
    query: string,
    options?: RAGSearchOptions & { knowledgeBaseId?: string }
  ): Promise<RAGSearchResult> {
    await this.init();

    const knowledgeBaseId = options?.knowledgeBaseId || "common";
    const kb = await this.getOrCreateKnowledgeBase(knowledgeBaseId);

    return kb.engine.search(query, options);
  }

  async searchMultiple(
    query: string,
    knowledgeBaseIds: string[],
    options?: RAGSearchOptions
  ): Promise<{
    results: RAGSearchResult["results"];
    byKnowledgeBase: Record<string, RAGSearchResult["results"]>;
    totalTime: number;
  }> {
    await this.init();

    const startTime = Date.now();
    const byKnowledgeBase: Record<string, RAGSearchResult["results"]> = {};
    const allResults: RAGSearchResult["results"] = [];

    for (const kbId of knowledgeBaseIds) {
      try {
        const kb = await this.getOrCreateKnowledgeBase(kbId);
        const result = await kb.engine.search(query, options);
        byKnowledgeBase[kbId] = result.results;
        allResults.push(
          ...result.results.map((r) => ({
            ...r,
            chunk: {
              ...r.chunk,
              metadata: {
                ...r.chunk.metadata,
                knowledgeBaseId: kbId,
              },
            },
          }))
        );
      } catch (e) {
        console.error(`[RAGService] Search KB ${kbId} failed:`, e);
        byKnowledgeBase[kbId] = [];
      }
    }

    allResults.sort((a, b) => b.score - a.score);

    return {
      results: allResults.slice(0, options?.topK || 10),
      byKnowledgeBase,
      totalTime: Date.now() - startTime,
    };
  }

  async addDocument(
    document: Document,
    knowledgeBaseId: string = "common"
  ): Promise<{ success: boolean; chunkCount: number; documentId: string; error?: string }> {
    await this.init();

    const kb = await this.getOrCreateKnowledgeBase(knowledgeBaseId);
    return kb.engine.addDocument(document);
  }

  async deleteDocument(
    documentId: string,
    knowledgeBaseId: string = "common"
  ): Promise<number> {
    await this.init();

    const kb = await this.getOrCreateKnowledgeBase(knowledgeBaseId);
    return kb.engine.deleteDocument(documentId);
  }

  async getStats(knowledgeBaseId: string = "common") {
    await this.init();

    const kb = await this.getOrCreateKnowledgeBase(knowledgeBaseId);
    return kb.engine.getStats();
  }

  async formatContextForChat(
    query: string,
    knowledgeBaseIds: string[],
    options?: RAGSearchOptions
  ): Promise<{
    context: string;
    sources: RAGSearchResult["results"];
    searchTime: number;
  }> {
    const startTime = Date.now();

    if (knowledgeBaseIds.length === 0) {
      return {
        context: "",
        sources: [],
        searchTime: 0,
      };
    }

    try {
      const result = await this.searchMultiple(query, knowledgeBaseIds, {
        ...options,
        topK: options?.topK || 5,
      });

      if (result.results.length === 0) {
        return {
          context: "",
          sources: [],
          searchTime: Date.now() - startTime,
        };
      }

      const contextParts = result.results.map((result, index) => {
        const source = result.chunk.metadata.documentName || "未知来源";
        const kbId = result.chunk.metadata.knowledgeBaseId || "common";
        return `【来源 ${index + 1}】${source}（知识库: ${kbId}，相关度: ${(result.score * 100).toFixed(1)}%）\n${result.chunk.content}`;
      });

      const context = `\n\n【知识库检索结果】\n以下是从公司知识库中检索到的相关内容，请优先参考这些信息回答问题：\n\n${contextParts.join("\n\n---\n\n")}\n\n请基于以上知识库内容回答用户问题。如果知识库内容足以回答问题，直接基于知识库回答，不需要使用联网搜索。如果知识库内容不足以回答问题，再考虑使用联网搜索补充。\n`;

      return {
        context,
        sources: result.results,
        searchTime: Date.now() - startTime,
      };
    } catch (error) {
      console.error("[RAGService] Format context failed:", error);
      return {
        context: "",
        sources: [],
        searchTime: Date.now() - startTime,
      };
    }
  }
}

export const ragService = new RAGService();

export default RAGService;
