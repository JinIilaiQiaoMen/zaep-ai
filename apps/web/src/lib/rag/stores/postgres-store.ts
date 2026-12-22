/**
 * PostgreSQL 向量存储（替代原 SQLiteVectorStore）
 *
 * 使用静态表 rag_vectors + rag_keyword_index：
 *  - collection 作为普通列，不做动态表名拼接；
 *  - 向量以 Float32 二进制写入 bytea，读取时反序列化；
 *  - 沿用原 SQLite 实现的 JavaScript 相似度算法（cosine/euclidean/dot_product）与关键词提取逻辑；
 *  - 不引入 pgvector，检索在 JS 层精排，关键词初筛走 rag_keyword_index 索引；
 *  - 任何数据库错误直接抛出，禁止返回空结果冒充成功。
 */

import type { Pool, PoolClient } from "pg";
import { pool as sharedPool, withTransaction } from "../../db/connection";
import type { IVectorStore } from "./base";
import type { SearchResult, TextChunk, Vector } from "../types";

export interface PostgresVectorStoreConfig {
  dimension: number;
  similarityMetric?: "cosine" | "euclidean" | "dot_product";
  collectionName?: string;
  /** 可注入连接池（测试用）；缺省使用共享连接池 */
  pool?: Pool;
}

type SimilarityMetric = "cosine" | "euclidean" | "dot_product";

interface RagVectorRow {
  id: string;
  vector: Buffer;
  content: string;
  document_id: string | null;
  document_name: string | null;
  chunk_index: number | null;
  start_position: number | null;
  end_position: number | null;
  token_count: number | null;
  metadata: Record<string, unknown> | null;
}

interface HybridSearchRow extends RagVectorRow {
  keyword_score: string | number | null;
}

const VECTOR_COLUMNS =
  "id, vector, content, document_id, document_name, chunk_index, start_position, end_position, token_count, metadata";

export class PostgresVectorStore implements IVectorStore {
  private readonly pool: Pool;
  private readonly dimension: number;
  private readonly similarityMetric: SimilarityMetric;
  private readonly collectionName: string;

  constructor(config: PostgresVectorStoreConfig) {
    this.pool = config.pool ?? sharedPool;
    this.dimension = config.dimension;
    this.similarityMetric = config.similarityMetric ?? "cosine";
    this.collectionName = config.collectionName ?? "default";
  }

  /** 写入单个向量（同一 id 为幂等 upsert，并重建该向量的关键词索引） */
  async add(vector: Vector): Promise<void> {
    await withTransaction(async (client) => {
      await this.insertVector(client, vector);
    }, this.pool);
  }

  /** 批量写入向量（同一事务，任一条失败整体回滚） */
  async addAll(vectors: Vector[]): Promise<void> {
    await withTransaction(async (client) => {
      for (const vector of vectors) {
        await this.insertVector(client, vector);
      }
    }, this.pool);
  }

  async get(id: string): Promise<Vector | undefined> {
    const result = await this.pool.query<RagVectorRow>(
      "SELECT " + VECTOR_COLUMNS + " FROM rag_vectors WHERE collection = $1 AND id = $2",
      [this.collectionName, id],
    );
    if (!result.rowCount) return undefined;
    return this.rowToVector(result.rows[0]);
  }

  async delete(id: string): Promise<boolean> {
    return withTransaction(async (client) => {
      await client.query(
        "DELETE FROM rag_keyword_index WHERE collection = $1 AND vector_id = $2",
        [this.collectionName, id],
      );
      const result = await client.query(
        "DELETE FROM rag_vectors WHERE collection = $1 AND id = $2",
        [this.collectionName, id],
      );
      return (result.rowCount ?? 0) > 0;
    }, this.pool);
  }

  async deleteByDocumentId(documentId: string): Promise<number> {
    return withTransaction(async (client) => {
      await client.query(
        "DELETE FROM rag_keyword_index WHERE collection = $1 AND vector_id IN " +
          "(SELECT id FROM rag_vectors WHERE collection = $1 AND document_id = $2)",
        [this.collectionName, documentId],
      );
      const result = await client.query(
        "DELETE FROM rag_vectors WHERE collection = $1 AND document_id = $2",
        [this.collectionName, documentId],
      );
      return result.rowCount ?? 0;
    }, this.pool);
  }

  /** 纯向量相似度检索（JS 层计算相似度，语义与原 SQLite 实现一致） */
  async search(
    queryVector: number[],
    topK: number = 5,
    minScore: number = 0,
    filter?: Record<string, any>,
  ): Promise<SearchResult[]> {
    this.assertDimension(queryVector, "查询");

    const params: unknown[] = [this.collectionName];
    const conditions: string[] = ["collection = $1"];
    if (filter?.documentId) {
      params.push(filter.documentId);
      conditions.push("document_id = $" + params.length);
    }
    if (filter?.knowledgeBaseId) {
      params.push(filter.knowledgeBaseId);
      conditions.push("metadata->>'knowledgeBaseId' = $" + params.length);
    }

    const result = await this.pool.query<RagVectorRow>(
      "SELECT " +
        VECTOR_COLUMNS +
        " FROM rag_vectors WHERE " +
        conditions.join(" AND "),
      params,
    );

    const results: SearchResult[] = [];
    for (const row of result.rows) {
      const vectorValues = this.deserializeVector(row.vector);
      const score = this.calculateSimilarity(queryVector, vectorValues, this.similarityMetric);
      if (score >= minScore) {
        results.push({
          chunk: {
            id: row.id,
            content: row.content,
            metadata: this.toMetadata(row),
          },
          score,
          vector: vectorValues,
        });
      }
    }
    results.sort((left, right) => right.score - left.score);
    return results.slice(0, topK);
  }

  /**
   * 混合检索：先用 rag_keyword_index 做关键词初筛，再用 JS 计算向量相似度并按权重融合。
   * 关键词提取逻辑与原 SQLite 实现保持一致。
   */
  async hybridSearch(
    query: string,
    queryVector: number[],
    topK: number = 5,
    keywordWeight: number = 0.3,
    vectorWeight: number = 0.7,
    filter?: Record<string, any>,
  ): Promise<SearchResult[]> {
    this.assertDimension(queryVector, "查询");

    const keywords = this.extractKeywords(query);
    if (keywords.length === 0) {
      return this.search(queryVector, topK, 0, filter);
    }

    const params: unknown[] = [this.collectionName, keywords];
    const conditions: string[] = ["v.collection = $1", "ki.keyword = ANY($2::text[])"];
    if (filter?.documentId) {
      params.push(filter.documentId);
      conditions.push("v.document_id = $" + params.length);
    }
    if (filter?.knowledgeBaseId) {
      params.push(filter.knowledgeBaseId);
      conditions.push("v.metadata->>'knowledgeBaseId' = $" + params.length);
    }
    params.push(Math.min(topK * 10, 100));
    const limitPlaceholder = "$" + params.length;

    const sql =
      "SELECT v.id, v.vector, v.content, v.document_id, v.document_name, v.chunk_index, " +
      "v.start_position, v.end_position, v.token_count, v.metadata, " +
      "SUM(COALESCE(ki.frequency, 1)) AS keyword_score " +
      "FROM rag_vectors v " +
      "JOIN rag_keyword_index ki ON ki.collection = v.collection AND ki.vector_id = v.id " +
      "WHERE " +
      conditions.join(" AND ") +
      " GROUP BY v.collection, v.id " +
      "ORDER BY keyword_score DESC LIMIT " +
      limitPlaceholder;

    const result = await this.pool.query<HybridSearchRow>(sql, params);
    const maxKeywordScore = Math.max(
      ...result.rows.map((row) => Number(row.keyword_score ?? 0)),
      1,
    );

    const results: SearchResult[] = [];
    for (const row of result.rows) {
      const vectorValues = this.deserializeVector(row.vector);
      const vectorScore = this.calculateSimilarity(
        queryVector,
        vectorValues,
        this.similarityMetric,
      );
      const keywordScore = Number(row.keyword_score ?? 0) / maxKeywordScore;
      results.push({
        chunk: {
          id: row.id,
          content: row.content,
          metadata: this.toMetadata(row),
        },
        score: vectorScore * vectorWeight + keywordScore * keywordWeight,
        vector: vectorValues,
      });
    }
    results.sort((left, right) => right.score - left.score);
    return results.slice(0, topK);
  }

  /**
   * 纯关键词检索：不依赖 query 向量。
   * 用于 Embedding 服务不可用时的降级路径，避免知识库检索直接失败。
   */
  async keywordSearch(
    query: string,
    topK: number = 5,
    filter?: Record<string, any>,
  ): Promise<SearchResult[]> {
    const keywords = this.extractKeywords(query);
    if (keywords.length === 0) {
      return [];
    }

    const params: unknown[] = [this.collectionName, keywords];
    const conditions: string[] = ["v.collection = $1", "ki.keyword = ANY($2::text[])"];
    if (filter?.documentId) {
      params.push(filter.documentId);
      conditions.push("v.document_id = $" + params.length);
    }
    if (filter?.knowledgeBaseId) {
      params.push(filter.knowledgeBaseId);
      conditions.push("v.metadata->>'knowledgeBaseId' = $" + params.length);
    }
    params.push(Math.min(topK * 10, 100));
    const limitPlaceholder = "$" + params.length;

    const sql =
      "SELECT v.id, v.vector, v.content, v.document_id, v.document_name, v.chunk_index, " +
      "v.start_position, v.end_position, v.token_count, v.metadata, " +
      "SUM(COALESCE(ki.frequency, 1)) AS keyword_score " +
      "FROM rag_vectors v " +
      "JOIN rag_keyword_index ki ON ki.collection = v.collection AND ki.vector_id = v.id " +
      "WHERE " +
      conditions.join(" AND ") +
      " GROUP BY v.collection, v.id " +
      "ORDER BY keyword_score DESC LIMIT " +
      limitPlaceholder;

    const result = await this.pool.query<HybridSearchRow>(sql, params);
    if (result.rows.length === 0) {
      return [];
    }

    const maxKeywordScore = Math.max(
      ...result.rows.map((row) => Number(row.keyword_score ?? 0)),
      1,
    );

    const results: SearchResult[] = result.rows.map((row) => ({
      chunk: {
        id: row.id,
        content: row.content,
        metadata: this.toMetadata(row),
      },
      score: Number(row.keyword_score ?? 0) / maxKeywordScore,
      vector: this.deserializeVector(row.vector),
    }));

    results.sort((left, right) => right.score - left.score);
    return results.slice(0, topK);
  }

  async size(): Promise<number> {
    const result = await this.pool.query<{ count: number }>(
      "SELECT COUNT(*)::integer AS count FROM rag_vectors WHERE collection = $1",
      [this.collectionName],
    );
    return result.rows[0].count;
  }

  async clear(): Promise<void> {
    await withTransaction(async (client) => {
      await client.query("DELETE FROM rag_keyword_index WHERE collection = $1", [
        this.collectionName,
      ]);
      await client.query("DELETE FROM rag_vectors WHERE collection = $1", [this.collectionName]);
    }, this.pool);
  }

  async getAll(): Promise<Vector[]> {
    const result = await this.pool.query<RagVectorRow>(
      "SELECT " + VECTOR_COLUMNS + " FROM rag_vectors WHERE collection = $1",
      [this.collectionName],
    );
    return result.rows.map((row) => this.rowToVector(row));
  }

  // ==================== 内部实现 ====================

  private async insertVector(client: PoolClient, vector: Vector): Promise<void> {
    this.assertDimension(vector.values, "写入");

    const metadata = (vector.metadata ?? {}) as TextChunk["metadata"];
    const keywordFrequencies = this.extractKeywordFrequencies(vector.content);

    await client.query(
      "INSERT INTO rag_vectors " +
        "(collection, id, vector, content, document_id, document_name, chunk_index, " +
        "start_position, end_position, token_count, metadata) " +
        "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb) " +
        "ON CONFLICT (collection, id) DO UPDATE SET " +
        "vector = EXCLUDED.vector, content = EXCLUDED.content, " +
        "document_id = EXCLUDED.document_id, document_name = EXCLUDED.document_name, " +
        "chunk_index = EXCLUDED.chunk_index, start_position = EXCLUDED.start_position, " +
        "end_position = EXCLUDED.end_position, token_count = EXCLUDED.token_count, " +
        "metadata = EXCLUDED.metadata, created_at = now()",
      [
        this.collectionName,
        vector.id,
        this.serializeVector(vector.values),
        vector.content,
        metadata.documentId ?? null,
        metadata.documentName ?? null,
        metadata.chunkIndex ?? null,
        metadata.startPosition ?? null,
        metadata.endPosition ?? null,
        metadata.tokenCount ?? null,
        JSON.stringify(metadata),
      ],
    );

    // 幂等：先清掉旧关键词，再写入当前内容的关键词频次，避免重复写入留下脏索引
    await client.query(
      "DELETE FROM rag_keyword_index WHERE collection = $1 AND vector_id = $2",
      [this.collectionName, vector.id],
    );
    for (const entry of keywordFrequencies) {
      await client.query(
        "INSERT INTO rag_keyword_index (collection, keyword, vector_id, frequency) " +
          "VALUES ($1, $2, $3, $4) " +
          "ON CONFLICT (collection, keyword, vector_id) DO UPDATE SET frequency = EXCLUDED.frequency",
        [this.collectionName, entry.keyword, vector.id, entry.frequency],
      );
    }
  }

  private serializeVector(values: number[]): Buffer {
    const float32Array = new Float32Array(values);
    return Buffer.from(float32Array.buffer);
  }

  private deserializeVector(buffer: Buffer): number[] {
    const copy = Buffer.from(buffer);
    const float32Array = new Float32Array(
      copy.buffer,
      copy.byteOffset,
      copy.byteLength / 4,
    );
    return Array.from(float32Array);
  }

  private assertDimension(values: number[], context: string): void {
    if (!Array.isArray(values)) {
      throw new Error("向量维度校验失败（" + context + "）：向量不是数组");
    }
    if (values.length !== this.dimension) {
      throw new Error(
        "向量维度校验失败（" +
          context +
          "）：期望维度 " +
          String(this.dimension) +
          "，实际 " +
          String(values.length),
      );
    }
  }

  private rowToVector(row: RagVectorRow): Vector {
    return {
      id: row.id,
      values: this.deserializeVector(row.vector),
      content: row.content,
      metadata: this.toMetadata(row),
    };
  }

  private toMetadata(row: RagVectorRow): TextChunk["metadata"] {
    const raw = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    return {
      documentId: (raw.documentId as string) ?? row.document_id ?? "",
      documentName: (raw.documentName as string) ?? row.document_name ?? "",
      chunkIndex: (raw.chunkIndex as number) ?? row.chunk_index ?? 0,
      startPosition: (raw.startPosition as number) ?? row.start_position ?? 0,
      endPosition: (raw.endPosition as number) ?? row.end_position ?? 0,
      tokenCount: (raw.tokenCount as number) ?? row.token_count ?? undefined,
      ...raw,
    } as TextChunk["metadata"];
  }

  /** 关键词提取：与原 SQLite 实现完全一致（停用词 + 分隔符 + 长度>=2 + 去重 + 最多 50 个） */
  private extractKeywords(text: string): string[] {
    const stopWords = new Set([
      "的", "是", "在", "了", "和", "与", "或", "等", "也", "都",
      "the", "a", "an", "is", "are", "was", "were", "be", "been",
      "and", "or", "but", "in", "on", "at", "to", "for", "of",
    ]);

    const words = text
      .toLowerCase()
      .split(/[\s,，。！？.!?;:；：、\n\r\t]+/)
      .filter((word) => word.length >= 2 && !stopWords.has(word));

    return [...new Set(words)].slice(0, 50);
  }

  /** 关键词频次：沿用原索引表 frequency 语义，按词在文本中出现次数统计（至少 1） */
  private extractKeywordFrequencies(content: string): Array<{ keyword: string; frequency: number }> {
    const lowerContent = content.toLowerCase();
    return this.extractKeywords(content).map((keyword) => ({
      keyword,
      frequency: Math.max(1, this.countOccurrences(lowerContent, keyword)),
    }));
  }

  private countOccurrences(text: string, keyword: string): number {
    if (!keyword) return 0;
    let count = 0;
    let index = text.indexOf(keyword);
    while (index !== -1) {
      count += 1;
      index = text.indexOf(keyword, index + keyword.length);
    }
    return count;
  }

  // ==================== 相似度算法（沿用原实现） ====================

  private calculateSimilarity(a: number[], b: number[], metric: SimilarityMetric): number {
    switch (metric) {
      case "cosine":
        return this.cosineSimilarity(a, b);
      case "euclidean":
        return this.euclideanSimilarity(a, b);
      case "dot_product":
        return this.dotProduct(a, b);
      default:
        return this.cosineSimilarity(a, b);
    }
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  private euclideanSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }
    return 1 / (1 + Math.sqrt(sum));
  }

  private dotProduct(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }
}
