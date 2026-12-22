import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { createLogger } from "@/lib/logger";
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, organizations, users } from "@/storage/database/shared/schema";

/**
 * 管理后台接口（用户管理 / 统计 / 组织列表）
 *
 * 权威存储：PostgreSQL users / organizations / audit_logs 表。
 * 历史实现读写 data/users.json、data/organizations.json，已移除。
 * 用户状态在库内为 is_active 布尔，对外保持历史 status 字符串契约
 * （active / disabled）。写入失败抛错，绝不假成功。
 */

const logger = createLogger("admin-api");

type RawUserRow = typeof users.$inferSelect;

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** 对外用户契约（绝不返回 password） */
function toUserResponse(row: RawUserRow) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    organizationId: row.organizationId,
    status: row.isActive ? "active" : "disabled",
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
    lastLoginAt: toIsoString(row.lastLoginAt),
  };
}

function toOrganizationResponse(row: typeof organizations.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    maxUsers: row.maxUsers,
    maxAgents: row.maxAgents,
    features: Array.isArray(row.features) ? row.features : [],
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  };
}

/** LIKE 通配符转义，避免搜索词注入 % / _ 改变语义 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => "\\" + match);
}

async function writeAudit(entry: {
  action: string;
  resource: string;
  resourceId: string;
  userId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(auditLogs).values({
    userId: entry.userId ?? null,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId,
    details: entry.details ?? null,
  });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "users") {
      const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
      const limit = Math.max(1, Math.min(200, parseInt(searchParams.get("limit") || "20", 10) || 20));
      const search = searchParams.get("search") || "";
      const role = searchParams.get("role") || "";
      const status = searchParams.get("status") || "";

      const conditions = [];
      if (search) {
        const pattern = "%" + escapeLike(search.toLowerCase()) + "%";
        conditions.push(
          or(
            ilike(users.email, pattern),
            ilike(users.name, pattern),
            ilike(users.id, pattern),
          ),
        );
      }
      if (role) conditions.push(eq(users.role, role));
      if (status === "disabled") conditions.push(eq(users.isActive, false));
      if (status === "active") conditions.push(eq(users.isActive, true));

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const countQuery = db.select({ value: sql<number>`count(*)`.mapWith(Number) }).from(users);
      const totalRows = whereClause ? await countQuery.where(whereClause) : await countQuery;

      const rowsQuery = db.select().from(users);
      const filtered = whereClause ? rowsQuery.where(whereClause) : rowsQuery;
      const rows = await filtered
        .orderBy(desc(users.createdAt))
        .limit(limit)
        .offset((page - 1) * limit);

      return successResponse(
        { users: rows.map(toUserResponse), total: totalRows[0]?.value ?? 0, page, limit },
        "获取用户列表成功",
      );
    }

    if (action === "stats") {
      const [totalRows, activeRows, disabledRows, orgRows, roleRows, recentRows] = await Promise.all([
        db.select({ value: sql<number>`count(*)`.mapWith(Number) }).from(users),
        db.select({ value: sql<number>`count(*)`.mapWith(Number) }).from(users).where(eq(users.isActive, true)),
        db.select({ value: sql<number>`count(*)`.mapWith(Number) }).from(users).where(eq(users.isActive, false)),
        db.select({ value: sql<number>`count(*)`.mapWith(Number) }).from(organizations),
        db
          .select({ role: users.role, value: sql<number>`count(*)`.mapWith(Number) })
          .from(users)
          .groupBy(users.role),
        db
          .select({ id: users.id, email: users.email, name: users.name, createdAt: users.createdAt })
          .from(users)
          .orderBy(desc(users.createdAt))
          .limit(10),
      ]);

      const usersByRole: Record<string, number> = {};
      for (const row of roleRows) {
        usersByRole[row.role || "user"] = row.value;
      }

      return successResponse({
        totalUsers: totalRows[0]?.value ?? 0,
        activeUsers: activeRows[0]?.value ?? 0,
        disabledUsers: disabledRows[0]?.value ?? 0,
        totalOrganizations: orgRows[0]?.value ?? 0,
        usersByRole,
        recentRegistrations: recentRows.map((row) => ({
          id: row.id,
          email: row.email,
          name: row.name,
          createdAt: toIsoString(row.createdAt),
        })),
      }, "获取管理统计成功");
    }

    if (action === "organizations") {
      const rows = await db.select().from(organizations).orderBy(asc(organizations.createdAt));
      return successResponse({ organizations: rows.map(toOrganizationResponse) }, "获取组织列表成功");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "管理操作失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === "update-user") {
      const { userId, updates } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const existing = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!existing[0]) throw AppError.notFound("用户不存在");

      const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      const updateData = (updates ?? {}) as Record<string, unknown>;
      if (updateData.role !== undefined) patch.role = String(updateData.role);
      if (updateData.name !== undefined) patch.name = String(updateData.name);
      if (updateData.status !== undefined) patch.isActive = updateData.status !== "disabled";

      const updated = await db.update(users).set(patch).where(eq(users.id, userId)).returning();

      await writeAudit({
        action: "update_user",
        resource: "users",
        resourceId: userId,
        details: updateData,
      });

      logger.info("用户信息已更新", { userId, updates: updateData });
      return successResponse(toUserResponse(updated[0]), "用户信息更新成功");
    }

    if (action === "delete-user") {
      const { userId } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const deleted = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id });
      if (!deleted[0]) throw AppError.notFound("用户不存在");

      await writeAudit({
        action: "delete_user",
        resource: "users",
        resourceId: userId,
      });

      logger.info("用户已彻底删除", { userId });
      return successResponse(null, "用户已彻底删除");
    }

    if (action === "disable-user" || action === "enable-user") {
      const { userId } = body;
      if (!userId) throw AppError.validation("缺少 userId");

      const enabled = action === "enable-user";
      const updated = await db
        .update(users)
        .set({ isActive: enabled, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      if (!updated[0]) throw AppError.notFound("用户不存在");

      await writeAudit({
        action: enabled ? "enable_user" : "disable_user",
        resource: "users",
        resourceId: userId,
      });

      logger.info(enabled ? "用户已启用" : "用户已禁用", { userId });
      return successResponse(null, enabled ? "用户已启用" : "用户已禁用");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "管理操作失败");
  }
}
