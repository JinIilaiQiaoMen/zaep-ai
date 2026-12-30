/**
 * 只读演示访客（Demo Guest）
 *
 * 设计目标：
 * - 作品集 / 对外 Demo 需要一个可直接登录的访客账号，但云端 PostgreSQL 可能尚未就绪，
 *   因此该身份由环境变量显式启用，登录与会话恢复均不依赖数据库。
 * - 角色固定为 viewer，并在 JWT 中写入 demo=true；middleware 对 demo 会话独立执行
 *   “写方法硬拦截”，不依赖各业务路由是否正确实现了 RBAC。
 * - 不内置任何默认密码：未配置 DEMO_GUEST_EMAIL / DEMO_GUEST_PASSWORD 时整个能力关闭。
 *
 * 安全边界说明：
 * - 这是“防误操作 + 提高公开 Demo 门槛”的应用层只读模式，适合无真实数据的演示库/空库。
 *   它不是强隔离的数据库只读账号；若连接真实业务库并要求防刻意写入，应额外使用
 *   只读数据库角色 + 脱敏种子数据（见部署文档）。
 */

import type { UserPayload } from "./auth";

export const DEMO_GUEST_ID = "user_demo_guest";
export const DEMO_GUEST_ROLE = "viewer";

export interface DemoGuestConfig {
  email: string;
  password: string;
  name: string;
}

/** 读取并校验演示访客配置；密码短于 8 位视为未启用，避免误配弱口令。 */
export function getDemoGuestConfig(): DemoGuestConfig | null {
  const email = process.env.DEMO_GUEST_EMAIL?.trim().toLowerCase();
  const password = process.env.DEMO_GUEST_PASSWORD;
  if (!email || !password) return null;
  if (password.length < 8) return null;
  const name = process.env.DEMO_GUEST_NAME?.trim() || "只读访客";
  return { email, password, name };
}

export function isDemoGuestEnabled(): boolean {
  return getDemoGuestConfig() !== null;
}

/** 登录时校验账号密码（仅登录动作能拿到明文密码）。 */
export function matchDemoGuest(email: unknown, password: unknown): boolean {
  const cfg = getDemoGuestConfig();
  if (!cfg || typeof email !== "string" || typeof password !== "string") return false;
  return email.trim().toLowerCase() === cfg.email && password === cfg.password;
}

/** 仅按邮箱判断是否为保留访客（会话恢复 / token 刷新时没有密码）。 */
export function isDemoGuestEmail(email: unknown): boolean {
  const cfg = getDemoGuestConfig();
  if (!cfg || typeof email !== "string") return false;
  return email.trim().toLowerCase() === cfg.email;
}

/**
 * 构造访客令牌载荷。
 *
 * permissions 下发 "*" 仅用于让各页面的“读视图 / 菜单可见性”正常渲染；
 * 所有新增、修改、删除、执行类请求都会在 middleware 被 demo 只读闸门拦截，
 * 因此这里的 "*" 不代表可写。真正的写保护不依赖该权限集合。
 */
export function buildDemoGuestPayload(): UserPayload {
  const cfg = getDemoGuestConfig();
  if (!cfg) {
    throw new Error("Demo guest is not configured");
  }
  return {
    id: DEMO_GUEST_ID,
    email: cfg.email,
    name: cfg.name,
    role: DEMO_GUEST_ROLE,
    permissions: ["*"],
    organizationId: undefined,
    demo: true,
  };
}

/** 构造返回给前端的用户对象，字段与 /api/auth 的 sanitizeUser 结构对齐。 */
export function buildDemoGuestUser(): Record<string, unknown> {
  const payload = buildDemoGuestPayload();
  return {
    id: payload.id,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    permissions: payload.permissions,
    isActive: true,
    demo: true,
    createdAt: null,
  };
}
