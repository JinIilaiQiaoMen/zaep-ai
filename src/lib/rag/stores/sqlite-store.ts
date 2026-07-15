/**
 * SQLite 向量存储
 *
 * 使用 SQLite 存储向量数据，支持持久化和简单的向量搜索
 * 结合倒排索引初筛 + 余弦相似度精排，提升搜索效率
 */

import Database from "better-sqlite3";
import { IVectorStore } from "./base";
import { Vector, SearchResult, TextChunk } from "../types";
import path from "path";
import fs from "fs";

export interface SQLiteVectorStoreConfig {
  dbPath?: string;
  dimension: number;
  similarityMetric?: "cosine" | "euclidean" | "dot_product";
  collectionName?: string;
}

export class SQLiteVectorStore implements IVectorStore {
  private db: Database.Database;
  private config: Required<SQLiteVectorStoreConfig>;

  constructor(config: SQLiteVectorStoreConfig) {
    this.config = {
      dimension: config.dimension,
      similarityMetric: config.similarityMetric ?? "cosine",
      dbPath: config.dbPath ?? path.join(process.cwd(), "data", "vector-store.db"),
      collectionName: config.collectionName ?? "default",
    };

    const dbDir = path.dirname(this.config.dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    this.db = new Database(this.config.dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("synchronous = NORMAL");
    this.initializeTables();
    this.initializeIndexes();
  }

  private initializeTables(): void {
    const { collectionName } = this.config;

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS vectors_${collectionName} (
        id TEXT PRIMARY KEY,
        vector BLOB NOT NULL,
        content TEXT NOT NULL,
        document_id TEXT,
        document_name TEXT,
        chunk_index INTEGER,
        start_position INTEGER,
        end_position INTEGER,
        token_count INTEGER,
        metadata_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS keyword_index_${collectionName} (
        keyword TEXT NOT NULL,
        vector_id TEXT NOT NULL,
        frequency INTEGER DEFAULT 1,
        PRIMARY KEY (keyword, vector_id),
        FOREIGN KEY (vector_id) REFERENCES vectors_${collectionName}(id) ON DELETE CASCADE
      );
    `);
  }

  private initializeIndexes(): void {
    const { collectionName } = this.config;

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_vectors_doc_${collectionName} 
        ON vectors_${collectionName}(document_id);
      
      CREATE INDEX IF NOT EXISTS idx_keyword_kw_${collectionName} 
        ON keyword_index_${collectionName}(keyword);
    `);
  }

  private serializeVector(values: number[]): Buffer {
    const float32Array = new Float32Array(values);
    return Buffer.from(float32Array.buffer);
  }

  private deserializeVector(buffer: Buffer): number[] {
    const float32Array = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4);
    return Array.from(float32Array);
  }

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

  async add(vector: Vector): Promise<void> {
    const { collectionName } = this.config;

    const insertStmt = this.db.prepare(`
      INSERT OR REPLACE INTO vectors_${collectionName}
        (id, vector, content, document_id, document_name, chunk_index,
         start_position, end_position, token_count, metadata_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const keywordStmt = this.db.prepare(`
      INSERT OR REPLACE INTO keyword_index_${collectionName} (keyword, vector_id, frequency)
      VALUES (?, ?, COALESCE(
        (SELECT frequency FROM keyword_index_${collectionName} WHERE keyword = ? AND vector_id = ?) + 1,
        1
      ))
    `);

    const transaction = this.db.transaction(() => {
      insertStmt.run(
        vector.id,
        this.serializeVector(vector.values),
        vector.content,
        vector.metadata.documentId || null,
        vector.metadata.documentName || null,
        vector.metadata.chunkIndex ?? null,
        vector.metadata.startPosition ?? null,
        vector.metadata.endPosition ?? null,
        vector.metadata.tokenCount ?? null,
        JSON.stringify(vector.metadata)
      );

      const keywords = this.extractKeywords(vector.content);
      for (const keyword of keywords) {
        keywordStmt.run(keyword, vector.id, keyword, vector.id);
      }
    });

    transaction();
  }

  async addAll(vectors: Vector[]): Promise<void> {
    for (const vec of vectors) {
      await this.add(vec);
    }
  }

  async get(id: string): Promise<Vector | undefined> {
    const { collectionName } = this.config;

    const row: any = this.db
      .prepare(`SELECT * FROM vectors_${collectionName} WHERE id = ?`)
      .get(id);

    if (!row) return undefined;

    return {
      id: row.id,
      values: this.deserializeVector(row.vector),
      content: row.content,
      metadata: JSON.parse(row.metadata_json || "{}"),
    };
  }

  async delete(id: string): Promise<boolean> {
    const { collectionName } = this.config;

    const result = this.db
      .prepare(`DELETE FROM vectors_${collectionName} WHERE id = ?`)
      .run(id);

    return result.changes > 0;
  }

  async deleteByDocumentId(documentId: string): Promise<number> {
    const { collectionName } = this.config;

    const result = this.db
      .prepare(`DELETE FROM vectors_${collectionName} WHERE document_id = ?`)
      .run(documentId);

    return result.changes;
  }

  async search(
    queryVector: number[],
    topK: number = 5,
    minScore: number = 0,
    filter?: Record<string, any>
  ): Promise<SearchResult[]> {
    const { collectionName, similarityMetric } = this.config;

    let query = `SELECT * FROM vectors_${collectionName}`;
    const params: any[] = [];
    const conditions: string[] = [];

    if (filter?.documentId) {
      conditions.push("document_id = ?");
      params.push(filter.documentId);
    }

    if (filter?.knowledgeBaseId) {
      conditions.push("json_extract(metadata_json, '$.knowledgeBaseId') = ?");
      params.push(filter.knowledgeBaseId);
    }

    if (conditions.length > 0) {
      query += " WHERE " + conditions.join(" AND ");
    }

    const rows: any[] = this.db.prepare(query).all(...params);

    const results: SearchResult[] = [];

    for (const row of rows) {
      const vectorValues = this.deserializeVector(row.vector);
      const score = this.calculateSimilarity(queryVector, vectorValues, similarityMetric);

      if (score >= minScore) {
        results.push({
          chunk: {
            id: row.id,
            content: row.content,
            metadata: JSON.parse(row.metadata_json || "{}"),
          },
          score,
          vector: vectorValues,
        });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  async hybridSearch(
    query: string,
    queryVector: number[],
    topK: number = 5,
    keywordWeight: number = 0.3,
    vectorWeight: number = 0.7,
    filter?: Record<string, any>
  ): Promise<SearchResult[]> {
    const { collectionName, similarityMetric } = this.config;

    const keywords = this.extractKeywords(query);

    if (keywords.length === 0) {
      return this.search(queryVector, topK, 0, filter);
    }

    let sql = `
      SELECT v.*, 
             SUM(COALESCE(ki.frequency, 0)) as keyword_score
      FROM vectors_${collectionName} v
      LEFT JOIN keyword_index_${collectionName} ki ON v.id = ki.vector_id
      WHERE ki.keyword IN (${keywords.map(() => "?").join(", ")})
    `;

    const params: any[] = [...keywords];

    if (filter?.documentId) {
      sql += " AND v.document_id = ?";
      params.push(filter.documentId);
    }

    if (filter?.knowledgeBaseId) {
      sql += " AND json_extract(v.metadata_json, '$.knowledgeBaseId') = ?";
      params.push(filter.knowledgeBaseId);
    }

    sql += `
      GROUP BY v.id
      ORDER BY keyword_score DESC
      LIMIT ?
    `;
    params.push(Math.min(topK * 10, 100));

    const rows: any[] = this.db.prepare(sql).all(...params);

    const maxKeywordScore = Math.max(...rows.map((r) => r.keyword_score), 1);

    const results: SearchResult[] = [];

    for (const row of rows) {
      const vectorValues = this.deserializeVector(row.vector);
      const vectorScore = this.calculateSimilarity(queryVector, vectorValues, similarityMetric);
      const keywordScore = row.keyword_score / maxKeywordScore;
      const finalScore = vectorScore * vectorWeight + keywordScore * keywordWeight;

      results.push({
        chunk: {
          id: row.id,
          content: row.content,
          metadata: JSON.parse(row.metadata_json || "{}"),
        },
        score: finalScore,
        vector: vectorValues,
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  async size(): Promise<number> {
    const { collectionName } = this.config;

    const row: any = this.db
      .prepare(`SELECT COUNT(*) as count FROM vectors_${collectionName}`)
      .get();

    return row.count;
  }

  async clear(): Promise<void> {
    const { collectionName } = this.config;

    this.db.exec(`
      DELETE FROM vectors_${collectionName};
      DELETE FROM keyword_index_${collectionName};
    `);
  }

  async getAll(): Promise<Vector[]> {
    const { collectionName } = this.config;

    const rows: any[] = this.db
      .prepare(`SELECT * FROM vectors_${collectionName}`)
      .all();

    return rows.map((row) => ({
      id: row.id,
      values: this.deserializeVector(row.vector),
      content: row.content,
      metadata: JSON.parse(row.metadata_json || "{}"),
    }));
  }

  private calculateSimilarity(
    a: number[],
    b: number[],
    metric: string
  ): number {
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

    const distance = Math.sqrt(sum);
    return 1 / (1 + distance);
  }

  private dotProduct(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }

    return sum;
  }

  close(): void {
    this.db.close();
  }
}

export default SQLiteVectorStore;
