/**
 * 简化的认证工具 - 不依赖 NextAuth
 *
 * 提供 JWT Token 认证功能
 */

import { SignJWT, jwtVerify } from "jose";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "生产环境必须配置 JWT_SECRET 环境变量，且长度至少 32 字符"
      );
    }
    console.warn(
      "[Auth] JWT_SECRET 未配置或强度不足，使用固定开发密钥。生产环境请立即配置强密钥！"
    );
    const devSecret = "zaep-dev-jwt-secret-do-not-use-in-production-only";
    return new TextEncoder().encode(devSecret.padEnd(32, "x"));
  }
  return new TextEncoder().encode(secret);
}

function getRefreshJwtSecret(): Uint8Array {
  const secret = process.env.REFRESH_JWT_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "生产环境必须配置 REFRESH_JWT_SECRET 环境变量，且长度至少 32 字符"
      );
    }
    console.warn(
      "[Auth] REFRESH_JWT_SECRET 未配置，使用 JWT_SECRET 作为回退。生产环境建议配置独立的刷新密钥。"
    );
    return getJwtSecret();
  }
  return new TextEncoder().encode(secret);
}

const JWT_SECRET = getJwtSecret();
const REFRESH_JWT_SECRET = getRefreshJwtSecret();

export interface UserPayload {
  id: string;
  email: string;
  name?: string;
  role: string;
  permissions?: string[];
  userId?: string;
  /** 所属组织；用于服务端会话注入灰度租户，客户端不可覆盖 */
  organizationId?: string;
  /** 内置只读演示访客标记：仅由服务端在环境变量启用时签发，middleware 据此强制写保护 */
  demo?: boolean;
}

export async function createToken(payload: UserPayload): Promise<string> {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);

  return token;
}

export async function verifyToken(token: string): Promise<UserPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    // 安全隔离：refresh 令牌不得当作访问令牌使用
    if ((payload as Record<string, unknown>).type === "refresh") {
      return null;
    }
    return payload as unknown as UserPayload;
  } catch {
    return null;
  }
}

export function extractTokenFromHeader(authHeader?: string | null): string | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.slice(7);
}

export function extractToken(authHeader?: string | null): string | null {
  return extractTokenFromHeader(authHeader || undefined);
}

/** 访问令牌 Cookie 名，需与 /api/auth 下发时保持一致 */
export const ACCESS_TOKEN_COOKIE = "access_token";

/** 从 Cookie 请求头中解析指定名称的值 */
export function extractCookieValue(
  cookieHeader: string | null | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/**
 * 解析当前请求的登录身份。
 * 优先 Authorization: Bearer，其次回退到 HttpOnly Cookie —— 前端部分页面使用同源裸 fetch，
 * 只带 Cookie 不带 Authorization，因此必须支持 Cookie 提取，否则会话接口无法做用户隔离。
 */
export async function getUserFromRequest(request: Request): Promise<UserPayload | null> {
  const authHeader = request.headers.get("authorization");
  const token =
    extractTokenFromHeader(authHeader) ??
    extractCookieValue(request.headers.get("cookie"), ACCESS_TOKEN_COOKIE);

  if (!token) {
    return null;
  }

  return await verifyToken(token);
}

export function requireAuth(getServerSideProps?: boolean) {
  return async function (request: Request): Promise<UserPayload> {
    const user = await getUserFromRequest(request);

    if (!user) {
      throw new Error("Unauthorized: Please login first");
    }

    return user;
  };
}

export function verifyApiKey(apiKey: string): boolean {
  const validApiKeys = process.env.VALID_API_KEYS?.split(",") || [];
  return validApiKeys.includes(apiKey);
}

export async function generateAccessToken(user: UserPayload): Promise<string> {
  const token = await new SignJWT({ ...user, type: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(JWT_SECRET);
  return token;
}

export async function generateRefreshToken(user: UserPayload): Promise<string> {
  const token = await new SignJWT({ id: user.id, email: user.email, type: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(REFRESH_JWT_SECRET);
  return token;
}

export async function generateTokenPair(user: UserPayload): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  const [accessToken, refreshToken] = await Promise.all([
    generateAccessToken(user),
    generateRefreshToken(user),
  ]);
  return {
    accessToken,
    refreshToken,
    // 必须与 accessToken 的实际 TTL（generateAccessToken 中的 1h）保持一致，
    // 否则客户端按 24 小时调度刷新，会长时间持有一枚已过期的令牌
    expiresIn: 60 * 60 * 1000,
  };
}

export async function verifyRefreshToken(token: string): Promise<UserPayload | null> {
  try {
    const { payload } = await jwtVerify(token, REFRESH_JWT_SECRET);
    // 安全隔离：仅 refresh 类型令牌可通过校验
    if ((payload as Record<string, unknown>).type !== "refresh") {
      return null;
    }
    return payload as unknown as UserPayload;
  } catch {
    return null;
  }
}

export function hasPermission(user: UserPayload, permission: string): boolean {
  if (!user.permissions) return false;
  if (user.permissions.includes("*")) return true;
  return user.permissions.includes(permission);
}

export function hasRole(user: UserPayload, roles: string[]): boolean {
  return roles.includes(user.role);
}
