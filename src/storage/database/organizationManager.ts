/**
 * 组织管理器
 * 负责组织的 CRUD 操作，直接使用 SQLite 数据库
 */

import { getDbInstance } from "./index";
import { createLogger } from "@/lib/logger";

const logger = createLogger("OrganizationManager");

/** 数据库原始行格式 */
interface OrganizationRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  max_users: number;
  max_agents: number;
  features: string; // JSON 数组字符串
  is_active: number;
  created_at: string;
  updated_at: string | null;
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

function safeJsonParse<T>(str: string | null | undefined, fallback: T): T {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function orgToResponse(row: OrganizationRow): OrganizationResponse {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    plan: row.plan,
    maxUsers: row.max_users,
    maxAgents: row.max_agents,
    features: safeJsonParse(row.features, []),
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

export class OrganizationManager {
  /**
   * 根据 slug 查找组织
   */
  async getOrganizationBySlug(slug: string): Promise<OrganizationRow | null> {
    try {
      const db = await getDbInstance();
      const result = await db.execute(
        "SELECT * FROM organizations WHERE slug = ?",
        [slug]
      );
      return result[0] || null;
    } catch (error) {
      logger.error("getOrganizationBySlug failed:", error);
      return null;
    }
  }

  /**
   * 根据 ID 查找组织
   */
  async getOrganizationById(id: string): Promise<OrganizationResponse | null> {
    try {
      const db = await getDbInstance();
      const result = await db.execute(
        "SELECT * FROM organizations WHERE id = ?",
        [id]
      );
      if (!result[0]) return null;
      return orgToResponse(result[0]);
    } catch (error) {
      logger.error("getOrganizationById failed:", error);
      return null;
    }
  }

  /**
   * 创建组织
   */
  async createOrganization(data: CreateOrganizationInput): Promise<OrganizationResponse> {
    const db = await getDbInstance();
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO organizations (id, name, slug, plan, max_users, max_agents, features, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.id,
        data.name,
        data.slug,
        data.plan || "free",
        data.maxUsers || 10,
        data.maxAgents || 5,
        JSON.stringify(data.features || []),
        1,
        now,
      ]
    );

    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      plan: data.plan || "free",
      maxUsers: data.maxUsers || 10,
      maxAgents: data.maxAgents || 5,
      features: data.features || [],
      isActive: true,
      createdAt: now,
      updatedAt: null,
    };
  }
}

export const organizationManager = new OrganizationManager();
