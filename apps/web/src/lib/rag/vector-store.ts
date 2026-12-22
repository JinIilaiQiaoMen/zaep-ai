/**
 * 向量存储
 * 
 * 支持内存存储和文件存储，提供向量搜索功能
 */

import { Vector, VectorStoreConfig, SearchResult, TextChunk } from "./types";

export class VectorStore {
  private vectors: Map<string, Vector> = new Map();
  private config: VectorStoreConfig;

  constructor(config?: Partial<VectorStoreConfig>) {
    this.config = {
      dimension: config?.dimension ?? 1536,
      similarityMetric: config?.similarityMetric ?? "cosine",
      storageType: config?.storageType ?? "memory",
      storagePath: config?.storagePath,
    };
  }

  /**
   * 添加向量
   */
  add(vector: Vector): void {
    this.vectors.set(vector.id, vector);
  }

  /**
   * 批量添加向量
   */
  addAll(vectors: Vector[]): void {
    for (const vec of vectors) {
      this.vectors.set(vec.id, vec);
    }
  }

  /**
   * 根据 ID 获取向量
   */
  get(id: string): Vector | undefined {
    return this.vectors.get(id);
  }

  /**
   * 删除向量
   */
  delete(id: string): boolean {
    return this.vectors.delete(id);
  }

  /**
   * 根据文档 ID 删除所有相关向量
   */
  deleteByDocumentId(documentId: string): number {
    let count = 0;
    for (const [id, vec] of this.vectors) {
      if (vec.metadata.documentId === documentId) {
        this.vectors.delete(id);
        count++;
      }
    }
    return count;
  }

  /**
   * 搜索相似向量
   */
  search(queryVector: number[], topK: number = 5, minScore: number = 0): SearchResult[] {
    const results: SearchResult[] = [];

    for (const vec of this.vectors.values()) {
      const score = this.calculateSimilarity(queryVector, vec.values);

      if (score >= minScore) {
        results.push({
          chunk: {
            id: vec.id,
            content: vec.content,
            metadata: vec.metadata,
          },
          score,
          vector: vec.values,
        });
      }
    }

    // 按分数排序
    results.sort((a, b) => b.score - a.score);

    // 返回前 K 个
    return results.slice(0, topK);
  }

  /**
   * 混合搜索（关键词 + 向量）
   */
  hybridSearch(
    query: string,
    queryVector: number[],
    topK: number = 5,
    keywordWeight: number = 0.3,
    vectorWeight: number = 0.7
  ): SearchResult[] {
    const results: SearchResult[] = [];

    // 提取关键词
    const keywords = this.extractKeywords(query);

    for (const vec of this.vectors.values()) {
      // 向量相似度
      const vectorScore = this.calculateSimilarity(queryVector, vec.values);

      // 关键词匹配度
      const keywordScore = this.calculateKeywordScore(vec.content, keywords);

      // 混合分数
      const finalScore = vectorScore * vectorWeight + keywordScore * keywordWeight;

      results.push({
        chunk: {
          id: vec.id,
          content: vec.content,
          metadata: vec.metadata,
        },
        score: finalScore,
        vector: vec.values,
      });
    }

    // 按分数排序
    results.sort((a, b) => b.score - a.score);

    // 返回前 K 个
    return results.slice(0, topK);
  }

  /**
   * 获取向量数量
   */
  size(): number {
    return this.vectors.size;
  }

  /**
   * 清空存储
   */
  clear(): void {
    this.vectors.clear();
  }

  /**
   * 获取所有向量
   */
  getAll(): Vector[] {
    return Array.from(this.vectors.values());
  }

  /**
   * 从文本块和向量创建 Vector 对象
   */
  static createVector(chunk: TextChunk, values: number[]): Vector {
    return {
      id: chunk.id,
      values,
      metadata: chunk.metadata,
      content: chunk.content,
    };
  }

  // ==================== 私有方法 ====================

  /**
   * 计算相似度
   */
  private calculateSimilarity(a: number[], b: number[]): number {
    switch (this.config.similarityMetric) {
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

  /**
   * 余弦相似度
   */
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

  /**
   * 欧氏距离相似度（转换为 0-1 范围）
   */
  private euclideanSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = a[i] - b[i];
      sum += diff * diff;
    }

    const distance = Math.sqrt(sum);
    // 转换为相似度（距离越小，相似度越高）
    return 1 / (1 + distance);
  }

  /**
   * 点积
   */
  private dotProduct(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }

    return sum;
  }

  /**
   * 提取关键词
   */
  private extractKeywords(query: string): string[] {
    // 简单的关键词提取：按空格和标点分割，过滤停用词
    const stopWords = new Set([
      "的", "是", "在", "了", "和", "与", "或", "等", "也", "都",
      "the", "a", "an", "is", "are", "was", "were", "be", "been",
      "and", "or", "but", "in", "on", "at", "to", "for", "of",
    ]);

    const words = query
      .toLowerCase()
      .split(/[\s,，。！？.!?;:；：、]+/)
      .filter((word) => word.length > 1 && !stopWords.has(word));

    return [...new Set(words)];
  }

  /**
   * 计算关键词匹配分数
   */
  private calculateKeywordScore(text: string, keywords: string[]): number {
    if (keywords.length === 0) return 0;

    const lowerText = text.toLowerCase();
    let matchCount = 0;

    for (const keyword of keywords) {
      if (lowerText.includes(keyword)) {
        matchCount++;
      }
    }

    return matchCount / keywords.length;
  }
}

export default VectorStore;
