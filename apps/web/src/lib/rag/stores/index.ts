/**
 * 向量存储工厂
 *
 * PostgreSQL 是唯一持久化后端：原 sqlite / database / file 存储类型统一映射到
 * PostgresVectorStore（rag_vectors + rag_keyword_index），不再回退 better-sqlite3。
 * memory 类型仍用于单测与无持久化场景。
 */

import type { Pool } from "pg";
import { IVectorStore, VectorStoreType } from "./base";
import { MemoryVectorStore } from "./memory-store";
import { PostgresVectorStore } from "./postgres-store";
import { VectorStoreConfig } from "../types";

export interface CreateVectorStoreOptions {
  type: VectorStoreType;
  dimension: number;
  similarityMetric?: "cosine" | "euclidean" | "dot_product";
  collectionName?: string;
  /** 已废弃：仅为兼容旧调用方保留，PostgreSQL 实现忽略该值 */
  dbPath?: string;
  apiUrl?: string;
  apiKey?: string;
  /** 可注入连接池（测试用），缺省使用共享连接池 */
  pool?: Pool;
}

export function createVectorStore(options: CreateVectorStoreOptions): IVectorStore {
  switch (options.type) {
    case "memory":
      return new MemoryVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
      });

    case "sqlite":
    case "chroma":
    case "qdrant":
    case "pgvector":
      return new PostgresVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
        collectionName: options.collectionName,
        pool: options.pool,
      });

    default:
      return new MemoryVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
      });
  }
}

export function getVectorStoreType(config?: Partial<VectorStoreConfig>): VectorStoreType {
  const storageType = config?.storageType || "memory";

  switch (storageType) {
    case "memory":
      return "memory";
    case "file":
    case "database":
      return "sqlite";
    default:
      return storageType as VectorStoreType;
  }
}
