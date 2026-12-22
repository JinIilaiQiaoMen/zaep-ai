import { describe, it, expect, beforeEach } from "vitest";
import { SemanticCache } from "./semantic-cache";

describe("SemanticCache", () => {
  let cache: SemanticCache;

  beforeEach(() => {
    cache = new SemanticCache({
      backend: "memory",
      similarityThreshold: 0.85,
      ttl: 3600,
      maxEntries: 100,
    });
  });

  it("should store and lookup cache entries", async () => {
    await cache.store("什么是人工智能？", "人工智能是计算机科学的一个分支。", {
      modelUsed: "gpt-4",
    });

    const result = await cache.lookup("人工智能是什么？");

    expect(result.hit).toBe(true);
    expect(result.answer).toBe("人工智能是计算机科学的一个分支。");
    expect(result.similarity).toBeGreaterThan(0.85);
  });

  it("should return miss for unrelated queries", async () => {
    await cache.store("什么是人工智能？", "人工智能是计算机科学的一个分支。", {
      modelUsed: "gpt-4",
    });

    const result = await cache.lookup("今天天气怎么样？");

    expect(result.hit).toBe(false);
  });

  it("should return stats with hit rate", async () => {
    await cache.store("什么是人工智能？", "人工智能是计算机科学的一个分支。", {
      modelUsed: "gpt-4",
    });

    await cache.lookup("什么是人工智能？");
    await cache.lookup("什么是人工智能？");
    await cache.lookup("今天天气怎么样？");

    const stats = await cache.getStats();
    expect(stats.totalHits).toBe(2);
    expect(stats.totalMisses).toBe(1);
    expect(stats.hitRate).toBe(2 / 3);
  });

  it("should expire old entries", async () => {
    const shortCache = new SemanticCache({
      backend: "memory",
      similarityThreshold: 0.85,
      ttl: -1, // 立即过期
      maxEntries: 100,
    });

    await shortCache.store("什么是人工智能？", "人工智能是计算机科学的一个分支。", {
      modelUsed: "gpt-4",
    });

    const result = await shortCache.lookup("什么是人工智能？");
    expect(result.hit).toBe(false);
  });

  it("should clear all entries", async () => {
    await cache.store("问题1", "答案1");
    await cache.clear();

    const result = await cache.lookup("问题1");
    expect(result.hit).toBe(false);
  });

  it("should support custom embedder", async () => {
    const customCache = new SemanticCache({
      backend: "memory",
      similarityThreshold: 0.9,
      ttl: 3600,
      embedder: async (text: string) => {
        const vector = new Array(384).fill(0);
        vector[0] = text.length / 100;
        return vector;
      },
    });

    await customCache.store("测试", "这是测试结果");
    const result = await customCache.lookup("测试");

    expect(result.hit).toBe(true);
    expect(result.answer).toBe("这是测试结果");
  });
});
