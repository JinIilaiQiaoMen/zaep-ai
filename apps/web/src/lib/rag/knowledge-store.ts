/**
 * 知识库向量存储与切块（PostgreSQL rag_vectors + rag_keyword_index）
 *
 * 迁移约束：
 *  - 知识库向量统一使用 collection = "knowledge"，不再写 data/knowledge_vectors.json；
 *  - 向量维度由 EMBEDDING_DIMENSION 决定（缺省 768），写入/检索前必须一致；
 *  - 任何数据库/向量化错误向上抛出，不返回空结果冒充成功。
 */

import type { Pool } from "pg";
import { PostgresVectorStore } from "./stores/postgres-store";
import type { Vector } from "./types";

export const KNOWLEDGE_VECTOR_COLLECTION = "knowledge";
export const DEFAULT_EMBEDDING_DIMENSION = 768;

/** EMBEDDING_DIMENSION 配置非法 */
export class EmbeddingDimensionConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingDimensionConfigError";
  }
}

/** 解析知识库向量维度：缺省 768，配置非法直接抛错（禁止猜维度） */
export function resolveEmbeddingDimension(env: NodeJS.ProcessEnv = process.env): number {
  const raw = (env.EMBEDDING_DIMENSION ?? "").trim();
  if (!raw) return DEFAULT_EMBEDDING_DIMENSION;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new EmbeddingDimensionConfigError(
      "EMBEDDING_DIMENSION 必须为正整数，当前为 " + raw,
    );
  }
  return parsed;
}

export interface KnowledgeVectorStoreOptions {
  collectionName?: string;
  dimension?: number;
  /** 可注入连接池（测试用） */
  pool?: Pool;
}

/** 创建知识库向量存储（PostgreSQL） */
export function createKnowledgeVectorStore(
  options: KnowledgeVectorStoreOptions = {},
): PostgresVectorStore {
  return new PostgresVectorStore({
    dimension: options.dimension ?? resolveEmbeddingDimension(),
    similarityMetric: "cosine",
    collectionName: options.collectionName ?? KNOWLEDGE_VECTOR_COLLECTION,
    pool: options.pool,
  });
}

/** 按句子边界切块（与旧实现保持一致：默认 2000 字符） */
export function splitKnowledgeTextIntoChunks(text: string, maxLength = 2000): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?。！？\n])\s+/);
  let currentChunk = "";

  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length <= maxLength) {
      currentChunk += (currentChunk ? " " : "") + sentence;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      currentChunk = sentence;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks.filter((chunk) => chunk.trim().length > 0);
}

export interface KnowledgeVectorInput {
  id: string;
  content: string;
  values: number[];
  documentId: string;
  documentName: string;
  chunkIndex?: number;
  totalChunks?: number;
  knowledgeBaseId?: string;
  fileType?: string;
  extraMetadata?: Record<string, unknown>;
}

/** 构造写入 rag_vectors 的向量对象（documentId 用于按文档过滤/删除） */
export function createKnowledgeVector(input: KnowledgeVectorInput): Vector {
  const chunkIndex = input.chunkIndex ?? 0;
  return {
    id: input.id,
    values: input.values,
    content: input.content,
    metadata: {
      documentId: input.documentId,
      documentName: input.documentName,
      chunkIndex,
      startPosition: 0,
      endPosition: input.content.length,
      totalChunks: input.totalChunks ?? chunkIndex + 1,
      knowledgeBaseId: input.knowledgeBaseId,
      fileType: input.fileType,
      ...(input.extraMetadata ?? {}),
    },
  };
}

/** 生成知识库向量 id（文档 id + chunk 序号，保证重复解析幂等 upsert） */
export function buildKnowledgeVectorId(documentId: string, chunkIndex: number): string {
  return documentId + "-chunk-" + String(chunkIndex);
}
