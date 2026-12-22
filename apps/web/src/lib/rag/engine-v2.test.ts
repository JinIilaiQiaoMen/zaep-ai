import { describe, it, expect, vi, beforeEach } from "vitest";
import { RAGEngine } from "./engine-v2";
import { MemoryVectorStore } from "./stores/memory-store";

// Mock EmbeddingClient
vi.mock("./embedding-client", () => {
  return {
    EmbeddingClient: class {
      async embed(text: string): Promise<number[]> {
        // 简单的确定性嵌入：根据文本内容生成向量
        const vector = new Array(768).fill(0);
        const words = text.toLowerCase().split(/\s+/);
        for (let i = 0; i < Math.min(words.length, 768); i++) {
          vector[i] = words[i].length / 10;
        }
        return vector;
      }

      async embedBatch(texts: string[]): Promise<number[][]> {
        return Promise.all(texts.map((text) => this.embed(text)));
      }
    },
  };
});

// Mock QueryEnhancer
vi.mock("./query-enhancer", () => {
  return {
    QueryEnhancer: class {
      async enhance(query: string): Promise<{ enhancedQueries: string[] }> {
        return { enhancedQueries: [query] };
      }
    },
  };
});

// Mock Reranker
vi.mock("./reranker", () => {
  return {
    Reranker: class {
      async rerank(query: string, results: any[], topN?: number): Promise<any[]> {
        return results.slice(0, topN ?? results.length);
      }
    },
  };
});

// Mock AdvancedTextChunker
vi.mock("./advanced-chunker", () => {
  return {
    AdvancedTextChunker: class {
      chunk(content: string, documentId: string, documentName: string) {
        const sentences = content.split(/[。！？.!?]/).filter((s) => s.trim().length > 0);
        return sentences.map((sentence, index) => ({
          id: `${documentId}-chunk-${index}`,
          content: sentence.trim(),
          metadata: {
            documentId,
            documentName,
            chunkIndex: index,
          },
        }));
      }
    },
  };
});

// Mock createVectorStore to use MemoryVectorStore
vi.mock("./stores", () => {
  return {
    getVectorStoreType: () => "memory",
    createVectorStore: (config: any) => new MemoryVectorStore(config),
  };
});

describe("RAGEngine v2", () => {
  let engine: RAGEngine;

  beforeEach(() => {
    engine = new RAGEngine({
      vectorStoreType: "memory",
      collectionName: "test",
      topK: 3,
      chunkConfig: {
        strategy: "recursive",
        chunkSize: 200,
        chunkOverlap: 50,
      },
    });
  });

  it("should add a document and return chunk count", async () => {
    const result = await engine.addDocument({
      content: "人工智能正在改变企业运营方式。大语言模型可以提高客服效率。RAG技术让知识库更智能。",
      metadata: {
        id: "doc-1",
        name: "AI技术介绍",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: ["AI"],
      },
    });

    expect(result.success).toBe(true);
    expect(result.chunkCount).toBeGreaterThan(0);
    expect(result.documentId).toBe("doc-1");
  });

  it("should search and find relevant chunks", async () => {
    await engine.addDocument({
      content: "人工智能正在改变企业运营方式。大语言模型可以提高客服效率。RAG技术让知识库更智能。",
      metadata: {
        id: "doc-1",
        name: "AI技术介绍",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: ["AI"],
      },
    });

    await engine.addDocument({
      content: "财务报表显示第三季度收入增长15%。市场部门需要分析销售数据。客户满意度提升至92%。",
      metadata: {
        id: "doc-2",
        name: "财务报告",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "finance",
        tags: ["finance"],
      },
    });

    const searchResult = await engine.search("大语言模型如何提高客服效率", {
      knowledgeBaseId: "kb-1",
    });

    expect(searchResult.results.length).toBeGreaterThan(0);
    expect(searchResult.totalCount).toBeGreaterThan(0);
    expect(searchResult.searchTime).toBeGreaterThanOrEqual(0);
  });

  it("should filter by knowledgeBaseId", async () => {
    await engine.addDocument({
      content: "这是知识库1的内容。",
      metadata: {
        id: "doc-1",
        name: "KB1文档",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: [],
      },
    });

    await engine.addDocument({
      content: "这是知识库2的内容。",
      metadata: {
        id: "doc-2",
        name: "KB2文档",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-2",
        source: "internal",
        tags: [],
      },
    });

    const searchResult = await engine.search("知识库", {
      knowledgeBaseId: "kb-1",
    });

    expect(searchResult.results.every((r) => r.chunk.metadata.knowledgeBaseId === "kb-1")).toBe(true);
  });

  it("should support hybrid search", async () => {
    const hybridEngine = new RAGEngine({
      vectorStoreType: "memory",
      collectionName: "hybrid-test",
      topK: 2,
      hybridSearch: {
        enabled: true,
        keywordWeight: 0.3,
        vectorWeight: 0.7,
      },
    });

    await hybridEngine.addDocument({
      content: "人工智能客服系统可以7x24小时响应客户咨询。",
      metadata: {
        id: "doc-1",
        name: "客服系统",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: [],
      },
    });

    const result = await hybridEngine.search("人工智能客服", {
      knowledgeBaseId: "kb-1",
    });

    expect(result.results.length).toBeGreaterThan(0);
  });

  it("should support reranking", async () => {
    const rerankEngine = new RAGEngine({
      vectorStoreType: "memory",
      collectionName: "rerank-test",
      topK: 2,
      rerank: {
        enabled: true,
        topN: 2,
      },
    });

    await rerankEngine.addDocument({
      content: "人工智能正在改变企业运营方式。大语言模型可以提高客服效率。RAG技术让知识库更智能。",
      metadata: {
        id: "doc-1",
        name: "AI技术介绍",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: ["AI"],
      },
    });

    const result = await rerankEngine.search("大语言模型", {
      knowledgeBaseId: "kb-1",
    });

    expect(result.results.length).toBeLessThanOrEqual(2);
  });

  it("should delete documents by id", async () => {
    await engine.addDocument({
      content: "临时文档内容。",
      metadata: {
        id: "doc-delete",
        name: "临时文档",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: [],
      },
    });

    const deletedCount = await engine.deleteDocument("doc-delete");
    expect(deletedCount).toBeGreaterThan(0);

    const searchResult = await engine.search("临时文档", {
      knowledgeBaseId: "kb-1",
    });

    expect(searchResult.results.length).toBe(0);
  });

  it("should return error for empty document", async () => {
    const result = await engine.addDocument({
      content: "",
      metadata: {
        id: "empty-doc",
        name: "空文档",
        type: "text",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        knowledgeBaseId: "kb-1",
        source: "internal",
        tags: [],
      },
    });

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});
