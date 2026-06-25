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

export async function getUserFromRequest(request: Request): Promise<UserPayload | null> {
  const authHeader = request.headers.get("authorization");
  const token = extractTokenFromHeader(authHeader);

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
  const token = await new SignJWT({ ...user })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(JWT_SECRET);
  return token;
}

export async function generateRefreshToken(user: UserPayload): Promise<string> {
  const token = await new SignJWT({ id: user.id, email: user.email })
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
    expiresIn: 24 * 60 * 60 * 1000,
  };
}

export async function verifyRefreshToken(token: string): Promise<UserPayload | null> {
  try {
    const { payload } = await jwtVerify(token, REFRESH_JWT_SECRET);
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
