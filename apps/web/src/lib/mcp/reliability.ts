/**
 * MCP 调用可靠性：令牌桶限流 + 指数退避重试
 *
 * 平台 API 的速率限制比想象中严格（例如 Amazon SP-API searchOrders 仅
 * 0.0056 RPS），全量拉单若靠逐单查询必然触发封禁。因此客户端侧必须先
 * 做主动限速，再对瞬时错误做退避重试，两者缺一不可。
 */

import { McpError } from "./errors";
import type { McpRateLimitConfig, McpRetryConfig } from "./types";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 令牌桶：按固定速率补充令牌，取不到令牌时等待而非失败 */
export class TokenBucket {
  private tokens: number;
  private lastRefillAt: number;
  private readonly capacity: number;
  private readonly refillPerMs: number;

  constructor(tokensPerSecond: number, burst?: number) {
    const rate = tokensPerSecond > 0 ? tokensPerSecond : Number.POSITIVE_INFINITY;
    this.refillPerMs = rate === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : rate / 1000;
    this.capacity = burst && burst > 0 ? burst : Math.max(1, Math.ceil(rate));
    this.tokens = this.capacity;
    this.lastRefillAt = Date.now();
  }

  /** 是否配置了有效限速（无限制时调用方可跳过等待） */
  get limited(): boolean {
    return Number.isFinite(this.refillPerMs);
  }

  private refill(): void {
    if (!this.limited) {
      this.tokens = this.capacity;
      this.lastRefillAt = Date.now();
      return;
    }
    const now = Date.now();
    const elapsed = now - this.lastRefillAt;
    if (elapsed <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefillAt = now;
  }

  /** 获取一个令牌，必要时等待到令牌可用 */
  async acquire(): Promise<void> {
    if (!this.limited) return;

    for (;;) {
      this.refill();
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      const deficit = 1 - this.tokens;
      const waitMs = Math.max(1, Math.ceil(deficit / this.refillPerMs));
      await sleep(waitMs);
    }
  }
}

/** 判断一个错误是否值得重试（限流、超时、5xx、连接中断） */
export function isRetryableError(error: unknown): boolean {
  if (error instanceof McpError) {
    const message = error.message;
    if (/HTTP (429|5\d\d)/.test(message)) return true;
    if (/超时|timeout/i.test(message)) return true;
    if (/ECONNRESET|ECONNREFUSED|EPIPE|socket hang up|连接已断开/i.test(message)) return true;
    // JSON-RPC 协议错误默认不重试（参数错误重试无意义）
    return false;
  }
  if (error instanceof Error) {
    return /超时|timeout|ECONNRESET|ECONNREFUSED|socket hang up/i.test(error.message);
  }
  return false;
}

export interface RetryOptions extends McpRetryConfig {
  /** 判定是否重试，默认 isRetryableError */
  shouldRetry?: (error: unknown) => boolean;
  /** 每次退避前的回调（用于审计/日志） */
  onRetry?: (info: { attempt: number; delayMs: number; error: unknown }) => void;
}

/**
 * 指数退避 + 抖动重试。
 *
 * 抖动用于打散多实例同时重试造成的「重试风暴」，避免把已限流的
 * 对端再次打满。
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(1, options.baseDelayMs ?? 300);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 5000);
  const shouldRetry = options.shouldRetry ?? isRetryableError;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !shouldRetry(error)) {
        throw error;
      }
      const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jittered = Math.round(exponential * (0.5 + Math.random() * 0.5));
      options.onRetry?.({ attempt, delayMs: jittered, error });
      await sleep(jittered);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** 从服务配置构建令牌桶；未配置限速时返回 null（调用方跳过等待） */
export function createRateLimiter(config?: McpRateLimitConfig): TokenBucket | null {
  if (!config || !config.tokensPerSecond || config.tokensPerSecond <= 0) {
    return null;
  }
  return new TokenBucket(config.tokensPerSecond, config.burst);
}
