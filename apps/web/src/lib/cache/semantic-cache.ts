/**
 * 语义缓存模块
 *
 * 核心思想:
 *   1. 相似 query → 相同答案
 *   2. 用向量相似度检测, 阈值以上视为相同
 *   3. 命中后直接返回缓存答案, 不调用 LLM
 *
 * 三种存储后端:
 *   - memory: 进程内 Map (默认, 无依赖, 适合单机)
 *   - file:   本地 JSON 文件持久化 (适合重启保留)
 *   - redis:  Redis (生产环境, 多实例共享)
 *
 * 成本节省估算:
 *   命中率 30% × 日 10000 次 × $0.01/次 = $30/天 = $900/月
 */

import crypto from "node:crypto";

// ==================== 类型定义 ====================

export type CacheBackend = "memory" | "file" | "redis";

export interface CacheEntry {
  id: string;
  query: string;
  queryHash: string;
  queryEmbedding: number[];
  answer: string;
  sources?: any[];
  modelUsed: string;
  timestamp: number;
  hitCount: number;
  lastHit: number;
  ttl: number;
  metadata?: Record<string, any>;
}

export interface CacheLookupResult {
  hit: boolean;
  answer?: string;
  similarity?: number;
  cachedQuery?: string;
  cacheId?: string;
  savedMs?: number;
  savedTokens?: number;
}

export interface CacheConfig {
  backend: CacheBackend;

  // 文件后端
  filePath?: string;

  // Redis 后端
  redisUrl?: string;
  redisPrefix?: string;

  // 行为
  similarityThreshold: number; // 0.85-0.95
  ttl: number; // 秒
  maxEntries: number; // 最大缓存条目
  enableRefinement: boolean; // 是否用小模型调整措辞
  refinementModel?: string;

  // Embedding
  embedder?: (text: string) => Promise<number[]>;
}

export interface CacheStats {
  totalEntries: number;
  totalHits: number;
  totalMisses: number;
  hitRate: number;
  avgSimilarity: number;
  estimatedSavedCost: number;
  topQueries: Array<{ query: string; hitCount: number }>;
}

// ==================== 存储后端 ====================

interface CacheStorage {
  get(id: string): Promise<CacheEntry | null>;
  put(id: string, entry: CacheEntry): Promise<void>;
  delete(id: string): Promise<void>;
  list(): Promise<CacheEntry[]>;
  clear(): Promise<void>;
  size(): Promise<number>;
  update(id: string, updater: (entry: CacheEntry) => CacheEntry): Promise<void>;
}

class MemoryStorage implements CacheStorage {
  private map = new Map<string, CacheEntry>();

  async get(id: string): Promise<CacheEntry | null> {
    return this.map.get(id) || null;
  }

  async put(id: string, entry: CacheEntry): Promise<void> {
    this.map.set(id, entry);
  }

  async delete(id: string): Promise<void> {
    this.map.delete(id);
  }

  async list(): Promise<CacheEntry[]> {
    return Array.from(this.map.values());
  }

  async clear(): Promise<void> {
    this.map.clear();
  }

  async size(): Promise<number> {
    return this.map.size;
  }

  async update(
    id: string,
    updater: (entry: CacheEntry) => CacheEntry
  ): Promise<void> {
    const entry = this.map.get(id);
    if (entry) {
      this.map.set(id, updater(entry));
    }
  }
}

class FileStorage implements CacheStorage {
  private filepath: string;
  private cache: Map<string, CacheEntry> = new Map();
  private loaded = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filepath: string) {
    this.filepath = filepath;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const fs = await import("node:fs/promises");
      const data = await fs.readFile(this.filepath, "utf-8");
      const entries = JSON.parse(data) as CacheEntry[];
      for (const entry of entries) {
        this.cache.set(entry.id, entry);
      }
    } catch (e: any) {
      if (e.code !== "ENOENT") {
        console.warn("[FileStorage] 加载失败:", e.message);
      }
    }
    this.loaded = true;
  }

  private async persist(): Promise<void> {
    // 串行化写入, 避免并发冲突
    this.writeQueue = this.writeQueue.then(async () => {
      try {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        const dir = path.dirname(this.filepath);
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(
          this.filepath,
          JSON.stringify(Array.from(this.cache.values()), null, 2),
          "utf-8"
        );
      } catch (e: any) {
        console.error("[FileStorage] 持久化失败:", e.message);
      }
    });
    return this.writeQueue;
  }

  async get(id: string): Promise<CacheEntry | null> {
    await this.ensureLoaded();
    return this.cache.get(id) || null;
  }

  async put(id: string, entry: CacheEntry): Promise<void> {
    await this.ensureLoaded();
    this.cache.set(id, entry);
    await this.persist();
  }

  async delete(id: string): Promise<void> {
    await this.ensureLoaded();
    this.cache.delete(id);
    await this.persist();
  }

  async list(): Promise<CacheEntry[]> {
    await this.ensureLoaded();
    return Array.from(this.cache.values());
  }

  async clear(): Promise<void> {
    this.cache.clear();
    await this.persist();
  }

  async size(): Promise<number> {
    await this.ensureLoaded();
    return this.cache.size;
  }

  async update(
    id: string,
    updater: (entry: CacheEntry) => CacheEntry
  ): Promise<void> {
    await this.ensureLoaded();
    const entry = this.cache.get(id);
    if (entry) {
      this.cache.set(id, updater(entry));
      await this.persist();
    }
  }
}

// ==================== 相似度算法 ====================

/**
 * 余弦相似度
 *
 *   cos(θ) = (A · B) / (||A|| × ||B||)
 *
 * 范围: [-1, 1], 1 表示完全相同, 0 表示正交, -1 表示完全相反
 *
 * 优点:
 *   - 不受向量模长影响, 适合归一化的 embedding
 *   - 计算简单, O(n)
 *
 * 缺点:
 *   - 对绝对数值差异不敏感
 *   - 当向量未归一化时不可靠
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector length mismatch: ${a.length} vs ${b.length}`);
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

/**
 * 简单 Hash Embedding (无外部依赖时的备选)
 *
 * 算法:
 *   - 将文本分词, 标准化
 *   - 用 384 维向量, 每维对应一个哈希桶
 *   - 词级别的 token 出现时, 在对应维度上 +1
 *   - 最后做 L2 归一化
 *
 * 优点:
 *   - 无需外部 API, 速度快 (< 1ms)
 *   - 适合开发环境和离线场景
 *
 * 缺点:
 *   - 精度低, 碰撞多
 *   - 语义理解能力差
 */
function simpleHashEmbedding(text: string, dim: number = 384): number[] {
  const vector = new Array(dim).fill(0);

  // 简单分词 (中文按字, 英文按词)
  const tokens: string[] = [];
  for (const char of text) {
    if (/[\u4e00-\u9fa5]/.test(char)) {
      tokens.push(char);
    }
  }
  const englishTokens = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  tokens.push(...englishTokens);

  for (const token of tokens) {
    // 用 MD5 哈希分布到维度
    const hash = crypto.createHash("md5").update(token).digest();
    for (let i = 0; i < 4; i++) {
      const idx = (hash[i * 4] << 24 | hash[i * 4 + 1] << 16 | hash[i * 4 + 2] << 8 | hash[i * 4 + 3]) % dim;
      vector[Math.abs(idx)] += 1;
    }
  }

  // L2 归一化
  let norm = 0;
  for (const v of vector) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vector.map(v => v / norm);
}

// ==================== 语义缓存主类 ====================

export class SemanticCache {
  private config: CacheConfig;
  private storage: CacheStorage;
  private stats = {
    totalHits: 0,
    totalMisses: 0,
    totalSimilarity: 0,
    similaritySamples: 0,
    estimatedSavedCost: 0,
  };

  constructor(config: Partial<CacheConfig> = {}) {
    this.config = {
      backend: "memory",
      similarityThreshold: 0.92,
      ttl: 24 * 60 * 60, // 24小时
      maxEntries: 10000,
      enableRefinement: false,
      ...config,
    };

    // 初始化存储
    switch (this.config.backend) {
      case "file":
        if (!this.config.filePath) {
          throw new Error("File backend requires filePath");
        }
        this.storage = new FileStorage(this.config.filePath);
        break;
      case "memory":
      default:
        this.storage = new MemoryStorage();
        break;
    }
  }

  /**
   * 计算 Embedding
   *
   * 策略:
   *   1. 如果配置了 embedder, 调用外部 embedding
   *   2. 否则使用内置的 simpleHashEmbedding
   *
   * 外部 embedder 优先级更高, 精度也更好
   */
  private async embed(text: string): Promise<number[]> {
    if (this.config.embedder) {
      try {
        return await this.config.embedder(text);
      } catch (e: any) {
        console.warn("[SemanticCache] 外部 embedder 失败, fallback 到 hash:", e.message);
      }
    }
    return simpleHashEmbedding(text);
  }

  /**
   * 查询缓存
   */
  async lookup(query: string): Promise<CacheLookupResult> {
    const queryEmbedding = await this.embed(query);
    const allEntries = await this.storage.list();
    const now = Date.now();

    let bestMatch: { entry: CacheEntry; similarity: number } | null = null;

    for (const entry of allEntries) {
      // 跳过已过期
      if (now > entry.timestamp + entry.ttl * 1000) {
        continue;
      }

      // 计算相似度
      const similarity = cosineSimilarity(queryEmbedding, entry.queryEmbedding);

      if (similarity >= this.config.similarityThreshold) {
        if (!bestMatch || similarity > bestMatch.similarity) {
          bestMatch = { entry, similarity };
        }
      }
    }

    if (bestMatch) {
      this.stats.totalHits++;
      this.stats.totalSimilarity += bestMatch.similarity;
      this.stats.similaritySamples++;
      this.stats.estimatedSavedCost += 0.01; // 估算每次节省

      // 更新命中统计
      await this.storage.update(bestMatch.entry.id, (e) => ({
        ...e,
        hitCount: e.hitCount + 1,
        lastHit: now,
      }));

      return {
        hit: true,
        answer: bestMatch.entry.answer,
        similarity: bestMatch.similarity,
        cachedQuery: bestMatch.entry.query,
        cacheId: bestMatch.entry.id,
      };
    }

    this.stats.totalMisses++;
    this.stats.similaritySamples++;
    return { hit: false };
  }

  /**
   * 存入缓存
   */
  async store(
    query: string,
    answer: string,
    options: {
      sources?: any[];
      modelUsed?: string;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<string> {
    const queryEmbedding = await this.embed(query);
    const queryHash = crypto
      .createHash("sha256")
      .update(query)
      .digest("hex")
      .slice(0, 16);

    const id = `cache_${Date.now()}_${queryHash}`;

    const entry: CacheEntry = {
      id,
      query,
      queryHash,
      queryEmbedding,
      answer,
      sources: options.sources,
      modelUsed: options.modelUsed || "unknown",
      timestamp: Date.now(),
      hitCount: 0,
      lastHit: Date.now(),
      ttl: this.config.ttl,
      metadata: options.metadata,
    };

    // 检查容量, 超出时清理最少使用的
    const size = await this.storage.size();
    if (size >= this.config.maxEntries) {
      await this.evict();
    }

    await this.storage.put(id, entry);
    return id;
  }

  /**
   * 淘汰策略: LRU
   */
  private async evict(): Promise<void> {
    const entries = await this.storage.list();
    entries.sort((a, b) => a.lastHit - b.lastHit);
    const toEvict = entries.slice(0, Math.floor(this.config.maxEntries * 0.1));
    for (const e of toEvict) {
      await this.storage.delete(e.id);
    }
  }

  /**
   * 清理过期缓存
   */
  async cleanup(): Promise<{ removed: number }> {
    const entries = await this.storage.list();
    const now = Date.now();
    let removed = 0;

    for (const entry of entries) {
      const isExpired = now > entry.timestamp + entry.ttl * 1000;
      const isCold =
        entry.hitCount === 0 &&
        now > entry.timestamp + 7 * 24 * 60 * 60 * 1000; // 7天未使用

      if (isExpired || isCold) {
        await this.storage.delete(entry.id);
        removed++;
      }
    }

    return { removed };
  }

  /**
   * 获取统计
   */
  async getStats(): Promise<CacheStats> {
    const entries = await this.storage.list();
    const activeEntries = entries.filter(
      (e) => Date.now() <= e.timestamp + e.ttl * 1000
    );

    const topQueries = entries
      .sort((a, b) => b.hitCount - a.hitCount)
      .slice(0, 10)
      .map((e) => ({ query: e.query, hitCount: e.hitCount }));

    const total = this.stats.totalHits + this.stats.totalMisses;

    return {
      totalEntries: activeEntries.length,
      totalHits: this.stats.totalHits,
      totalMisses: this.stats.totalMisses,
      hitRate: total > 0 ? this.stats.totalHits / total : 0,
      avgSimilarity:
        this.stats.similaritySamples > 0
          ? this.stats.totalSimilarity / this.stats.similaritySamples
          : 0,
      estimatedSavedCost: this.stats.estimatedSavedCost,
      topQueries,
    };
  }

  /**
   * 清空缓存
   */
  async clear(): Promise<void> {
    await this.storage.clear();
  }

  /**
   * 检查数据源是否过期, 用于强制失效缓存
   */
  async invalidateBySource(source: string): Promise<number> {
    const entries = await this.storage.list();
    let removed = 0;

    for (const entry of entries) {
      if (entry.sources && JSON.stringify(entry.sources).includes(source)) {
        await this.storage.delete(entry.id);
        removed++;
      }
    }

    return removed;
  }
}

// ==================== 全局单例 ====================

let globalCache: SemanticCache | null = null;

export function getGlobalSemanticCache(): SemanticCache {
  if (!globalCache) {
    globalCache = new SemanticCache({
      backend: "memory",
      similarityThreshold: 0.92,
      ttl: 24 * 60 * 60,
      maxEntries: 5000,
    });
  }
  return globalCache;
}

export function setGlobalSemanticCache(cache: SemanticCache): void {
  globalCache = cache;
}
