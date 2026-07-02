/**
 * RAG 系统 - 统一导出入口
 * 
 * 提供完整的检索增强生成（RAG）能力
 */

// 类型
export * from "./types";

// 核心组件
export { TextChunker } from "./text-chunker";
export { VectorStore } from "./vector-store";
export { EmbeddingClient } from "./embedding-client";
export { DocumentParser } from "./document-parser";
export { RAGEngine } from "./engine";

/**
 * 快速创建一个 RAG 引擎
 */
export function createRAGEngine(config?: {
  chunkSize?: number;
  chunkOverlap?: number;
  chunkStrategy?: "fixed" | "semantic" | "sentence" | "paragraph" | "recursive";
  embeddingProvider?: "openai" | "ollama" | "coze" | "custom";
  embeddingModel?: string;
  embeddingApiUrl?: string;
  embeddingApiKey?: string;
  topK?: number;
  minScore?: number;
  hybridSearch?: boolean;
}) {
  return new (require("./engine").RAGEngine)({
    chunkConfig: {
      strategy: config?.chunkStrategy ?? "recursive",
      chunkSize: config?.chunkSize ?? 1000,
      chunkOverlap: config?.chunkOverlap ?? 200,
    },
    embeddingConfig: {
      provider: config?.embeddingProvider ?? "ollama",
      model: config?.embeddingModel ?? "nomic-embed-text",
      apiUrl: config?.embeddingApiUrl,
      apiKey: config?.embeddingApiKey,
    },
    topK: config?.topK ?? 5,
    minScore: config?.minScore ?? 0.0,
    hybridSearch: {
      enabled: config?.hybridSearch ?? false,
    },
  });
}

/**
 * 快速创建文档解析器
 */
export function createDocumentParser() {
  return new (require("./document-parser").DocumentParser)();
}

/**
 * 快速创建文本切块器
 */
export function createTextChunker(config?: {
  strategy?: "fixed" | "semantic" | "sentence" | "paragraph" | "recursive";
  chunkSize?: number;
  chunkOverlap?: number;
}) {
  return new (require("./text-chunker").TextChunker)(config);
}
