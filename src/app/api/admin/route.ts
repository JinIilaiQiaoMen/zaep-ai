import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { createLogger } from "@/lib/logger";
import fs from "fs";
import path from "path";

const logger = createLogger("admin-api");

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const ORGS_FILE = path.join(DATA_DIR, "organizations.json");

function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return { users: [] };
    return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
  } catch {
    return { users: [] };
  }
}

function writeUsers(data: any) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function readOrgs() {
  try {
    if (!fs.existsSync(ORGS_FILE)) return { organizations: [] };
    return JSON.parse(fs.readFileSync(ORGS_FILE, "utf-8"));
  } catch {
    return { organizations: [] };
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "users") {
      const usersData = readUsers();
      const page = parseInt(searchParams.get("page") || "1");
      const limit = parseInt(searchParams.get("limit") || "20");
      const search = searchParams.get("search") || "";
      const role = searchParams.get("role") || "";
      const status = searchParams.get("status") || "";

      let users = usersData.users || [];

      if (search) {
        const s = search.toLowerCase();
        users = users.filter((u: any) =>
          u.email?.toLowerCase().includes(s) ||
          u.name?.toLowerCase().includes(s) ||
          u.id?.toLowerCase().includes(s)
        );
      }
      if (role) users = users.filter((u: any) => u.role === role);
      if (status) users = users.filter((u: any) => u.status === status);

      const total = users.length;
      const offset = (page - 1) * limit;
      const paginated = users.slice(offset, offset + limit).map((u: any) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        organizationId: u.organizationId,
        status: u.status || "active",
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      }));

      return successResponse({ users: paginated, total, page, limit }, "获取用户列表成功");
    }

    if (action === "stats") {
      const usersData = readUsers();
      const orgsData = readOrgs();
      const users = usersData.users || [];
      const orgs = orgsData.organizations || [];

      const stats = {
        totalUsers: users.length,
        activeUsers: users.filter((u: any) => u.status !== "disabled").length,
        disabledUsers: users.filter((u: any) => u.status === "disabled").length,
        totalOrganizations: orgs.length,
        usersByRole: {} as Record<string, number>,
        recentRegistrations: users
          .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 10)
          .map((u: any) => ({
            id: u.id,
            email: u.email,
            name: u.name,
            createdAt: u.createdAt,
          })),
      };

      for (const user of users) {
        const role = user.role || "user";
        stats.usersByRole[role] = (stats.usersByRole[role] || 0) + 1;
      }

      return successResponse(stats, "获取管理统计成功");
    }

    if (action === "organizations") {
      const orgsData = readOrgs();
      return successResponse(orgsData, "获取组织列表成功");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "管理操作失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === "update-user") {
      const { userId, updates } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const data = readUsers();
      const index = data.users.findIndex((u: any) => u.id === userId);
      if (index === -1) throw AppError.notFound("用户不存在");

      const allowedFields = ["role", "status", "name"];
      for (const field of allowedFields) {
        if (updates[field] !== undefined) {
          data.users[index][field] = updates[field];
        }
      }
      data.users[index].updatedAt = new Date().toISOString();
      writeUsers(data);

      logger.info("用户信息已更新", { userId, updates });

      return successResponse(data.users[index], "用户信息更新成功");
    }

    if (action === "delete-user") {
      const { userId } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const data = readUsers();
      const index = data.users.findIndex((u: any) => u.id === userId);
      if (index === -1) throw AppError.notFound("用户不存在");

      // 真删除：从数组中移除，并清除关联数据
      const deletedUser = data.users.splice(index, 1)[0];
      writeUsers(data);

      // 清理用户关联数据（对话记录等）
      try {
        const convFile = path.join(DATA_DIR, "conversations.json");
        if (fs.existsSync(convFile)) {
          const convData = JSON.parse(fs.readFileSync(convFile, "utf-8"));
          const filtered = (convData.conversations || []).filter((c: any) => c.userId !== userId);
          fs.writeFileSync(convFile, JSON.stringify({ conversations: filtered }, null, 2), "utf-8");
        }
      } catch (e) {
        logger.warn("清理用户关联数据失败", { userId, error: String(e) });
      }

      logger.info("用户已彻底删除", { userId });

      return successResponse(null, "用户已彻底删除");
    }

    if (action === "disable-user") {
      const { userId } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const data = readUsers();
      const index = data.users.findIndex((u: any) => u.id === userId);
      if (index === -1) throw AppError.notFound("用户不存在");

      data.users[index].status = "disabled";
      data.users[index].updatedAt = new Date().toISOString();
      writeUsers(data);

      logger.info("用户已禁用", { userId });

      return successResponse(null, "用户已禁用");
    }

    if (action === "enable-user") {
      const { userId } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const data = readUsers();
      const index = data.users.findIndex((u: any) => u.id === userId);
      if (index === -1) throw AppError.notFound("用户不存在");

      data.users[index].status = "active";
      data.users[index].updatedAt = new Date().toISOString();
      writeUsers(data);

      logger.info("用户已启用", { userId });

      return successResponse(null, "用户已启用");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "管理操作失败");
  }
}
