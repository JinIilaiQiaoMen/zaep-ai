import { NextRequest } from "next/server";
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
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE_PATH = path.join(DATA_DIR, "users.json");
const ORGANIZATIONS_FILE_PATH = path.join(DATA_DIR, "organizations.json");

interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  role: string;
  permissions: string[];
  organizationId?: string;
  avatar?: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt?: string;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface UsersData {
  users: User[];
}

interface OrganizationsData {
  organizations: Organization[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE_PATH)) {
    const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD;
    const isProduction = process.env.NODE_ENV === "production";

    if (isProduction && (!adminPassword || adminPassword.length < 12)) {
      throw new Error(
        "生产环境必须配置 DEFAULT_ADMIN_PASSWORD 环境变量，且长度至少12字符。" +
        "请使用强密码以确保系统安全！"
      );
    }

    if (!adminPassword) {
      throw new Error(
        "DEFAULT_ADMIN_PASSWORD 环境变量未配置。" +
        "请在 .env 文件中设置强密码（至少12字符）后重新启动。"
      );
    }

    const password = adminPassword;
    const defaultAdmin: User = {
      id: "user_default_admin",
      email: "admin@zaep.com",
      password: hashPassword(password),
      name: "系统管理员",
      role: "super_admin",
      permissions: ["*"],
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    fs.writeFileSync(USERS_FILE_PATH, JSON.stringify({ users: [defaultAdmin] }, null, 2), "utf-8");
  }
  if (!fs.existsSync(ORGANIZATIONS_FILE_PATH)) {
    fs.writeFileSync(ORGANIZATIONS_FILE_PATH, JSON.stringify({ organizations: [] }, null, 2), "utf-8");
  }
}

function readUsers(): UsersData {
  ensureDataDir();
  try {
    const data = fs.readFileSync(USERS_FILE_PATH, "utf-8");
    return JSON.parse(data);
  } catch {
    return { users: [] };
  }
}

function writeUsers(data: UsersData): void {
  ensureDataDir();
  fs.writeFileSync(USERS_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function readOrganizations(): OrganizationsData {
  ensureDataDir();
  try {
    const data = fs.readFileSync(ORGANIZATIONS_FILE_PATH, "utf-8");
    return JSON.parse(data);
  } catch {
    return { organizations: [] };
  }
}

function writeOrganizations(data: OrganizationsData): void {
  ensureDataDir();
  fs.writeFileSync(ORGANIZATIONS_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function generateId(prefix: string = "id"): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function sanitizeUser(user: User): Omit<User, "password"> {
  const { password, ...sanitized } = user;
  return sanitized;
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
          `注册过于频繁，请在 ${Math.ceil(registerRateLimit.resetIn / 1000)} 秒后重试`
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

      const usersData = readUsers();

      if (usersData.users.find(u => u.email === data.email)) {
        throw AppError.duplicate("该邮箱已被注册");
      }

      let organizationId: string | undefined;
      let userRole = "user";
      let userPermissions: string[] = ["agents:read", "agents:execute", "tasks:read", "knowledge:read", "conversations:create", "conversations:read"];

      if (data.organizationName) {
        const orgsData = readOrganizations();
        const slug = slugify(data.organizationName);

        if (orgsData.organizations.find(o => o.slug === slug)) {
          throw AppError.duplicate("该组织标识已被使用，请修改组织名称");
        }

        const newOrg: Organization = {
          id: generateId("org"),
          name: data.organizationName,
          slug,
          plan: "free",
          maxUsers: 10,
          maxAgents: 5,
          features: [],
          isActive: true,
          createdAt: new Date().toISOString(),
        };

        orgsData.organizations.push(newOrg);
        writeOrganizations(orgsData);

        organizationId = newOrg.id;
        userRole = "admin";
        userPermissions = ["*"];
      }

      const newUser: User = {
        id: generateId("user"),
        email: data.email,
        password: hashPassword(data.password),
        name: data.name,
        role: userRole,
        permissions: userPermissions,
        organizationId,
        isActive: true,
        createdAt: new Date().toISOString(),
      };

      usersData.users.push(newUser);
      writeUsers(usersData);

      const effectivePermissions = getUserEffectivePermissions(newUser.role, newUser.permissions);

      const tokens = await generateTokenPair({
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        permissions: effectivePermissions,
      });

      return successResponse({
        user: { ...sanitizeUser(newUser), permissions: effectivePermissions },
        ...tokens,
      }, "注册成功", 201);
    }

    if (action === "login" || (!action && request.url.includes("/login"))) {
      const loginRateLimit = await rateLimit({ windowMs: 15 * 60 * 1000, maxRequests: 10 })(request);
      if (!loginRateLimit.allowed) {
        throw AppError.rateLimit(
          `登录尝试过于频繁，请在 ${Math.ceil(loginRateLimit.resetIn / 1000)} 秒后重试`
        );
      }

      if (!data.email || !data.password) {
        throw AppError.validation("缺少必要参数：email, password");
      }

      const usersData = readUsers();
      const user = usersData.users.find(u => u.email === data.email);

      if (!user) {
        throw AppError.unauthorized("邮箱或密码错误");
      }

      if (!user.isActive) {
        throw AppError.unauthorized("账户已被禁用，请联系管理员");
      }

      if (!verifyPassword(data.password, user.password)) {
        throw AppError.unauthorized("邮箱或密码错误");
      }

      if (needsPasswordUpgrade(user.password)) {
        user.password = hashPassword(data.password);
        writeUsers(usersData);
      }

      const effectivePermissions = getUserEffectivePermissions(user.role, user.permissions);

      const tokens = await generateTokenPair({
        id: user.id,
        email: user.email,
        role: user.role,
        permissions: effectivePermissions,
      });

      user.lastLoginAt = new Date().toISOString();
      user.updatedAt = new Date().toISOString();
      writeUsers(usersData);

      return successResponse({
        user: { ...sanitizeUser(user), permissions: effectivePermissions },
        ...tokens,
      }, "登录成功");
    }

    if (action === "refresh" || data.refreshToken) {
      const token = data.refreshToken || body.refreshToken;
      if (!token) {
        throw AppError.validation("缺少 refreshToken");
      }

      const decoded = await verifyRefreshToken(token);
      if (!decoded) {
        throw AppError.unauthorized("无效或已过期的 refreshToken");
      }

      const usersData = readUsers();
      const user = usersData.users.find(u => u.id === decoded.id);

      if (!user) {
        throw AppError.unauthorized("用户不存在");
      }

      if (!user.isActive) {
        throw AppError.unauthorized("账户已被禁用");
      }

      const effectivePermissions = getUserEffectivePermissions(user.role, user.permissions);

      const tokens = await generateTokenPair({
        id: user.id,
        email: user.email,
        role: user.role,
        permissions: effectivePermissions,
      });

      return successResponse({
        user: { ...sanitizeUser(user), permissions: effectivePermissions },
        ...tokens,
      }, "Token刷新成功");
    }

    throw AppError.validation("未知的操作类型，请使用 register、login 或 refresh");
  } catch (error) {
    return errorResponse(error, "认证失败");
  }
}

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw AppError.unauthorized("未提供访问令牌");
    }

    const token = authHeader.slice(7);
    const userPayload = await verifyToken(token);

    if (!userPayload) {
      throw AppError.unauthorized("无效或已过期的访问令牌");
    }

    const usersData = readUsers();
    const user = usersData.users.find(u => u.id === userPayload.id);

    if (!user) {
      throw AppError.notFound("用户不存在");
    }

    const effectivePermissions = getUserEffectivePermissions(user.role, user.permissions);

    return successResponse({
      ...sanitizeUser(user),
      permissions: effectivePermissions,
    }, "获取用户信息成功");
  } catch (error) {
    return errorResponse(error, "获取用户信息失败");
  }
}
