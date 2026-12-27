/**
 * API 安全中间件
 *
 * 提供：
 * - Rate Limiting（请求频率限制）
 * - 请求参数校验
 * - 安全响应头
 */

import { NextRequest, NextResponse } from "next/server";

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

/** 存储条目上限，超过时先清理已过期记录，避免长期运行内存无界增长 */
const MAX_RATE_LIMIT_ENTRIES = 10000;

/**
 * 限流计数键。
 * 必须带上 windowMs 与 maxRequests：否则登录（10次/15分）与注册（5次/小时）会落在
 * 同一个键上，先触发的一方决定窗口与阈值，两个限流互相污染。
 */
function buildRateLimitKey(ip: string, config: RateLimitConfig): string {
  return `rate_limit:${config.windowMs}:${config.maxRequests}:${ip}`;
}

function pruneExpiredRateLimits(now: number): void {
  for (const [key, record] of rateLimitStore) {
    if (now > record.resetTime) rateLimitStore.delete(key);
  }
}

/**
 * 解析限流用的客户端地址。
 * 取 x-forwarded-for 的最后一段：该段由可信代理追加，客户端无法伪造更靠右的值；
 * 直接取第一段会被客户端任意填写，换一个值即可绕过限流。
 */
function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((hop) => hop.trim()).filter(Boolean);
    if (hops.length > 0) return hops[hops.length - 1];
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim();
  return "unknown";
}

export function rateLimit(
  config: RateLimitConfig = { windowMs: 60000, maxRequests: 100 }
) {
  return async (req: NextRequest): Promise<{ allowed: boolean; remaining: number; resetIn: number }> => {
    const ip = getClientIP(req);
    const now = Date.now();
    const key = buildRateLimitKey(ip, config);

    const record = rateLimitStore.get(key);

    if (!record || now > record.resetTime) {
      if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        pruneExpiredRateLimits(now);
      }
      rateLimitStore.set(key, {
        count: 1,
        resetTime: now + config.windowMs,
      });
      return { allowed: true, remaining: config.maxRequests - 1, resetIn: config.windowMs };
    }

    if (record.count >= config.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetIn: record.resetTime - now,
      };
    }

    record.count++;
    return {
      allowed: true,
      remaining: config.maxRequests - record.count,
      resetIn: record.resetTime - now,
    };
  };
}

export function addSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';"
  );
  return response;
}

export function validateRequest<T>(
  schema: { parse: (data: unknown) => T },
  data: unknown
): { success: true; data: T } | { success: false; error: string } {
  try {
    const parsed = schema.parse(data);
    return { success: true, data: parsed };
  } catch (error: any) {
    return {
      success: false,
      error: error.errors?.[0]?.message || error.message || "Validation failed",
    };
  }
}

export function sanitizeInput(input: string): string {
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .trim();
}

export function createRateLimitHeaders(
  limit: number,
  remaining: number,
  resetIn: number,
): Record<string, string> {
  return {
    "X-RateLimit-Limit": limit.toString(),
    "X-RateLimit-Remaining": remaining.toString(),
    "X-RateLimit-Reset": (Date.now() + resetIn).toString(),
  };
}

export function getRateLimitResponse(resetIn: number): NextResponse {
  return NextResponse.json(
    {
      error: "请求过于频繁，请稍后再试",
      retryAfter: Math.ceil(resetIn / 1000),
    },
    {
      status: 429,
      headers: {
        "Retry-After": Math.ceil(resetIn / 1000).toString(),
        "X-RateLimit-Remaining": "0",
      },
    }
  );
}
