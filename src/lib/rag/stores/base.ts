/**
 * 向量存储接口
 *
 * 定义向量存储的标准接口，支持多种后端实现
 *  - 内存存储（MemoryVectorStore）
 *  - SQLite 存储（SQLiteVectorStore）
 *  - Chroma（扩展）
 *  - Qdrant（扩展）
 */

import { Vector, VectorStoreConfig, SearchResult, TextChunk } from "../types";

export interface IVectorStore {
  add(vector: Vector): Promise<void> | void;
  addAll(vectors: Vector[]): Promise<void> | void;
  get(id: string): Promise<Vector | undefined> | Vector | undefined;
  delete(id: string): Promise<boolean> | boolean;
  deleteByDocumentId(documentId: string): Promise<number> | number;
  search(
    queryVector: number[],
    topK?: number,
    minScore?: number,
    filter?: Record<string, any>
  ): Promise<SearchResult[]> | SearchResult[];
  hybridSearch(
    query: string,
    queryVector: number[],
    topK?: number,
    keywordWeight?: number,
    vectorWeight?: number,
    filter?: Record<string, any>
  ): Promise<SearchResult[]> | SearchResult[];
  size(): Promise<number> | number;
  clear(): Promise<void> | void;
  getAll(): Promise<Vector[]> | Vector[];
  deleteByFilter?(filter: Record<string, any>): Promise<number> | number;
}

export type VectorStoreType = "memory" | "sqlite" | "chroma" | "qdrant" | "pgvector";
