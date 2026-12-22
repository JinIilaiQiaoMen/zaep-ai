/**
 * Redis 缓存层
 *
 * 提供高性能的缓存功能
 */

export interface CacheOptions {
  ttl?: number;
  prefix?: string;
}

export interface CacheItem<T> {
  value: T;
  expiresAt: number;
}

export class RedisCache {
  private store: Map<string, CacheItem<any>>;
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    this.store = new Map();

    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000);
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, item] of this.store.entries()) {
      if (item.expiresAt < now) {
        this.store.delete(key);
      }
    }
  }

  async get<T>(key: string): Promise<T | null> {
    const item = this.store.get(key);

    if (!item) {
      return null;
    }

    if (item.expiresAt < Date.now()) {
      this.store.delete(key);
      return null;
    }

    return item.value as T;
  }

  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<void> {
    const ttl = options.ttl || 3600;
    const expiresAt = Date.now() + ttl * 1000;

    this.store.set(key, {
      value,
      expiresAt,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async delPattern(pattern: string): Promise<void> {
    const regex = new RegExp(pattern.replace("*", ".*"));
    for (const key of this.store.keys()) {
      if (regex.test(key)) {
        this.store.delete(key);
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    const item = this.store.get(key);
    if (!item) return false;
    if (item.expiresAt < Date.now()) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  async ttl(key: string): Promise<number> {
    const item = this.store.get(key);
    if (!item) return -1;
    if (item.expiresAt < Date.now()) {
      this.store.delete(key);
      return -1;
    }
    return Math.floor((item.expiresAt - Date.now()) / 1000);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }

  async keys(pattern?: string): Promise<string[]> {
    if (!pattern) {
      return Array.from(this.store.keys());
    }

    const regex = new RegExp(pattern.replace("*", ".*"));
    return Array.from(this.store.keys()).filter(key => regex.test(key));
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    this.store.clear();
  }
}

export const cache = new RedisCache();

export async function withCache<T>(
  key: string,
  fn: () => Promise<T>,
  optionsOrTtl?: CacheOptions & { ttl?: number } | number
): Promise<T> {
  const cached = await cache.get<T>(key);
  if (cached !== null) {
    return cached;
  }

  const result = await fn();
  const options = typeof optionsOrTtl === 'number' 
    ? { ttl: optionsOrTtl / 1000 } 
    : (optionsOrTtl || {});
  await cache.set(key, result, options);
  return result;
}

export async function invalidateCache(pattern: string): Promise<void> {
  await cache.delPattern(pattern);
}
