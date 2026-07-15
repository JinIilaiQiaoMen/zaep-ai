/**
 * 向量存储工厂
 *
 * 根据配置创建不同的向量存储后端
 */

import { IVectorStore, VectorStoreType } from "./base";
import { MemoryVectorStore } from "./memory-store";
import { SQLiteVectorStore } from "./sqlite-store";
import { VectorStoreConfig } from "../types";

export interface CreateVectorStoreOptions {
  type: VectorStoreType;
  dimension: number;
  similarityMetric?: "cosine" | "euclidean" | "dot_product";
  collectionName?: string;
  dbPath?: string;
  apiUrl?: string;
  apiKey?: string;
}

export function createVectorStore(options: CreateVectorStoreOptions): IVectorStore {
  switch (options.type) {
    case "memory":
      return new MemoryVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
      });

    case "sqlite":
      return new SQLiteVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
        dbPath: options.dbPath,
        collectionName: options.collectionName,
      });

    case "chroma":
    case "qdrant":
    case "pgvector":
      console.warn(`[VectorStore] ${options.type} store not fully implemented yet, falling back to sqlite`);
      return new SQLiteVectorStore({
        dimension: options.dimension,
        similarityMetric: options.similarityMetric,
        dbPath: options.dbPath,
        collectionName: options.collectionName,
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
