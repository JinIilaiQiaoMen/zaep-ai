/**
 * 背调报告数据管理器 - 基于 SQLite 持久化存储
 *
 * 将 AI 背调生成的报告持久化到数据库，确保刷新页面或重启服务器后数据不丢失
 */

import { getDb } from "@/lib/coze-compat";
import { createLogger } from "@/lib/logger";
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

function safeParseJSON<T>(jsonStr: string | null | undefined, fallback: T): T {
  if (!jsonStr) return fallback;
  try { return JSON.parse(jsonStr); } catch { return fallback; }
}

async function ensureTables(db: any): Promise<void> {
  db.exec(`
    CREATE TABLE IF NOT EXISTS diligence_reports (
      id TEXT PRIMARY KEY,
      companyName TEXT NOT NULL,
      country TEXT,
      industry TEXT,
      riskLevel TEXT DEFAULT 'medium',
      score INTEGER DEFAULT 0,
      summary TEXT,
      status TEXT DEFAULT 'processing',
      createdAt TEXT,
      rawContent TEXT,
      details TEXT,
      basicInfo TEXT,
      recommendation TEXT,
      riskWarning TEXT,
      verifiedData TEXT,
      dataSources TEXT,
      verificationStatus TEXT DEFAULT 'none'
    )
  `);

  // 迁移：旧表增加新字段
  const columns = db.prepare("PRAGMA table_info(diligence_reports)").all() as { name: string }[];
  const colNames = columns.map(c => c.name);

  if (!colNames.includes("verifiedData")) {
    db.exec("ALTER TABLE diligence_reports ADD COLUMN verifiedData TEXT");
  }
  if (!colNames.includes("dataSources")) {
    db.exec("ALTER TABLE diligence_reports ADD COLUMN dataSources TEXT");
  }
  if (!colNames.includes("verificationStatus")) {
    db.exec("ALTER TABLE diligence_reports ADD COLUMN verificationStatus TEXT DEFAULT 'none'");
  }
}

class DiligenceReportManager {
  constructor() {
    this.init();
  }

  private async init() {
    try {
      const db = await getDb(null);
      await ensureTables(db);
      logger.debug("背调报告数据表已就绪");
    } catch (error) {
      logger.error("初始化背调报告表失败:", error);
    }
  }

  private generateId(): string {
    return "DR" + Date.now().toString() + Math.random().toString(36).slice(2, 6);
  }

  private rowToReport(row: any): DiligenceReport {
    return {
      id: row.id,
      companyName: row.companyName,
      country: row.country || undefined,
      industry: row.industry || undefined,
      riskLevel: (row.riskLevel as "low" | "medium_low" | "medium" | "medium_high" | "high") || "medium",
      score: row.score || 0,
      summary: row.summary || "",
      status: (row.status as "completed" | "processing" | "error") || "processing",
      createdAt: row.createdAt || new Date().toISOString().split("T")[0],
      rawContent: row.rawContent || undefined,
      details: safeParseJSON(row.details, undefined),
      basicInfo: safeParseJSON(row.basicInfo, undefined),
      recommendation: row.recommendation || undefined,
      riskWarning: row.riskWarning || undefined,
      verifiedData: safeParseJSON(row.verifiedData, undefined),
      dataSources: safeParseJSON(row.dataSources, undefined),
      verificationStatus: (row.verificationStatus as VerificationStatus) || "none",
    };
  }

  async getAllReports(): Promise<DiligenceReport[]> {
    const db = await getDb(null);
    await ensureTables(db);
    const rows = db.prepare("SELECT * FROM diligence_reports ORDER BY id DESC").all() as any[];
    return rows.map(r => this.rowToReport(r));
  }

  async getReportById(id: string): Promise<DiligenceReport | undefined> {
    const db = await getDb(null);
    await ensureTables(db);
    const row = db.prepare("SELECT * FROM diligence_reports WHERE id = ?").get(id) as any;
    return row ? this.rowToReport(row) : undefined;
  }

  async searchReports(keyword: string): Promise<DiligenceReport[]> {
    const db = await getDb(null);
    await ensureTables(db);
    const k = `%${keyword}%`;
    const rows = db.prepare(`
      SELECT * FROM diligence_reports
      WHERE companyName LIKE ? OR summary LIKE ?
      ORDER BY id DESC
    `).all(k, k) as any[];
    return rows.map(r => this.rowToReport(r));
  }

  async createReport(data: Omit<DiligenceReport, "id" | "createdAt"> & { id?: string; createdAt?: string }): Promise<DiligenceReport> {
    const db = await getDb(null);
    await ensureTables(db);
    const id = data.id || this.generateId();
    const createdAt = data.createdAt || new Date().toISOString();

    db.prepare(`
      INSERT INTO diligence_reports (id, companyName, country, industry, riskLevel, score, summary, status, createdAt, rawContent, details, basicInfo, recommendation, riskWarning, verifiedData, dataSources, verificationStatus)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.companyName,
      data.country || null,
      data.industry || null,
      data.riskLevel || "medium",
      data.score || 0,
      data.summary || "",
      data.status || "processing",
      createdAt,
      data.rawContent || null,
      data.details ? JSON.stringify(data.details) : null,
      data.basicInfo ? JSON.stringify(data.basicInfo) : null,
      data.recommendation || null,
      data.riskWarning || null,
      data.verifiedData ? JSON.stringify(data.verifiedData) : null,
      data.dataSources ? JSON.stringify(data.dataSources) : null,
      data.verificationStatus || "none"
    );

    logger.info(`创建背调报告: ${data.companyName} (${id})`);
    return this.getReportById(id) as Promise<DiligenceReport>;
  }

  async updateReport(id: string, data: Partial<DiligenceReport>): Promise<DiligenceReport | undefined> {
    const db = await getDb(null);
    await ensureTables(db);
    
    const existing = await this.getReportById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    if (data.companyName !== undefined) { sets.push("companyName = ?"); values.push(data.companyName); }
    if (data.country !== undefined) { sets.push("country = ?"); values.push(data.country); }
    if (data.industry !== undefined) { sets.push("industry = ?"); values.push(data.industry); }
    if (data.riskLevel !== undefined) { sets.push("riskLevel = ?"); values.push(data.riskLevel); }
    if (data.score !== undefined) { sets.push("score = ?"); values.push(data.score); }
    if (data.summary !== undefined) { sets.push("summary = ?"); values.push(data.summary); }
    if (data.status !== undefined) { sets.push("status = ?"); values.push(data.status); }
    if (data.rawContent !== undefined) { sets.push("rawContent = ?"); values.push(data.rawContent); }
    if (data.details !== undefined) { sets.push("details = ?"); values.push(JSON.stringify(data.details)); }
    if (data.basicInfo !== undefined) { sets.push("basicInfo = ?"); values.push(JSON.stringify(data.basicInfo)); }
    if (data.recommendation !== undefined) { sets.push("recommendation = ?"); values.push(data.recommendation); }
    if (data.riskWarning !== undefined) { sets.push("riskWarning = ?"); values.push(data.riskWarning); }
    if (data.verifiedData !== undefined) { sets.push("verifiedData = ?"); values.push(JSON.stringify(data.verifiedData)); }
    if (data.dataSources !== undefined) { sets.push("dataSources = ?"); values.push(JSON.stringify(data.dataSources)); }
    if (data.verificationStatus !== undefined) { sets.push("verificationStatus = ?"); values.push(data.verificationStatus); }

    if (sets.length === 0) return existing;

    values.push(id);
    db.prepare(`UPDATE diligence_reports SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    
    logger.info(`更新背调报告: ${id}`);
    return this.getReportById(id);
  }

  async deleteReport(id: string): Promise<boolean> {
    const db = await getDb(null);
    await ensureTables(db);
    const result = db.prepare("DELETE FROM diligence_reports WHERE id = ?").run(id);
    if (result.changes > 0) {
      logger.info(`删除背调报告: ${id}`);
    }
    return result.changes > 0;
  }
}

export const diligenceReportManager = new DiligenceReportManager();
