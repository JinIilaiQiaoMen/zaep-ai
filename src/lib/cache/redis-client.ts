import { createClient, type RedisClientType } from 'redis';

let redisClient: RedisClientType | null = null;
let isConnecting = false;

export interface RedisCacheConfig {
  ttl: number;
  keyPrefix: string;
  enabled: boolean;
}

export interface CacheOptions {
  ttl?: number;
  keyPrefix?: string;
  enabled?: boolean;
}

const DEFAULT_CONFIG: RedisCacheConfig = {
  ttl: 300,
  keyPrefix: 'zaep',
  enabled: true,
};

/**
 * 获取 Redis 客户端实例
 */
export async function getRedisClient(): Promise<RedisClientType | null> {
  if (redisClient?.isOpen) {
    return redisClient;
  }

  if (isConnecting) {
    // 等待连接完成
    let attempts = 0;
    while (isConnecting && attempts < 50) {
      await new Promise(resolve => setTimeout(resolve, 100));
      attempts++;
    }
    return redisClient?.isOpen ? redisClient : null;
  }

  const url = process.env.REDIS_URL || 'redis://localhost:6379';
  const enabled = process.env.REDIS_ENABLED !== 'false';

  if (!enabled) {
    return null;
  }

  isConnecting = true;
  try {
    const client = createClient({
      url,
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 50, 1000),
      },
    });

    client.on('error', (err) => {
      console.error('[Redis] Client error:', err.message);
    });

    client.on('connect', () => {
      console.log('[Redis] Connected');
    });

    await client.connect();
    redisClient = client as RedisClientType;
    return redisClient;
  } catch (error) {
    console.warn('[Redis] Connection failed, caching disabled:', (error as Error).message);
    redisClient = null;
    return null;
  } finally {
    isConnecting = false;
  }
}

/**
 * 关闭 Redis 连接
 */
export async function closeRedisClient(): Promise<void> {
  if (redisClient?.isOpen) {
    await redisClient.quit();
    redisClient = null;
  }
}

/**
 * 生成缓存键
 */
export function buildCacheKey(config: RedisCacheConfig, suffix: string): string {
  return `${config.keyPrefix}:${suffix}`;
}

/**
 * 获取缓存值
 */
export async function getCache<T>(key: string): Promise<T | null> {
  const client = await getRedisClient();
  if (!client) return null;

  try {
    const value = await client.get(key);
    if (!value) return null;
    return JSON.parse(value) as T;
  } catch (error) {
    console.warn('[Redis] getCache error:', (error as Error).message);
    return null;
  }
}

/**
 * 设置缓存值
 */
export async function setCache<T>(
  key: string,
  value: T,
  ttl: number = DEFAULT_CONFIG.ttl
): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    await client.set(key, JSON.stringify(value), { EX: ttl });
  } catch (error) {
    console.warn('[Redis] setCache error:', (error as Error).message);
  }
}

/**
 * 删除缓存
 */
export async function deleteCache(key: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    await client.del(key);
  } catch (error) {
    console.warn('[Redis] deleteCache error:', (error as Error).message);
  }
}

/**
 * 批量删除缓存（支持通配符）
 */
export async function deleteCachePattern(pattern: string): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    const keys: string[] = [];
    for await (const key of client.scanIterator({ MATCH: pattern, COUNT: 100 })) {
      keys.push(String(key));
    }
    if (keys.length > 0) {
      // redis client del 方法期望 string|string[]，TS 上 string[] 需断言
      await (client.del as unknown as (k: string[]) => Promise<number>)(keys);
    }
  } catch (error) {
    console.warn('[Redis] deleteCachePattern error:', (error as Error).message);
  }
}

/**
 * 缓存装饰器 - 用于函数级缓存
 */
export function cached<T>(options: CacheOptions = {}) {
  const config: RedisCacheConfig = {
    ...DEFAULT_CONFIG,
    ...options,
  };

  return function(
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ): PropertyDescriptor {
    const originalMethod = descriptor.value;

    descriptor.value = async function(...args: any[]): Promise<T> {
      if (!config.enabled) {
        return originalMethod.apply(this, args);
      }

      const cacheKey = buildCacheKey(
        config,
        `${propertyKey}:${JSON.stringify(args)}`
      );

      const cachedValue = await getCache<T>(cacheKey);
      if (cachedValue !== null) {
        return cachedValue;
      }

      const result = await originalMethod.apply(this, args);
      await setCache(cacheKey, result, config.ttl);
      return result;
    };

    return descriptor;
  };
}

/**
 * 缓存包装函数
 */
export async function withCache<T>(
  key: string,
  fn: () => Promise<T>,
  options: CacheOptions = {}
): Promise<T> {
  const config = { ...DEFAULT_CONFIG, ...options };

  if (!config.enabled) {
    return fn();
  }

  const cacheKey = buildCacheKey(config, key);
  const cachedValue = await getCache<T>(cacheKey);

  if (cachedValue !== null) {
    return cachedValue;
  }

  const result = await fn();
  await setCache(cacheKey, result, config.ttl);
  return result;
}

/**
 * 使缓存失效
 */
export async function invalidateCache(
  keyPrefix: string,
  pattern?: string
): Promise<void> {
  const fullPattern = pattern
    ? buildCacheKey({ keyPrefix, ttl: 0, enabled: true }, pattern)
    : `${keyPrefix}:*`;
  await deleteCachePattern(fullPattern);
}

export { RedisClientType };
