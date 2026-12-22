/**
 * API 安全增强中间件
 *
 * 提供：
 * - Rate Limiting（请求频率限制）
 * - CORS 跨域控制
 * - 请求签名验证
 * - IP 白名单
 */

import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

export interface SecurityConfig {
  enableRateLimit?: boolean;
  enableCors?: boolean;
  enableSignature?: boolean;
  enableIpWhitelist?: boolean;
  maxRequests?: number;
  windowMs?: number;
}

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

const DEFAULT_CONFIG: Required<SecurityConfig> = {
  enableRateLimit: true,
  enableCors: true,
  enableSignature: false,
  enableIpWhitelist: false,
  maxRequests: 100,
  windowMs: 60000,
};

export function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIP = request.headers.get("x-real-ip");
  const ip = forwarded?.split(",")[0]?.trim() ||
             realIP?.trim() ||
             "unknown";
  return ip;
}

export function rateLimit(
  maxRequests: number = 100,
  windowMs: number = 60000
) {
  return async (req: NextRequest): Promise<{ allowed: boolean; remaining: number; resetIn: number }> => {
    const ip = getClientIP(req);
    const now = Date.now();
    const key = `rate_limit:${ip}`;

    const record = rateLimitStore.get(key);

    if (!record || now > record.resetTime) {
      rateLimitStore.set(key, {
        count: 1,
        resetTime: now + windowMs,
      });
      return { allowed: true, remaining: maxRequests - 1, resetIn: windowMs };
    }

    if (record.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetIn: record.resetTime - now,
      };
    }

    record.count++;
    return {
      allowed: true,
      remaining: maxRequests - record.count,
      resetIn: record.resetTime - now,
    };
  };
}

export function verifySignature(
  secret: string,
  timestamp: string,
  signature: string
): boolean {
  const timestampNum = parseInt(timestamp, 10);
  const now = Date.now();

  if (Math.abs(now - timestampNum) > 300000) {
    return false;
  }

  const expected = crypto.createHmac('sha256', secret).update(timestamp).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

export function validateRequestBody(body: unknown, schema: any): { valid: boolean; errors?: string[] } {
  try {
    const result = schema.parse(body);
    return { valid: true };
  } catch (error: any) {
    const errors = error.errors?.map((e: any) => `${e.path.join(".")}: ${e.message}`) || ["Invalid request body"];
    return { valid: false, errors };
  }
}

export function addSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "1; mode=block");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains"
  );
  response.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';"
  );
  return response;
}

export function createCorsHeaders(origin?: string): Record<string, string> {
  const configured = process.env.ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean);
  const allowedOrigins = configured && configured.length > 0
    ? configured
    : ["http://localhost:5002", "http://localhost:3000"];

  // 生产禁用通配符；显式来源才能回显，否则不下发 ACAO（浏览器按同源处理）
  const isProd = process.env.NODE_ENV === "production";
  const allowsWildcard = !isProd && allowedOrigins.includes("*");

  const isAllowed =
    !!origin &&
    (allowsWildcard ||
      allowedOrigins.some((o) => {
        if (o.endsWith("/*")) return origin.startsWith(o.slice(0, -2));
        return o === origin;
      }));

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key, X-Request-ID",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };

  // 仅当来源被显式允许时才回显，绝不回退到 * 或首个来源
  if (isAllowed && origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  return headers;
}

export function handlePreflightRequest(request: NextRequest): NextResponse {
  const origin = request.headers.get("origin");
  const corsHeaders = createCorsHeaders(origin || undefined);

  return new NextResponse(null, {
    status: 204,
    headers: {
      ...corsHeaders,
      "Access-Control-Allow-Credentials": "true",
    },
  });
}

export class APISecurity {
  private config: Required<SecurityConfig>;

  constructor(config: SecurityConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async checkRequest(request: NextRequest): Promise<NextResponse | null> {
    if (this.config.enableRateLimit) {
      const limit = rateLimit(this.config.maxRequests, this.config.windowMs);
      const result = await limit(request);

      if (!result.allowed) {
        const response = NextResponse.json(
          {
            error: "请求过于频繁，请稍后再试",
            code: "RATE_LIMIT_EXCEEDED",
            retryAfter: Math.ceil(result.resetIn / 1000),
          },
          { status: 429 }
        );

        response.headers.set("Retry-After", Math.ceil(result.resetIn / 1000).toString());
        response.headers.set("X-RateLimit-Limit", this.config.maxRequests.toString());
        response.headers.set("X-RateLimit-Remaining", "0");
        response.headers.set("X-RateLimit-Reset", (Date.now() + result.resetIn).toString());

        return addSecurityHeaders(response);
      }
    }

    if (this.config.enableIpWhitelist) {
      const ip = getClientIP(request);
      const whitelist = process.env.IP_WHITELIST?.split(",") || [];

      if (whitelist.length > 0 && !whitelist.includes(ip)) {
        return NextResponse.json(
          {
            error: "IP地址不在白名单中",
            code: "IP_NOT_WHITELISTED",
          },
          { status: 403 }
        );
      }
    }

    return null;
  }

  wrapHandler(
    handler: (request: NextRequest) => Promise<NextResponse>
  ) {
    return async (request: NextRequest): Promise<NextResponse> => {
      if (request.method === "OPTIONS") {
        return handlePreflightRequest(request);
      }

      const securityCheck = await this.checkRequest(request);
      if (securityCheck) {
        return securityCheck;
      }

      const response = await handler(request);
      return addSecurityHeaders(response);
    };
  }
}

export const defaultSecurity = new APISecurity();
