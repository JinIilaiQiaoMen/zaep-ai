/**
 * 内存向量存储
 *
 * 基于内存 Map 的向量存储实现，适用于开发测试和小规模数据
 */

import { IVectorStore } from "./base";
import { Vector, SearchResult } from "../types";

export class MemoryVectorStore implements IVectorStore {
  private vectors: Map<string, Vector> = new Map();
  private dimension: number;
  private similarityMetric: "cosine" | "euclidean" | "dot_product";

  constructor(config?: {
    dimension?: number;
    similarityMetric?: "cosine" | "euclidean" | "dot_product";
  }) {
    this.dimension = config?.dimension ?? 1536;
    this.similarityMetric = config?.similarityMetric ?? "cosine";
  }

  add(vector: Vector): void {
    this.vectors.set(vector.id, vector);
  }

  addAll(vectors: Vector[]): void {
    for (const vec of vectors) {
      this.vectors.set(vec.id, vec);
    }
  }

  get(id: string): Vector | undefined {
    return this.vectors.get(id);
  }

  delete(id: string): boolean {
    return this.vectors.delete(id);
  }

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

  search(
    queryVector: number[],
    topK: number = 5,
    minScore: number = 0,
    filter?: Record<string, any>
  ): SearchResult[] {
    const results: SearchResult[] = [];

    for (const vec of this.vectors.values()) {
      if (filter) {
        if (filter.documentId && vec.metadata.documentId !== filter.documentId) {
          continue;
        }
        if (filter.knowledgeBaseId && vec.metadata.knowledgeBaseId !== filter.knowledgeBaseId) {
          continue;
        }
      }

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

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  hybridSearch(
    query: string,
    queryVector: number[],
    topK: number = 5,
    keywordWeight: number = 0.3,
    vectorWeight: number = 0.7,
    filter?: Record<string, any>
  ): SearchResult[] {
    const results: SearchResult[] = [];
    const keywords = this.extractKeywords(query);

    for (const vec of this.vectors.values()) {
      if (filter) {
        if (filter.documentId && vec.metadata.documentId !== filter.documentId) {
          continue;
        }
        if (filter.knowledgeBaseId && vec.metadata.knowledgeBaseId !== filter.knowledgeBaseId) {
          continue;
        }
      }

      const vectorScore = this.calculateSimilarity(queryVector, vec.values);
      const keywordScore = this.calculateKeywordScore(vec.content, keywords);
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

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }

  size(): number {
    return this.vectors.size;
  }

  clear(): void {
    this.vectors.clear();
  }

  getAll(): Vector[] {
    return Array.from(this.vectors.values());
  }

  private calculateSimilarity(a: number[], b: number[]): number {
    switch (this.similarityMetric) {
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

  private extractKeywords(query: string): string[] {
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

export default MemoryVectorStore;
