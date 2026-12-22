/**
 * 组织管理器
 * 负责组织的 CRUD 操作，直接使用 PostgreSQL organizations 表（Drizzle）。
 */

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations } from "@/storage/database/shared/schema";
import { AppError } from "@/lib/api-utils";
import { createLogger } from "@/lib/logger";

const logger = createLogger("OrganizationManager");

type RawOrganizationRow = typeof organizations.$inferSelect;

/** 组织行（camelCase，时间为 ISO 字符串以保持历史 API 契约） */
export interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
}

/** camelCase 组织对象 */
export interface OrganizationResponse {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt?: string | null;
}

export interface CreateOrganizationInput {
  id: string;
  name: string;
  slug: string;
  plan?: string;
  maxUsers?: number;
  maxAgents?: number;
  features?: string[];
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toOrganizationRow(row: RawOrganizationRow): OrganizationRow {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    maxUsers: row.maxUsers,
    maxAgents: row.maxAgents,
    features: row.features ?? [],
    isActive: row.isActive,
    createdAt: toIsoString(row.createdAt) ?? new Date().toISOString(),
    updatedAt: toIsoString(row.updatedAt),
  };
}

function orgToRowResponse(row: OrganizationRow): OrganizationResponse {
  return { ...row };
}

export class OrganizationManager {
  /**
   * 根据 slug 查找组织（返回含原始字段的行）
   */
  async getOrganizationBySlug(slug: string): Promise<OrganizationRow | null> {
    try {
      const rows = await db.select().from(organizations).where(eq(organizations.slug, slug)).limit(1);
      return rows[0] ? toOrganizationRow(rows[0]) : null;
    } catch (error) {
      logger.error("getOrganizationBySlug failed:", error);
      throw AppError.serviceUnavailable("组织查询失败：数据库不可用");
    }
  }

  /**
   * 根据 ID 查找组织
   */
  async getOrganizationById(id: string): Promise<OrganizationResponse | null> {
    try {
      const rows = await db.select().from(organizations).where(eq(organizations.id, id)).limit(1);
      return rows[0] ? orgToRowResponse(toOrganizationRow(rows[0])) : null;
    } catch (error) {
      logger.error("getOrganizationById failed:", error);
      throw AppError.serviceUnavailable("组织查询失败：数据库不可用");
    }
  }

  /**
   * 创建组织
   */
  async createOrganization(data: CreateOrganizationInput): Promise<OrganizationResponse> {
    try {
      const inserted = await db
        .insert(organizations)
        .values({
          id: data.id,
          name: data.name,
          slug: data.slug,
          plan: data.plan || "free",
          maxUsers: data.maxUsers ?? 10,
          maxAgents: data.maxAgents ?? 5,
          features: data.features || [],
          isActive: true,
        })
        .returning();
      return orgToRowResponse(toOrganizationRow(inserted[0]));
    } catch (error) {
      logger.error("createOrganization failed:", error);
      throw AppError.serviceUnavailable("组织创建失败：数据库不可用");
    }
  }

  /**
   * 更新组织的套餐相关字段（供订阅模块调用）。
   */
  async updateOrganization(
    id: string,
    data: { plan?: string; maxUsers?: number; maxAgents?: number; features?: string[] },
  ): Promise<OrganizationResponse | null> {
    try {
      const updated = await db
        .update(organizations)
        .set({
          ...(data.plan !== undefined ? { plan: data.plan } : {}),
          ...(data.maxUsers !== undefined ? { maxUsers: data.maxUsers } : {}),
          ...(data.maxAgents !== undefined ? { maxAgents: data.maxAgents } : {}),
          ...(data.features !== undefined ? { features: data.features } : {}),
        })
        .where(eq(organizations.id, id))
        .returning();
      return updated[0] ? orgToRowResponse(toOrganizationRow(updated[0])) : null;
    } catch (error) {
      logger.error("updateOrganization failed:", error);
      throw AppError.serviceUnavailable("组织更新失败：数据库不可用");
    }
  }
}

export const organizationManager = new OrganizationManager();
