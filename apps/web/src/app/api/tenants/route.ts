import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { auditLogs, organizations, users } from "@/storage/database/shared/schema";
import { checkTenantQuota, checkFeatureAccess } from "@/lib/tenant";

/**
 * 租户管理接口
 *
 * 租户即组织：权威存储为 PostgreSQL organizations 表；用户数统计来自 users 表。
 * 历史实现读写 data/organizations.json、data/users.json，已移除。
 * 租户隔离/配额/启停属安全相关状态，必须落专用表（organizations），
 * 禁止进 app_state_records 白名单。写入失败抛错，响应结构保持不变。
 */

interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toOrganizationRow(row: typeof organizations.$inferSelect): OrganizationRow {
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

interface TenantUserRow {
  id: string;
  name: string | null;
  email: string;
  role: string;
}

async function listTenantUsers(organizationId: string): Promise<TenantUserRow[]> {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.organizationId, organizationId))
    .orderBy(asc(users.createdAt));
  return rows;
}

async function countUsersByOrganization(): Promise<Map<string, number>> {
  const rows = await db
    .select({ organizationId: users.organizationId, count: sql<number>`count(*)`.mapWith(Number) })
    .from(users)
    .groupBy(users.organizationId);
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.organizationId) counts.set(row.organizationId, row.count);
  }
  return counts;
}

async function writeAudit(entry: {
  action: string;
  resourceId: string;
  userId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  await db.insert(auditLogs).values({
    userId: entry.userId ?? null,
    action: entry.action,
    resource: "organizations",
    resourceId: entry.resourceId,
    details: entry.details ?? null,
  });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("id");

    if (orgId) {
      const rows = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
      if (!rows[0]) throw AppError.notFound("组织不存在");
      const org = toOrganizationRow(rows[0]);

      const orgUsers = await listTenantUsers(orgId);
      const orgAgents: unknown[] = [];
      const quota = checkTenantQuota(org, orgUsers.length, orgAgents.length);

      return successResponse({
        organization: org,
        stats: {
          userCount: orgUsers.length,
          agentCount: orgAgents.length,
          quota,
          features: {
            knowledge: checkFeatureAccess(org, "knowledge"),
            marketing: checkFeatureAccess(org, "marketing"),
            enterprise: checkFeatureAccess(org, "enterprise"),
          },
        },
        users: orgUsers.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        })),
      }, "获取租户详情成功");
    }

    const rows = await db.select().from(organizations).orderBy(asc(organizations.createdAt));
    const userCounts = await countUsersByOrganization();
    const orgsWithStats = rows.map((row) => {
      const org = toOrganizationRow(row);
      return { ...org, userCount: userCounts.get(org.id) ?? 0 };
    });

    return successResponse({ organizations: orgsWithStats }, "获取租户列表成功");
  } catch (error) {
    return errorResponse(error, "获取租户信息失败");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, name, plan, maxUsers, maxAgents, features, isActive } = body;

    if (!id) throw AppError.validation("缺少组织ID");

    const existing = await db.select().from(organizations).where(eq(organizations.id, id)).limit(1);
    if (!existing[0]) throw AppError.notFound("组织不存在");

    const patch: Partial<typeof organizations.$inferInsert> = { updatedAt: new Date() };
    if (name !== undefined) patch.name = String(name);
    if (plan !== undefined) patch.plan = String(plan);
    if (maxUsers !== undefined) patch.maxUsers = Number(maxUsers);
    if (maxAgents !== undefined) patch.maxAgents = Number(maxAgents);
    if (features !== undefined) patch.features = Array.isArray(features) ? features : [];
    if (isActive !== undefined) patch.isActive = Boolean(isActive);

    const updated = await db.update(organizations).set(patch).where(eq(organizations.id, id)).returning();

    await writeAudit({
      action: "update_tenant",
      resourceId: id,
      userId: request.headers.get("x-user-id") || undefined,
      details: { name, plan, maxUsers, maxAgents, isActive },
    });

    return successResponse(toOrganizationRow(updated[0]), "更新租户成功");
  } catch (error) {
    return errorResponse(error, "更新租户失败");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("id");

    if (!orgId) throw AppError.validation("缺少组织ID");

    const updated = await db
      .update(organizations)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(organizations.id, orgId))
      .returning({ id: organizations.id });
    if (!updated[0]) throw AppError.notFound("组织不存在");

    await writeAudit({
      action: "deactivate_tenant",
      resourceId: orgId,
      userId: request.headers.get("x-user-id") || undefined,
    });

    return successResponse(null, "租户已停用");
  } catch (error) {
    return errorResponse(error, "停用租户失败");
  }
}
