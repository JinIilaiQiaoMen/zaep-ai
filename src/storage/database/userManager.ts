/**
 * 用户管理器
 * 负责用户的 CRUD 操作，直接使用 SQLite 数据库
 */

import { getDbInstance } from "./index";
import { createLogger } from "@/lib/logger";

const logger = createLogger("UserManager");

/** 数据库原始行格式（snake_case 列名） */
interface UserRow {
  id: string;
  email: string;
  password: string;
  name: string;
  role: string;
  permissions: string; // JSON 数组字符串
  avatar: string | null;
  organization_id: string | null;
  is_active: number; // SQLite INTEGER (0/1)
  last_login_at: string | null;
  created_at: string;
  updated_at: string | null;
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

/**
 * 将 DB 行转换为 API 安全响应（移除 password，转换类型）
 */
export function userToResponse(row: UserRow): UserResponse {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    permissions: safeJsonParse(row.permissions, []),
    avatar: row.avatar ?? null,
    organizationId: row.organization_id ?? null,
    isActive: row.is_active === 1,
    lastLoginAt: row.last_login_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

/** 安全解析 JSON 字符串 */
function safeJsonParse<T>(str: string | null | undefined, fallback: T): T {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export class UserManager {
  /**
   * 根据邮箱查找用户（返回含 password 的原始行）
   */
  async getUserByEmail(email: string): Promise<UserRow | null> {
    try {
      const db = await getDbInstance();
      const result = await db.execute(
        "SELECT * FROM users WHERE email = ?",
        [email]
      );
      return result[0] || null;
    } catch (error) {
      logger.error("getUserByEmail failed:", error);
      return null;
    }
  }

  /**
   * 根据 ID 查找用户（返回不含 password 的响应）
   */
  async getUserById(id: string): Promise<UserResponse | null> {
    try {
      const db = await getDbInstance();
      const result = await db.execute(
        "SELECT * FROM users WHERE id = ?",
        [id]
      );
      if (!result[0]) return null;
      return userToResponse(result[0]);
    } catch (error) {
      logger.error("getUserById failed:", error);
      return null;
    }
  }

  /**
   * 根据 ID 查找用户（返回含 password 的原始行，内部使用）
   */
  async getUserByIdRaw(id: string): Promise<UserRow | null> {
    try {
      const db = await getDbInstance();
      const result = await db.execute(
        "SELECT * FROM users WHERE id = ?",
        [id]
      );
      return result[0] || null;
    } catch (error) {
      logger.error("getUserByIdRaw failed:", error);
      return null;
    }
  }

  /**
   * 创建用户，返回不含 password 的响应
   */
  async createUser(data: CreateUserInput): Promise<UserResponse> {
    const db = await getDbInstance();
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO users (id, email, password, name, role, permissions, avatar, organization_id, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.id,
        data.email,
        data.password,
        data.name,
        data.role || "user",
        JSON.stringify(data.permissions || []),
        data.avatar || null,
        data.organizationId || null,
        data.isActive !== false ? 1 : 0,
        now,
      ]
    );

    // 新插入的用户，返回不含 password 的响应
    return {
      id: data.id,
      email: data.email,
      name: data.name,
      role: data.role || "user",
      permissions: data.permissions || [],
      avatar: data.avatar || null,
      organizationId: data.organizationId || null,
      isActive: data.isActive !== false,
      createdAt: now,
      updatedAt: null,
    };
  }

  /**
   * 更新用户
   */
  async updateUser(id: string, data: UpdateUserInput): Promise<boolean> {
    try {
      const db = await getDbInstance();
      const now = new Date().toISOString();

      const setClauses: string[] = [];
      const params: any[] = [];

      if (data.email !== undefined) {
        setClauses.push("email = ?");
        params.push(data.email);
      }
      if (data.name !== undefined) {
        setClauses.push("name = ?");
        params.push(data.name);
      }
      if (data.password !== undefined) {
        setClauses.push("password = ?");
        params.push(data.password);
      }
      if (data.role !== undefined) {
        setClauses.push("role = ?");
        params.push(data.role);
      }
      if (data.permissions !== undefined) {
        setClauses.push("permissions = ?");
        params.push(JSON.stringify(data.permissions));
      }
      if (data.avatar !== undefined) {
        setClauses.push("avatar = ?");
        params.push(data.avatar);
      }
      if (data.organizationId !== undefined) {
        setClauses.push("organization_id = ?");
        params.push(data.organizationId);
      }
      if (data.isActive !== undefined) {
        setClauses.push("is_active = ?");
        params.push(data.isActive ? 1 : 0);
      }
      if (data.lastLoginAt !== undefined) {
        setClauses.push("last_login_at = ?");
        params.push(data.lastLoginAt);
      }

      setClauses.push("updated_at = ?");
      params.push(now);
      params.push(id);

      const result = await db.execute(
        `UPDATE users SET ${setClauses.join(", ")} WHERE id = ?`,
        params
      );

      return result.changes > 0;
    } catch (error) {
      logger.error("updateUser failed:", error);
      return false;
    }
  }

  /**
   * 更新用户最后登录时间
   */
  async updateLastLogin(id: string): Promise<void> {
    try {
      const db = await getDbInstance();
      const now = new Date().toISOString();
      await db.execute(
        "UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?",
        [now, now, id]
      );
    } catch (error) {
      logger.error("updateLastLogin failed:", error);
    }
  }

  /**
   * 确保默认管理员账号存在（仅在 users 表为空时插入）
   * @param hashPassword 密码哈希函数（必须由调用方提供）
   */
  async ensureDefaultAdmin(hashPassword: (password: string) => string): Promise<void> {
    try {
      const db = await getDbInstance();
      const existing = await db.execute("SELECT COUNT(*) as cnt FROM users");
      
      if (existing[0]?.cnt > 0) {
        logger.info("users 表已有数据，跳过默认管理员插入");
        return;
      }

      const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD;
      const isProduction = process.env.NODE_ENV === "production";

      if (isProduction && (!adminPassword || adminPassword.length < 12)) {
        logger.error(
          "生产环境必须配置 DEFAULT_ADMIN_PASSWORD 环境变量，且长度至少12字符。" +
          "请使用强密码以确保系统安全！"
        );
        throw new Error("生产环境必须配置强默认管理员密码");
      }

      if (!adminPassword) {
        throw new Error(
          "DEFAULT_ADMIN_PASSWORD 环境变量未配置。" +
          "请在 .env 文件中设置强密码（至少12字符）后重新启动。"
        );
      }

      const password = adminPassword;
      const hashedPwd = hashPassword(password);
      const now = new Date().toISOString();

      await db.execute(
        `INSERT INTO users (id, email, password, name, role, permissions, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          "user_default_admin",
          "admin@zaep.com",
          hashedPwd,
          "系统管理员",
          "super_admin",
          '["*"]',
          1,
          now,
        ]
      );

      logger.info(
        `默认管理员账号 admin@zaep.com 已创建${
          !adminPassword ? "（使用默认弱密码，仅限开发环境）" : ""
        }`
      );
    } catch (error) {
      logger.error("ensureDefaultAdmin failed:", error);
    }
  }
}

export const userManager = new UserManager();
