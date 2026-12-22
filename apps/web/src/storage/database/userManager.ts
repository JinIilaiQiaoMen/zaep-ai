/**
 * 用户管理器
 * 负责用户的 CRUD 操作，直接使用 PostgreSQL users 表（Drizzle）。
 *
 * 说明：users 表没有 permissions 列，权限统一由 role 推导（与 auth 路由一致），
 * 因此 create/update 不再持久化 permissions 字段，读取时返回角色推导后的有效权限。
 */

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/storage/database/shared/schema";
import { getUserEffectivePermissions } from "@/lib/rbac";
import { createLogger } from "@/lib/logger";
import { AppError } from "@/lib/api-utils";

const logger = createLogger("UserManager");

type RawUserRow = typeof users.$inferSelect;

/** 用户行（含密码，内部使用）。permissions 为按角色推导出的有效权限。 */
export interface UserRow {
  id: string;
  email: string;
  password: string | null;
  name: string | null;
  role: string;
  permissions: string[];
  avatar: string | null;
  organizationId: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

/** camelCase 用户对象，不含密码 */
export interface UserResponse {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  avatar?: string | null;
  organizationId?: string | null;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

/** 创建用户的输入数据 */
export interface CreateUserInput {
  id: string;
  email: string;
  password: string;
  name: string;
  role?: string;
  permissions?: string[];
  organizationId?: string;
  avatar?: string;
  isActive?: boolean;
}

/** 更新用户的输入数据 */
export interface UpdateUserInput {
  email?: string;
  name?: string;
  password?: string;
  role?: string;
  permissions?: string[];
  organizationId?: string | null;
  avatar?: string | null;
  isActive?: boolean;
  lastLoginAt?: string;
}

function effectivePermissionsForRole(role: string): string[] {
  return getUserEffectivePermissions(role, role === "admin" ? ["*"] : undefined);
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toUserRow(row: RawUserRow): UserRow {
  return {
    id: row.id,
    email: row.email,
    password: row.password ?? null,
    name: row.name ?? null,
    role: row.role,
    permissions: effectivePermissionsForRole(row.role),
    avatar: row.avatar ?? null,
    organizationId: row.organizationId ?? null,
    isActive: row.isActive,
    lastLoginAt: toIsoString(row.lastLoginAt),
    createdAt: toIsoString(row.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(row.updatedAt),
  };
}

/**
 * 将用户行转换为 API 安全响应（移除 password，转换类型）
 */
export function userToResponse(row: UserRow): UserResponse {
  return {
    id: row.id,
    email: row.email,
    name: row.name ?? "",
    role: row.role,
    permissions: row.permissions,
    avatar: row.avatar,
    organizationId: row.organizationId,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class UserManager {
  /**
   * 根据邮箱查找用户（返回含 password 的原始行）
   */
  async getUserByEmail(email: string): Promise<UserRow | null> {
    try {
      const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      return rows[0] ? toUserRow(rows[0]) : null;
    } catch (error) {
      logger.error("getUserByEmail failed:", error);
      throw AppError.serviceUnavailable("用户查询失败：数据库不可用");
    }
  }

  /**
   * 根据 ID 查找用户（返回不含 password 的响应）
   */
  async getUserById(id: string): Promise<UserResponse | null> {
    try {
      const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
      return rows[0] ? userToResponse(toUserRow(rows[0])) : null;
    } catch (error) {
      logger.error("getUserById failed:", error);
      throw AppError.serviceUnavailable("用户查询失败：数据库不可用");
    }
  }

  /**
   * 根据 ID 查找用户（返回含 password 的原始行，内部使用）
   */
  async getUserByIdRaw(id: string): Promise<UserRow | null> {
    try {
      const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
      return rows[0] ? toUserRow(rows[0]) : null;
    } catch (error) {
      logger.error("getUserByIdRaw failed:", error);
      throw AppError.serviceUnavailable("用户查询失败：数据库不可用");
    }
  }

  /**
   * 创建用户，返回不含 password 的响应
   */
  async createUser(data: CreateUserInput): Promise<UserResponse> {
    try {
      const role = data.role || "user";
      const inserted = await db
        .insert(users)
        .values({
          id: data.id,
          email: data.email,
          password: data.password,
          name: data.name,
          role,
          avatar: data.avatar ?? null,
          organizationId: data.organizationId ?? null,
          isActive: data.isActive !== false,
        })
        .returning();
      return userToResponse(toUserRow(inserted[0]));
    } catch (error) {
      logger.error("createUser failed:", error);
      throw AppError.serviceUnavailable("用户创建失败：数据库不可用");
    }
  }

  /**
   * 更新用户
   */
  async updateUser(id: string, data: UpdateUserInput): Promise<boolean> {
    try {
      if (data.permissions !== undefined) {
        throw AppError.validation("users 表不支持单独更新 permissions，请通过角色权限配置管理");
      }

      const patch: Partial<typeof users.$inferInsert> = {};
      if (data.email !== undefined) patch.email = data.email;
      if (data.name !== undefined) patch.name = data.name;
      if (data.password !== undefined) patch.password = data.password;
      if (data.role !== undefined) patch.role = data.role;
      if (data.avatar !== undefined) patch.avatar = data.avatar;
      if (data.organizationId !== undefined) patch.organizationId = data.organizationId;
      if (data.isActive !== undefined) patch.isActive = data.isActive;
      if (data.lastLoginAt !== undefined) patch.lastLoginAt = new Date(data.lastLoginAt);
      patch.updatedAt = new Date();

      const updated = await db.update(users).set(patch).where(eq(users.id, id)).returning({ id: users.id });
      return updated.length > 0;
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error("updateUser failed:", error);
      // 写入失败必须让调用方感知：返回 false 会让 API 误报「更新成功但用户不存在」
      throw AppError.serviceUnavailable("用户更新失败：数据库不可用");
    }
  }

  /**
   * 更新用户最后登录时间
   */
  async updateLastLogin(id: string): Promise<void> {
    try {
      const now = new Date();
      await db.update(users).set({ lastLoginAt: now, updatedAt: now }).where(eq(users.id, id));
    } catch (error) {
      // 登录时间戳属于旁路数据：抛错会让「密码校验已通过」的登录整体失败，
      // 故仅记录错误日志。但日志必须可见，避免静默丢数据。
      logger.error("updateLastLogin failed（登录时间未持久化）:", error);
    }
  }

  /**
   * 删除用户（返回是否命中记录）
   */
  async deleteUser(id: string): Promise<boolean> {
    try {
      const deleted = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
      return deleted.length > 0;
    } catch (error) {
      logger.error("deleteUser failed:", error);
      throw AppError.serviceUnavailable("用户删除失败：数据库不可用");
    }
  }

  /**
   * 确保默认管理员账号存在（仅在 users 表为空时插入）
   * @param hashPassword 密码哈希函数（必须由调用方提供）
   */
  async ensureDefaultAdmin(hashPassword: (password: string) => string): Promise<void> {
    try {
      const existing = await db.select({ id: users.id }).from(users).limit(1);
      if (existing.length > 0) {
        logger.info("users 表已有数据，跳过默认管理员插入");
        return;
      }

      const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD;
      const isProduction = process.env.NODE_ENV === "production";

      if (isProduction && (!adminPassword || adminPassword.length < 12)) {
        logger.error("生产环境必须配置强默认管理员密码（至少12字符）");
        throw new Error("生产环境必须配置强默认管理员密码");
      }
      if (!adminPassword) {
        throw new Error("DEFAULT_ADMIN_PASSWORD 环境变量未配置。请在 .env 文件中设置强密码（至少12字符）后重新启动。");
      }

      await db.insert(users).values({
        id: "user_default_admin",
        email: "admin@zaep.com",
        password: hashPassword(adminPassword),
        name: "系统管理员",
        role: "super_admin",
        isActive: true,
      });

      logger.info("默认管理员账号 admin@zaep.com 已创建");
    } catch (error) {
      logger.error("ensureDefaultAdmin failed:", error);
      throw error;
    }
  }
}

export const userManager = new UserManager();
