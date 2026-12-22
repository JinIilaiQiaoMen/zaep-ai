/**
 * RAG 系统 - 类型定义
 */

// ==================== 文档相关类型 ====================

/**
 * 文档类型
 */
export type DocumentType = "text" | "pdf" | "word" | "excel" | "ppt" | "html" | "markdown" | "json" | "csv";

/**
 * 文档元数据
 */
export interface DocumentMetadata {
  id: string;
  name: string;
  type: DocumentType;
  size?: number;
  source?: string;
  author?: string;
  createdAt: string;
  updatedAt: string;
  knowledgeBaseId?: string;
  tags?: string[];
  customMetadata?: Record<string, any>;
}

/**
 * 文档
 */
export interface Document {
  metadata: DocumentMetadata;
  content: string;
}

// ==================== 文本切块相关类型 ====================

/**
 * 切块策略
 */
export type ChunkStrategy = "fixed" | "semantic" | "sentence" | "paragraph" | "recursive";

/**
 * 切块配置
 */
export interface ChunkConfig {
  strategy: ChunkStrategy;
  chunkSize: number;      // 每个块的最大字符数
  chunkOverlap: number;   // 块之间的重叠字符数
  separator?: string;     // 分隔符（用于 sentence/paragraph 策略）
}

/**
 * 文本块
 */
export interface TextChunk {
  id: string;
  content: string;
  metadata: {
    documentId: string;
    documentName: string;
    chunkIndex: number;
    startPosition: number;
    endPosition: number;
    tokenCount?: number;
    [key: string]: any;
  };
}

// ==================== 向量相关类型 ====================

/**
 * 向量
 */
export interface Vector {
  id: string;
  values: number[];
  metadata: TextChunk["metadata"];
  content: string;
}

/**
 * 向量存储配置
 */
export interface VectorStoreConfig {
  dimension: number;
  similarityMetric: "cosine" | "euclidean" | "dot_product";
  storageType: "memory" | "file" | "database" | "sqlite" | "chroma" | "qdrant";
  storagePath?: string;
}

/**
 * 搜索结果
 */
export interface SearchResult {
  chunk: TextChunk;
  score: number;
  vector?: number[];
}

// ==================== Embedding 相关类型 ====================

/**
 * Embedding 模型配置
 */
export interface EmbeddingConfig {
  provider: "openai" | "ollama" | "coze" | "custom";
  model: string;
  apiUrl?: string;
  apiKey?: string;
  dimension?: number;
  batchSize?: number;
  maxRetries?: number;
  timeout?: number;
}

// ==================== RAG 引擎相关类型 ====================

/**
 * RAG 配置
 */
export interface RAGConfig {
  chunkConfig: ChunkConfig;
  embeddingConfig: EmbeddingConfig;
  vectorStoreConfig: VectorStoreConfig;
  topK: number;
  minScore: number;
  rerank?: {
    enabled: boolean;
    model?: string;
    topN?: number;
  };
  hybridSearch?: {
    enabled: boolean;
    keywordWeight?: number;
    vectorWeight?: number;
  };
}

/**
 * RAG 搜索选项
 */
export interface RAGSearchOptions {
  topK?: number;
  minScore?: number;
  knowledgeBaseId?: string;
  filters?: Record<string, any>;
  rerank?: boolean;
  hybridSearch?: boolean;
}

/**
 * RAG 搜索结果
 */
export interface RAGSearchResult {
  query: string;
  results: SearchResult[];
  totalCount: number;
  searchTime: number;
  metadata?: {
    embeddingTime?: number;
    searchTime?: number;
    rerankTime?: number;
    /** 检索是否降级（如 Embedding 服务不可用） */
    degraded?: boolean;
    /** 降级原因，供上层提示用户 */
    degradedReason?: string;
  };
}

/**
 * RAG 问答结果
 */
export interface RAGAnswerResult {
  query: string;
  answer: string;
  sources: SearchResult[];
  confidence: number;
  totalTime: number;
  metadata?: {
    searchTime?: number;
    generationTime?: number;
    tokenUsage?: {
      promptTokens?: number;
      completionTokens?: number;
      totalTokens?: number;
    };
  };
}

// ==================== 文档解析器相关类型 ====================

/**
 * 解析结果
 */
export interface ParseResult {
  success: boolean;
  content?: string;
  metadata?: Partial<DocumentMetadata>;
  error?: string;
}
