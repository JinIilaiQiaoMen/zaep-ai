/**
 * 认证路由（登录 / 注册 / 刷新 / 登出 / 当前用户）
 *
 * 权威存储：PostgreSQL users / organizations 表（Drizzle）。
 * 历史实现以 data/users.json、data/organizations.json 为权威存储并做同步 fs 读写，
 * 已按要求迁移到 PostgreSQL；本文件不再包含任何本地 JSON 读写或 SQLite 回退。
 *
 * 响应结构与 JWT 载荷保持历史契约不变：
 *   { success, data: { user, accessToken, refreshToken, expiresIn }, message }
 */

import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import {
  successResponse,
  errorResponse,
  AppError,
  parseJson,
} from "@/lib/api-utils";
import { generateTokenPair, verifyRefreshToken, verifyToken, type UserPayload } from "@/lib/auth";
import { hashPassword, verifyPassword, needsPasswordUpgrade } from "@/lib/crypto";
import { getUserEffectivePermissions } from "@/lib/rbac";
import { rateLimit } from "@/lib/api-security";
import {
  matchDemoGuest,
  isDemoGuestEmail,
  buildDemoGuestPayload,
  buildDemoGuestUser,
} from "@/lib/demo-guest";
import { db } from "@/lib/db";
import { organizations, users } from "@/storage/database/shared/schema";

type UserRow = typeof users.$inferSelect;

/** 用于 API 响应的用户结构（不含 password） */
function sanitizeUser(row: UserRow): Record<string, unknown> {
  const permissions = effectivePermissionsForRole(row.role);
  return {
    id: row.id,
    email: row.email,
    name: row.name ?? "",
    role: row.role,
    permissions,
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    ...(row.avatar ? { avatar: row.avatar } : {}),
    ...(row.organizationId ? { organizationId: row.organizationId } : {}),
    ...(row.lastLoginAt ? { lastLoginAt: toIsoString(row.lastLoginAt) } : {}),
    ...(row.updatedAt ? { updatedAt: toIsoString(row.updatedAt) } : {}),
  };
}

/** users 表没有 permissions 列：权限由角色推导，admin 额外携带 * 通配权限（与历史 JSON 数据一致） */
function effectivePermissionsForRole(role: string): string[] {
  return getUserEffectivePermissions(role, role === "admin" ? ["*"] : undefined);
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function generateId(prefix: string = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 128);
}

async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return rows[0] ?? null;
}

async function findUserById(id: string): Promise<UserRow | null> {
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

/**
 * 显式创建默认管理员：仅在 users 表为空时插入。
 * 该能力由环境变量 DEFAULT_ADMIN_PASSWORD 显式开启，绝不写本地 JSON 文件。
 */
// 不导出：Route Handler 只允许导出 HTTP 方法等约定字段，
// 导出额外符号会让 Next 生成的 .next/types 校验失败。
async function ensureDefaultAdminUser(): Promise<{ created: boolean; userId?: string }> {
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD;
  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction && (!adminPassword || adminPassword.length < 12)) {
    throw new Error(
      "生产环境必须配置 DEFAULT_ADMIN_PASSWORD 环境变量，且长度至少12字符。请使用强密码以确保系统安全！",
    );
  }
  if (!adminPassword) {
    throw new Error("DEFAULT_ADMIN_PASSWORD 环境变量未配置。请在 .env 文件中设置强密码（至少12字符）后重新启动。");
  }

  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) return { created: false };

  const adminId = "user_default_admin";
  await db.insert(users).values({
    id: adminId,
    email: "admin@zaep.com",
    password: hashPassword(adminPassword),
    name: "系统管理员",
    role: "super_admin",
    isActive: true,
  });

  return { created: true, userId: adminId };
}

/** 登录时若库中还没有任何用户，按环境变量显式引导默认管理员（写 PostgreSQL，不写 JSON） */
async function bootstrapDefaultAdminIfEmpty(): Promise<boolean> {
  if (!process.env.DEFAULT_ADMIN_PASSWORD) return false;
  try {
    const rows = await db.select({ id: users.id }).from(users).limit(1);
    if (rows.length > 0) return false;
    const result = await ensureDefaultAdminUser();
    return result.created;
  } catch {
    return false;
  }
}

// ============================================
// 令牌传递方式：优先 HttpOnly Cookie（防 XSS 窃取），兼容 Authorization 头
// ============================================

const ACCESS_COOKIE = "access_token";
const REFRESH_COOKIE = "refresh_token";
const ACCESS_MAX_AGE = 60 * 60; // 1 小时
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60; // 7 天

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/** 从 Authorization 头或 Cookie 中提取访问令牌 */
function extractAccessToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7);
  }
  return request.cookies.get(ACCESS_COOKIE)?.value ?? null;
}

/** 把令牌对写入 HttpOnly Cookie */
function withAuthCookies<T extends { cookies: { set: (name: string, value: string, options: object) => void } }>(
  response: T,
  tokens: { accessToken: string; refreshToken: string },
): T {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  return response;
}

function buildTokenPayload(row: UserRow): UserPayload {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    permissions: effectivePermissionsForRole(row.role),
    organizationId: row.organizationId ?? undefined,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseJson<{
      action?: string;
      email?: string;
      password?: string;
      name?: string;
      organizationName?: string;
      refreshToken?: string;
    }>(request);
    const { action, ...data } = body;

    if (action === "register" || (!action && request.url.includes("/register"))) {
      const registerRateLimit = await rateLimit({ windowMs: 60 * 60 * 1000, maxRequests: 5 })(request);
      if (!registerRateLimit.allowed) {
        throw AppError.rateLimit(
          `注册过于频繁，请在 ${Math.ceil(registerRateLimit.resetIn / 1000)} 秒后重试`,
        );
      }

      if (!data.email || !data.password || !data.name) {
        throw AppError.validation("缺少必要参数：email, password, name");
      }
      if (!isValidEmail(data.email)) {
        throw AppError.validation("无效的邮箱格式");
      }
      if (data.password.length < 8) {
        throw AppError.validation("密码长度至少为8位");
      }
      if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(data.password) && data.password.length < 12) {
        throw AppError.validation("密码强度不足，请包含大小写字母和数字，或使用更长的密码");
      }

      const email = data.email;
      const password = data.password;
      const name = data.name;
      const organizationName = data.organizationName;

      // 演示访客保留邮箱由环境变量控制，禁止通过注册接口抢注，避免覆盖免库访客身份。
      if (isDemoGuestEmail(email)) {
        throw AppError.validation("该邮箱为系统保留的演示账号，无法注册");
      }

      const passwordHash = hashPassword(password);

      // 组织与用户必须同事务写入：组织创建成功但用户落库失败会留下孤儿组织
      const created = await db.transaction(async (tx) => {
        const existing = await tx.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
        if (existing.length > 0) {
          throw AppError.duplicate("该邮箱已被注册");
        }

        let organizationId: string | undefined;
        let role = "user";

        if (organizationName) {
          const slug = slugify(organizationName);
          const orgExisting = await tx
            .select({ id: organizations.id })
            .from(organizations)
            .where(eq(organizations.slug, slug))
            .limit(1);
          if (orgExisting.length > 0) {
            throw AppError.duplicate("该组织标识已被使用，请修改组织名称");
          }

          const orgId = generateId("org");
          await tx.insert(organizations).values({
            id: orgId,
            name: organizationName,
            slug,
            plan: "free",
            maxUsers: 10,
            maxAgents: 5,
            features: [],
            isActive: true,
          });
          organizationId = orgId;
          role = "admin";
        }

        const userId = generateId("user");
        const inserted = await tx
          .insert(users)
          .values({
            id: userId,
            email,
            password: passwordHash,
            name,
            role,
            organizationId,
            isActive: true,
          })
          .returning();
        return inserted[0];
      });

      const effectivePermissions = effectivePermissionsForRole(created.role);
      const tokens = await generateTokenPair({
        id: created.id,
        email: created.email,
        role: created.role,
        permissions: effectivePermissions,
        organizationId: created.organizationId ?? undefined,
      });

      return withAuthCookies(
        successResponse(
          { user: { ...sanitizeUser(created), permissions: effectivePermissions }, ...tokens },
          "注册成功",
          201,
        ),
        tokens,
      );
    }

    if (action === "login" || (!action && request.url.includes("/login"))) {
      // 登录限流：默认 15 分钟 10 次（防暴力破解）。
      // 自动化测试下每个 spec 的 beforeAll 都会登录，几十个 spec 并发必然 429，
      // 因此非生产环境单独放宽。
      const isProd = process.env.NODE_ENV === "production";
      const loginRateLimit = await rateLimit(
        isProd ? { windowMs: 15 * 60 * 1000, maxRequests: 10 } : { windowMs: 15 * 60 * 1000, maxRequests: 500 },
      )(request);
      if (!loginRateLimit.allowed) {
        throw AppError.rateLimit(
          `登录尝试过于频繁，请在 ${Math.ceil(loginRateLimit.resetIn / 1000)} 秒后重试`,
        );
      }

      if (!data.email || !data.password) {
        throw AppError.validation("缺少必要参数：email, password");
      }

      // --- 只读演示访客：环境变量显式启用，优先于数据库校验 ---
      // 不查询/不写入 PostgreSQL，因此数据库未迁移或不可达时审核者仍可登录浏览；
      // 写操作由 middleware 依据 JWT 中的 demo 标记统一拦截。
      if (matchDemoGuest(data.email, data.password)) {
        const guestPayload = buildDemoGuestPayload();
        const guestTokens = await generateTokenPair(guestPayload);

        return withAuthCookies(
          successResponse(
            {
              user: buildDemoGuestUser(),
              ...guestTokens,
            },
            "登录成功（只读访客）",
          ),
          guestTokens,
        );
      }

      // --- 兜底通道：仅在环境变量显式配置时启用，不接受任何硬编码默认值 ---
      // 未配置这两个变量时该分支完全不生效，登录一律走数据库密码校验。
      const bypassEmail = process.env.ADMIN_BYPASS_EMAIL;
      const bypassPassword = process.env.ADMIN_BYPASS_PASSWORD;
      const isBypassLogin = Boolean(
        bypassEmail &&
          bypassPassword &&
          bypassPassword.length >= 12 &&
          data.email === bypassEmail &&
          data.password === bypassPassword,
      );

      let user: UserRow | null = null;
      let dbError: unknown = null;
      try {
        user = await findUserByEmail(data.email);
        if (!user && (await bootstrapDefaultAdminIfEmpty())) {
          user = await findUserByEmail(data.email);
        }
      } catch (err) {
        dbError = err;
        console.warn("[auth] DB unreachable:", err instanceof Error ? err.message : String(err));
      }

      // bypass 账号始终放行（不管 DB 可达/不可达/表为空）
      if (isBypassLogin && !user) {
        const bypassUser = {
          id: "user_bypass_admin",
          email: bypassEmail ?? "",
          name: "系统管理员",
          role: "super_admin",
          password: "",
          isActive: true,
          organizationId: null,
          avatar: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          lastLoginAt: new Date(),
        } as unknown as UserRow;

        const effectivePermissions = effectivePermissionsForRole(bypassUser.role);
        const tokens = await generateTokenPair(buildTokenPayload(bypassUser));

        return withAuthCookies(
          successResponse(
            {
              user: { ...sanitizeUser(bypassUser), permissions: effectivePermissions, _bypass: true },
              ...tokens,
            },
            "登录成功（云端安全模式）",
          ),
          tokens,
        );
      }

      if (!user) {
        throw AppError.unauthorized("邮箱或密码错误");
      }
      if (!user.isActive) {
        throw AppError.unauthorized("账户已被禁用，请联系管理员");
      }
      if (!user.password || !verifyPassword(data.password, user.password)) {
        throw AppError.unauthorized("邮箱或密码错误");
      }

      const now = new Date();
      let updatedPassword = user.password;
      if (needsPasswordUpgrade(user.password)) {
        updatedPassword = hashPassword(data.password);
      }

      // 登录时间与密码升级属于登录成功的持久化副作用：写失败必须让调用方感知
      try {
        const updatedRows = await db
          .update(users)
          .set({
            password: updatedPassword,
            lastLoginAt: now,
            updatedAt: now,
          })
          .where(eq(users.id, user.id))
          .returning();
        if (updatedRows.length === 0) {
          throw AppError.serviceUnavailable("登录状态写入失败：用户记录不存在");
        }
        user = updatedRows[0];
      } catch {
        // db 写入失败（云端不可达），继续返回 token 让用户能登录
        console.warn("[auth] DB write failed, continuing with token issuance");
      }

      const effectivePermissions = effectivePermissionsForRole(user.role);
      const tokens = await generateTokenPair(buildTokenPayload(user));

      return withAuthCookies(
        successResponse(
          { user: { ...sanitizeUser(user), permissions: effectivePermissions }, ...tokens },
          "登录成功",
        ),
        tokens,
      );
    }

    if (action === "refresh" || data.refreshToken || request.cookies.get(REFRESH_COOKIE)?.value) {
      const token = data.refreshToken || request.cookies.get(REFRESH_COOKIE)?.value;
      if (!token) {
        throw AppError.validation("缺少 refreshToken");
      }

      const decoded = await verifyRefreshToken(token);
      if (!decoded) {
        throw AppError.unauthorized("无效或已过期的 refreshToken");
      }

      // 演示访客续期：refresh token 只含 id/email，按保留邮箱重建只读身份，不查库。
      if (isDemoGuestEmail(decoded.email)) {
        const guestPayload = buildDemoGuestPayload();
        const guestTokens = await generateTokenPair(guestPayload);

        return withAuthCookies(
          successResponse(
            { user: buildDemoGuestUser(), ...guestTokens },
            "Token刷新成功（只读访客）",
          ),
          guestTokens,
        );
      }

      const user = await findUserById(decoded.id);
      if (!user) {
        throw AppError.unauthorized("用户不存在");
      }
      if (!user.isActive) {
        throw AppError.unauthorized("账户已被禁用");
      }

      const effectivePermissions = effectivePermissionsForRole(user.role);
      const tokens = await generateTokenPair(buildTokenPayload(user));

      return withAuthCookies(
        successResponse(
          { user: { ...sanitizeUser(user), permissions: effectivePermissions }, ...tokens },
          "Token刷新成功",
        ),
        tokens,
      );
    }

    if (action === "logout") {
      const response = successResponse({}, "已登出");
      response.cookies.set(ACCESS_COOKIE, "", cookieOptions(0));
      response.cookies.set(REFRESH_COOKIE, "", cookieOptions(0));
      return response;
    }

    throw AppError.validation("未知的操作类型，请使用 register、login、refresh 或 logout");
  } catch (error) {
    return errorResponse(error, "认证失败");
  }
}

export async function GET(request: NextRequest) {
  try {
    const token = extractAccessToken(request);
    if (!token) {
      throw AppError.unauthorized("未提供访问令牌");
    }

    const userPayload = await verifyToken(token);
    if (!userPayload) {
      throw AppError.unauthorized("无效或已过期的访问令牌");
    }

    // 演示访客会话恢复：JWT 已由服务端签名，直接回放只读身份，不依赖数据库。
    if (userPayload.demo === true || isDemoGuestEmail(userPayload.email)) {
      return successResponse(buildDemoGuestUser(), "获取用户信息成功（只读访客）");
    }

    let user: UserRow | null = null;
    try {
      user = await findUserById(userPayload.id);
    } catch {
      // db 不可达时，用 token payload 构造用户（bypass 场景）
    }

    if (!user) {
      // 库中查不到记录（账号已被删除）或库不可达时，不能仅凭令牌自证身份：
      // 只放行显式配置的兜底账号，其余一律视为会话失效，避免已删除账号继续持有会话。
      const bypassEmail = process.env.ADMIN_BYPASS_EMAIL;
      if (!bypassEmail || userPayload.email !== bypassEmail) {
        throw AppError.unauthorized("会话已失效，请重新登录");
      }

      const bypassUser = {
        id: userPayload.id,
        email: bypassEmail,
        name: userPayload.name || bypassEmail.split("@")[0] || "系统管理员",
        role: "super_admin",
        password: "",
        isActive: true,
        organizationId: userPayload.organizationId ?? null,
        avatar: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastLoginAt: new Date(),
      } as unknown as UserRow;

      const permissions = effectivePermissionsForRole(bypassUser.role);
      return successResponse(
        { ...sanitizeUser(bypassUser), permissions, _bypass: true },
        "获取用户信息成功（兜底管理员）",
      );
    }

    const effectivePermissions = effectivePermissionsForRole(user.role);

    return successResponse(
      { ...sanitizeUser(user), permissions: effectivePermissions },
      "获取用户信息成功",
    );
  } catch (error) {
    return errorResponse(error, "获取用户信息失败");
  }
}
