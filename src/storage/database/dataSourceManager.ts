import { eq, and, SQL, desc, isNull } from "drizzle-orm";
import { getDb } from "@/lib/coze-compat";
import * as schema from "./shared/schema";
import type {
  InsertDataSource,
  UpdateDataSource,
  DataSource,
  InsertAnalysisReport,
  UpdateAnalysisReport,
  AnalysisReport
} from "./shared/schema";

// 导入数据分析相关的schema和类型
const {
  dataSources,
  analysisReports,
  insertDataSourceSchema,
  updateDataSourceSchema,
  insertAnalysisReportSchema,
  updateAnalysisReportSchema,
} = schema;

// ==========================================
// 数据源管理器
// ==========================================
export class DataSourceManager {
  async create(data: InsertDataSource): Promise<DataSource> {
    const db = await getDb(schema);
    const validated = insertDataSourceSchema.parse(data);
    const [result] = await db.insert(dataSources).values(validated).returning();
    return result;
  }

  async getAll(options: { type?: string; status?: string; createdBy?: string } = {}): Promise<DataSource[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.type) {
      conditions.push(eq(dataSources.type, options.type));
    }
    if (options.status) {
      conditions.push(eq(dataSources.status, options.status));
    }
    if (options.createdBy) {
      conditions.push(eq(dataSources.createdBy, options.createdBy));
    }
    return db.query.dataSources.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(dataSources.createdAt)],
    });
  }

  async getById(id: string): Promise<DataSource | null> {
    const db = await getDb(schema);
    const result = await db.query.dataSources.findFirst({
      where: eq(dataSources.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateDataSource): Promise<DataSource | null> {
    const db = await getDb(schema);
    const validated = updateDataSourceSchema.parse(data);
    const [result] = await db
      .update(dataSources)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(dataSources.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(dataSources).where(eq(dataSources.id, id)).returning();
    return result.length > 0;
  }

  async updateStatus(id: string, status: string, errorMessage?: string): Promise<void> {
    const db = await getDb(schema);
    await db
      .update(dataSources)
      .set({
        status,
        errorMessage,
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, id));
  }

  async updateData(id: string, data: {
    rowCount: number;
    columnCount: number;
    columns: DataSource["columns"];
    data?: DataSource["data"];
    status?: string;
  }): Promise<void> {
    const db = await getDb(schema);
    await db
      .update(dataSources)
      .set({
        ...data,
        lastSyncAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(dataSources.id, id));
  }
}

// ==========================================
// 分析报告管理器
// ==========================================
export class AnalysisReportManager {
  async create(data: InsertAnalysisReport): Promise<AnalysisReport> {
    const db = await getDb(schema);
    const validated = insertAnalysisReportSchema.parse(data);
    const [result] = await db.insert(analysisReports).values(validated).returning();
    return result;
  }

  async getAll(options: { dataSourceId?: string; type?: string } = {}): Promise<AnalysisReport[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.dataSourceId) {
      conditions.push(eq(analysisReports.dataSourceId, options.dataSourceId));
    }
    if (options.type) {
      conditions.push(eq(analysisReports.type, options.type));
    }
    return db.query.analysisReports.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(analysisReports.createdAt)],
    });
  }

  async getById(id: string): Promise<AnalysisReport | null> {
    const db = await getDb(schema);
    const result = await db.query.analysisReports.findFirst({
      where: eq(analysisReports.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateAnalysisReport): Promise<AnalysisReport | null> {
    const db = await getDb(schema);
    const validated = updateAnalysisReportSchema.parse(data);
    const [result] = await db
      .update(analysisReports)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(analysisReports.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(analysisReports).where(eq(analysisReports.id, id)).returning();
    return result.length > 0;
  }
}

// 导出单例实例
export const dataSourceManager = new DataSourceManager();
export const analysisReportManager = new AnalysisReportManager();

// 导出类型
export type {
  InsertDataSource,
  UpdateDataSource,
  DataSource,
  InsertAnalysisReport,
  UpdateAnalysisReport,
  AnalysisReport
};
