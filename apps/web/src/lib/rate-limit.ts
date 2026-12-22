import { createLogger } from '@/lib/logger';

const logger = createLogger('rate-limit');

interface RateLimitInfo {
  count: number;
  resetTime: number;
  lastUpdated: number;
}

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipSuccessfulRequests?: boolean;
}

interface PersistentRateLimitStore {
  get(key: string): RateLimitInfo | undefined;
  set(key: string, value: RateLimitInfo): void;
  delete(key: string): boolean;
  size: number;
  entries(): IterableIterator<[string, RateLimitInfo]>;
}

class MemoryRateLimitStore implements PersistentRateLimitStore {
  private store = new Map<string, RateLimitInfo>();

  get(key: string) { return this.store.get(key); }
  set(key: string, value: RateLimitInfo) { this.store.set(key, value); }
  delete(key: string) { return this.store.delete(key); }
  get size() { return this.store.size; }
  entries() { return this.store.entries(); }
}

class FileRateLimitStore implements PersistentRateLimitStore {
  private store = new Map<string, RateLimitInfo>();
  private filePath: string;
  private lastSaved = 0;
  private saveInterval = 5000;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.load();
  }

  private load() {
    try {
      const fs = require('fs');
      if (fs.existsSync(this.filePath)) {
        const data = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        for (const [key, value] of Object.entries(data)) {
          this.store.set(key, value as RateLimitInfo);
        }
        logger.info('速率限制数据已从文件加载', { count: this.store.size });
      }
    } catch (error) {
      logger.warn('加载速率限制数据失败', { error: String(error) });
    }
  }

  private save() {
    const now = Date.now();
    if (now - this.lastSaved < this.saveInterval) return;
    this.lastSaved = now;

    try {
      const fs = require('fs');
      const path = require('path');
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data: Record<string, RateLimitInfo> = {};
      for (const [key, value] of this.store.entries()) {
        if (now <= value.resetTime) {
          data[key] = value;
        }
      }
      fs.writeFileSync(this.filePath, JSON.stringify(data), 'utf-8');
    } catch (error) {
      logger.warn('保存速率限制数据失败', { error: String(error) });
    }
  }

  get(key: string) { return this.store.get(key); }
  set(key: string, value: RateLimitInfo) {
    this.store.set(key, value);
    this.save();
  }
  delete(key: string) {
    const result = this.store.delete(key);
    this.save();
    return result;
  }
  get size() { return this.store.size; }
  entries() { return this.store.entries(); }
}

const defaultConfig: RateLimitConfig = {
  windowMs: 60 * 1000,
  maxRequests: 100,
  skipSuccessfulRequests: false,
};

const STORE_PATH = process.env.RATE_LIMIT_STORE_PATH || '';
const rateLimitStore: PersistentRateLimitStore = STORE_PATH
  ? new FileRateLimitStore(STORE_PATH)
  : new MemoryRateLimitStore();

export function checkRateLimit(
  identifier: string,
  config: Partial<RateLimitConfig> = {}
): { success: boolean; remaining: number; resetTime: number } {
  const finalConfig = { ...defaultConfig, ...config };
  const now = Date.now();

  let info = rateLimitStore.get(identifier);

  if (!info || now > info.resetTime) {
    info = {
      count: 0,
      resetTime: now + finalConfig.windowMs,
      lastUpdated: now,
    };
    rateLimitStore.set(identifier, info);
  }

  info.count++;
  info.lastUpdated = now;

  const success = info.count <= finalConfig.maxRequests;
  const remaining = Math.max(0, finalConfig.maxRequests - info.count);
  const resetTime = info.resetTime;

  if (rateLimitStore.size > 1000) {
    for (const [key, value] of rateLimitStore.entries()) {
      if (now > value.resetTime) {
        rateLimitStore.delete(key);
      }
    }
  }

  return { success, remaining, resetTime };
}

export function getClientIP(request: Request): string {
  const headers = Object.fromEntries(request.headers.entries());

  return (
    headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    headers["x-real-ip"] ||
    headers["cf-connecting-ip"] ||
    "unknown"
  );
}

export function rateLimitMiddleware(config?: Partial<RateLimitConfig>) {
  return (request: Request) => {
    const ip = getClientIP(request);
    const result = checkRateLimit(ip, config);
    return result;
  };
}

export class RateLimiter {
  private prefix: string;

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  check(identifier: string, config?: Partial<RateLimitConfig>) {
    return checkRateLimit(`${this.prefix}:${identifier}`, config);
  }
}

export const strictRateLimiter = new RateLimiter("strict");
export const normalRateLimiter = new RateLimiter("normal");
export const looseRateLimiter = new RateLimiter("loose");

export const rateLimitStrategies = {
  strict: { windowMs: 60 * 1000, maxRequests: 10 },
  normal: { windowMs: 60 * 1000, maxRequests: 100 },
  loose: { windowMs: 60 * 1000, maxRequests: 300 },
  upload: { windowMs: 60 * 1000, maxRequests: 5 },
  analysis: { windowMs: 60 * 1000, maxRequests: 20 },
};

export function getRateLimitStats(): { totalEntries: number; activeEntries: number } {
  const now = Date.now();
  let active = 0;
  for (const [, value] of rateLimitStore.entries()) {
    if (now <= value.resetTime) active++;
  }
  return { totalEntries: rateLimitStore.size, activeEntries: active };
}
