/**
 * 背调报告数据管理器 - 基于 PostgreSQL 持久化存储
 *
 * 将 AI 背调生成的报告持久化到数据库，确保刷新页面或重启服务器后数据不丢失。
 * 历史实现使用 better-sqlite3 并在请求路径执行 CREATE TABLE / PRAGMA 迁移，
 * 现已改为 Drizzle + 0001 版本化迁移中的 diligence_reports 表（不执行任何 DDL）。
 */

import { desc, eq, ilike, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { diligenceReports } from "@/storage/database/shared/persistence-schema";
import { createLogger } from "@/lib/logger";
import { AppError } from "@/lib/api-utils";
import type { EnterpriseBaseInfo, VerificationStatus } from "@/lib/enterprise-data";

const logger = createLogger("DiligenceReportManager");

export interface DiligenceReport {
  id: string;
  companyName: string;
  country?: string;
  industry?: string;
  riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high";
  score: number;
  summary: string;
  status: "completed" | "processing" | "error";
  createdAt: string;
  rawContent?: string;
  details?: {
    financial: { score: number; status: string; description: string };
    legal: { score: number; status: string; description: string };
    operation: { score: number; status: string; description: string };
    credit: { score: number; status: string; description: string };
  };
  basicInfo?: {
    registration: string;
    founded: string;
    employees: string;
    revenue: string;
  };
  recommendation?: string;
  riskWarning?: string;
  verifiedData?: Partial<EnterpriseBaseInfo>;
  dataSources?: string[];
  verificationStatus?: VerificationStatus;
}

type DiligenceReportRow = typeof diligenceReports.$inferSelect;

function toIsoString(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

class DiligenceReportManager {
  private generateId(): string {
    return "DR" + Date.now().toString() + Math.random().toString(36).slice(2, 6);
  }

  private rowToReport(row: DiligenceReportRow): DiligenceReport {
    return {
      id: row.id,
      companyName: row.companyName,
      country: row.country || undefined,
      industry: row.industry || undefined,
      riskLevel: (row.riskLevel as DiligenceReport["riskLevel"]) || "medium",
      score: row.score ?? 0,
      summary: row.summary || "",
      status: (row.status as DiligenceReport["status"]) || "processing",
      createdAt: toIsoString(row.createdAt) || new Date().toISOString().split("T")[0],
      rawContent: row.rawContent || undefined,
      details: (row.details ?? undefined) as DiligenceReport["details"],
      basicInfo: (row.basicInfo ?? undefined) as DiligenceReport["basicInfo"],
      recommendation: row.recommendation || undefined,
      riskWarning: row.riskWarning || undefined,
      verifiedData: (row.verifiedData ?? undefined) as DiligenceReport["verifiedData"],
      dataSources: (row.dataSources ?? undefined) as DiligenceReport["dataSources"],
      verificationStatus: (row.verificationStatus as VerificationStatus) || "none",
    };
  }

  async getAllReports(): Promise<DiligenceReport[]> {
    const rows = await db.select().from(diligenceReports).orderBy(desc(diligenceReports.id));
    return rows.map((row) => this.rowToReport(row));
  }

  async getReportById(id: string): Promise<DiligenceReport | undefined> {
    const rows = await db.select().from(diligenceReports).where(eq(diligenceReports.id, id)).limit(1);
    return rows[0] ? this.rowToReport(rows[0]) : undefined;
  }

  async searchReports(keyword: string): Promise<DiligenceReport[]> {
    const pattern = "%" + keyword + "%";
    const rows = await db
      .select()
      .from(diligenceReports)
      .where(or(ilike(diligenceReports.companyName, pattern), ilike(diligenceReports.summary, pattern)))
      .orderBy(desc(diligenceReports.id));
    return rows.map((row) => this.rowToReport(row));
  }

  async createReport(
    data: Omit<DiligenceReport, "id" | "createdAt"> & { id?: string; createdAt?: string },
  ): Promise<DiligenceReport> {
    const id = data.id || this.generateId();
    const createdAt = data.createdAt ? new Date(data.createdAt) : new Date();

    try {
      const inserted = await db
        .insert(diligenceReports)
        .values({
          id,
          companyName: data.companyName,
          country: data.country || null,
          industry: data.industry || null,
          riskLevel: data.riskLevel || "medium",
          score: data.score ?? 0,
          summary: data.summary || "",
          status: data.status || "processing",
          createdAt,
          rawContent: data.rawContent || null,
          details: data.details ?? null,
          basicInfo: data.basicInfo ?? null,
          recommendation: data.recommendation || null,
          riskWarning: data.riskWarning || null,
          verifiedData: data.verifiedData ?? null,
          dataSources: data.dataSources ?? null,
          verificationStatus: data.verificationStatus || "none",
        })
        .returning();

      logger.info("创建背调报告: " + data.companyName + " (" + id + ")");
      return this.rowToReport(inserted[0]);
    } catch (error) {
      logger.error("创建背调报告失败:", error);
      throw AppError.serviceUnavailable("创建背调报告失败：数据库不可用");
    }
  }

  async updateReport(id: string, data: Partial<DiligenceReport>): Promise<DiligenceReport | undefined> {
    const existing = await this.getReportById(id);
    if (!existing) return undefined;

    const patch: Partial<typeof diligenceReports.$inferInsert> = {};
    if (data.companyName !== undefined) patch.companyName = data.companyName;
    if (data.country !== undefined) patch.country = data.country;
    if (data.industry !== undefined) patch.industry = data.industry;
    if (data.riskLevel !== undefined) patch.riskLevel = data.riskLevel;
    if (data.score !== undefined) patch.score = data.score;
    if (data.summary !== undefined) patch.summary = data.summary;
    if (data.status !== undefined) patch.status = data.status;
    if (data.rawContent !== undefined) patch.rawContent = data.rawContent;
    if (data.details !== undefined) patch.details = data.details;
    if (data.basicInfo !== undefined) patch.basicInfo = data.basicInfo;
    if (data.recommendation !== undefined) patch.recommendation = data.recommendation;
    if (data.riskWarning !== undefined) patch.riskWarning = data.riskWarning;
    if (data.verifiedData !== undefined) patch.verifiedData = data.verifiedData;
    if (data.dataSources !== undefined) patch.dataSources = data.dataSources;
    if (data.verificationStatus !== undefined) patch.verificationStatus = data.verificationStatus;

    if (Object.keys(patch).length === 0) return existing;

    const updated = await db
      .update(diligenceReports)
      .set(patch)
      .where(eq(diligenceReports.id, id))
      .returning();
    logger.info("更新背调报告: " + id);
    return updated[0] ? this.rowToReport(updated[0]) : undefined;
  }

  async deleteReport(id: string): Promise<boolean> {
    const deleted = await db
      .delete(diligenceReports)
      .where(eq(diligenceReports.id, id))
      .returning({ id: diligenceReports.id });
    if (deleted.length > 0) logger.info("删除背调报告: " + id);
    return deleted.length > 0;
  }
}

export const diligenceReportManager = new DiligenceReportManager();
