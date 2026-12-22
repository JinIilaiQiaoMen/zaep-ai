import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations } from "@/storage/database/shared/schema";

/**
 * 组织管理接口
 *
 * 权威存储：PostgreSQL organizations 表（Drizzle）。
 * 历史实现以 data/organizations.json 为权威存储（同步 fs 读写），已移除；
 * 查询/写入失败一律抛错，由统一错误响应返回 5xx，绝不假成功。
 */

interface PlanLimits {
  maxUsers: number;
  maxAgents: number;
  features: string[];
}

const PLAN_LIMITS: Record<string, PlanLimits> = {
  enterprise: { maxUsers: 100, maxAgents: 50, features: ["*"] },
  pro: { maxUsers: 50, maxAgents: 20, features: ["knowledge", "marketing", "enterprise"] },
  free: { maxUsers: 10, maxAgents: 5, features: ["knowledge"] },
};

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

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (typeof current === "object" && (current as { code?: string }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export async function GET() {
  try {
    const rows = await db.select().from(organizations).orderBy(asc(organizations.createdAt));
    return successResponse({ organizations: rows.map(toOrganizationRow) }, "获取组织列表成功");
  } catch (error) {
    return errorResponse(error, "获取组织列表失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { name, plan } = body;

    if (!name) throw AppError.validation("缺少组织名称");

    const slug = String(name)
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .substring(0, 128);

    const existing = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);
    if (existing[0]) throw AppError.duplicate("组织标识已存在");

    const planName = typeof plan === "string" && plan.trim() ? plan.trim() : "free";
    const limits = PLAN_LIMITS[planName] || PLAN_LIMITS.free;

    const newOrg = {
      id: `org_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      name: String(name),
      slug,
      plan: planName,
      maxUsers: limits.maxUsers,
      maxAgents: limits.maxAgents,
      features: limits.features,
      isActive: true,
    };

    try {
      const inserted = await db.insert(organizations).values(newOrg).returning();
      return successResponse(toOrganizationRow(inserted[0]), "创建组织成功", 201);
    } catch (error) {
      if (isUniqueViolation(error)) throw AppError.duplicate("组织标识已存在");
      throw error;
    }
  } catch (error) {
    return errorResponse(error, "创建组织失败");
  }
}
