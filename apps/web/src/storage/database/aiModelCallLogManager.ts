import { and, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db-client";
import { aiModelCallLogs, insertAiModelCallLogSchema } from "./shared/schema";
import * as schema from "./shared/schema";

export interface AiUsageSummary {
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCost: number;
  totalCostSaved: number;
  avgLatency: number;
  cacheHitRate: number;
}

export interface ModelUsageStats {
  modelId: string;
  modelName: string;
  provider: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  percentage: number;
  avgLatency: number;
}

export interface DailyUsageStats {
  date: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  avgLatency: number;
}

export interface HourlyUsageStats {
  hour: string;
  requestCount: number;
}

interface UsageQueryOptions {
  startDate?: Date;
  endDate?: Date;
  modelId?: string;
  provider?: string;
  agentId?: string;
  userId?: string;
  taskId?: string;
  conversationId?: string;
}

/** 按任务维度的用量（同一任务下再按模型拆分） */
export interface TaskUsageStats {
  taskId: string;
  modelName: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  avgLatency: number;
}

/** 按对话/会话维度的用量（同一会话下再按模型拆分） */
export interface ConversationUsageStats {
  conversationId: string;
  modelName: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  avgLatency: number;
}

/** 构建 AI 调用日志的过滤条件（全部在 PostgreSQL 侧过滤，不在内存中筛选） */
function buildConditions(options: UsageQueryOptions): SQL[] {
  const conditions: SQL[] = [];
  if (options.startDate) {
    conditions.push(gte(aiModelCallLogs.createdAt, options.startDate));
  }
  if (options.endDate) {
    conditions.push(lte(aiModelCallLogs.createdAt, options.endDate));
  }
  if (options.modelId) {
    conditions.push(eq(aiModelCallLogs.modelId, options.modelId));
  }
  if (options.provider) {
    conditions.push(eq(aiModelCallLogs.provider, options.provider));
  }
  if (options.agentId) {
    conditions.push(eq(aiModelCallLogs.agentId, options.agentId));
  }
  if (options.userId) {
    conditions.push(eq(aiModelCallLogs.userId, options.userId));
  }
  if (options.taskId) {
    conditions.push(eq(aiModelCallLogs.taskId, options.taskId));
  }
  if (options.conversationId) {
    conditions.push(eq(aiModelCallLogs.conversationId, options.conversationId));
  }
  return conditions;
}

function whereClause(conditions: SQL[]) {
  return conditions.length > 0 ? and(...conditions) : undefined;
}

/**
 * AI 模型调用日志管理器
 *
 * 底层为 PostgreSQL ai_model_call_logs 表；所有聚合统计使用 SQL 聚合完成，
 * 查询失败会向调用方抛错，不再回退到内存数组。
 */
export class AiModelCallLogManager {
  async createLog(data: any): Promise<any> {
    const db = await getDb(schema);
    const validated = insertAiModelCallLogSchema.parse({
      ...data,
      modelType: data.modelType ?? "chat",
      inputTokens: data.inputTokens ?? 0,
      outputTokens: data.outputTokens ?? 0,
      totalTokens: data.totalTokens ?? 0,
      requestType: data.requestType ?? "chat",
      streaming: data.streaming ?? false,
      success: data.success ?? true,
      latency: data.latency ?? 0,
    });
    const [row] = await db.insert(aiModelCallLogs).values(validated).returning();
    return row;
  }

  async createLogs(data: any[]): Promise<any[]> {
    if (data.length === 0) return [];
    const db = await getDb(schema);
    const validated = data.map((item) =>
      insertAiModelCallLogSchema.parse({
        ...item,
        modelType: item.modelType ?? "chat",
        inputTokens: item.inputTokens ?? 0,
        outputTokens: item.outputTokens ?? 0,
        totalTokens: item.totalTokens ?? 0,
        requestType: item.requestType ?? "chat",
        streaming: item.streaming ?? false,
        success: item.success ?? true,
        latency: item.latency ?? 0,
      }),
    );
    return db.insert(aiModelCallLogs).values(validated).returning();
  }

  async getUsageSummary(options: UsageQueryOptions = {}): Promise<AiUsageSummary> {
    const db = await getDb(schema);
    const [row] = await db
      .select({
        totalRequests: sql<number>`count(*)::int`,
        successRequests: sql<number>`count(*) FILTER (WHERE ${aiModelCallLogs.success})::int`,
        failedRequests: sql<number>`count(*) FILTER (WHERE NOT ${aiModelCallLogs.success})::int`,
        totalInputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.inputTokens}), 0)::int`,
        totalOutputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.outputTokens}), 0)::int`,
        totalTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
        totalCost: sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`,
        totalCostSaved: sql<string>`COALESCE(SUM(${aiModelCallLogs.costSaved}), 0)`,
        avgLatency: sql<number>`COALESCE(ROUND(AVG(${aiModelCallLogs.latency})), 0)::int`,
        cacheHits: sql<number>`count(*) FILTER (WHERE ${aiModelCallLogs.cacheHit})::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)));

    const totalRequests = Number(row?.totalRequests ?? 0);
    return {
      totalRequests,
      successRequests: Number(row?.successRequests ?? 0),
      failedRequests: Number(row?.failedRequests ?? 0),
      totalInputTokens: Number(row?.totalInputTokens ?? 0),
      totalOutputTokens: Number(row?.totalOutputTokens ?? 0),
      totalTokens: Number(row?.totalTokens ?? 0),
      totalCost: Number(row?.totalCost ?? 0),
      totalCostSaved: Number(row?.totalCostSaved ?? 0),
      avgLatency: Number(row?.avgLatency ?? 0),
      cacheHitRate: totalRequests > 0 ? Number(row?.cacheHits ?? 0) / totalRequests : 0,
    };
  }

  async getModelUsageStats(options: UsageQueryOptions & { limit?: number } = {}): Promise<ModelUsageStats[]> {
    const { limit = 10 } = options;
    const db = await getDb(schema);
    const summary = await this.getUsageSummary(options);
    const totalCost = summary.totalCost || 1;

    const costExpr = sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`;
    const rows = await db
      .select({
        modelId: aiModelCallLogs.modelId,
        modelName: aiModelCallLogs.modelName,
        provider: aiModelCallLogs.provider,
        requestCount: sql<number>`count(*)::int`,
        inputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.inputTokens}), 0)::int`,
        outputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.outputTokens}), 0)::int`,
        totalTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
        cost: costExpr,
        totalLatency: sql<number>`COALESCE(SUM(${aiModelCallLogs.latency}), 0)::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)))
      .groupBy(aiModelCallLogs.modelId, aiModelCallLogs.modelName, aiModelCallLogs.provider)
      .orderBy(desc(costExpr))
      .limit(limit);

    return rows.map((row) => {
      const cost = Number(row.cost ?? 0);
      const requestCount = Number(row.requestCount ?? 0);
      return {
        modelId: row.modelId,
        modelName: row.modelName,
        provider: row.provider,
        requestCount,
        inputTokens: Number(row.inputTokens ?? 0),
        outputTokens: Number(row.outputTokens ?? 0),
        totalTokens: Number(row.totalTokens ?? 0),
        cost,
        percentage: (cost / totalCost) * 100,
        avgLatency: requestCount > 0 ? Math.round(Number(row.totalLatency ?? 0) / requestCount) : 0,
      };
    });
  }

  /**
   * 按「任务 × 模型」聚合用量，回答“模型在哪个任务上花了多少 token / 多少钱”。
   * 未绑定任务的记录（对话、临时调用）归到 unassigned。
   */
  async getTaskUsageStats(options: UsageQueryOptions & { limit?: number } = {}): Promise<TaskUsageStats[]> {
    const { limit = 50 } = options;
    const db = await getDb(schema);
    const taskExpr = sql<string>`COALESCE(${aiModelCallLogs.taskId}, 'unassigned')`;
    const costExpr = sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`;

    const rows = await db
      .select({
        taskId: taskExpr,
        modelName: aiModelCallLogs.modelName,
        requestCount: sql<number>`count(*)::int`,
        inputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.inputTokens}), 0)::int`,
        outputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.outputTokens}), 0)::int`,
        totalTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
        cost: costExpr,
        totalLatency: sql<number>`COALESCE(SUM(${aiModelCallLogs.latency}), 0)::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)))
      .groupBy(taskExpr, aiModelCallLogs.modelName)
      .orderBy(desc(costExpr))
      .limit(limit);

    return rows.map((row) => {
      const requestCount = Number(row.requestCount ?? 0);
      return {
        taskId: row.taskId,
        modelName: row.modelName,
        requestCount,
        inputTokens: Number(row.inputTokens ?? 0),
        outputTokens: Number(row.outputTokens ?? 0),
        totalTokens: Number(row.totalTokens ?? 0),
        cost: Number(row.cost ?? 0),
        avgLatency: requestCount > 0 ? Math.round(Number(row.totalLatency ?? 0) / requestCount) : 0,
      };
    });
  }

  /**
   * 按「对话/会话 × 模型」聚合用量，回答“哪个对话在什么模型上花了多少”。
   * 未绑定对话的记录归到 unassigned。
   */
  async getConversationUsageStats(options: UsageQueryOptions & { limit?: number } = {}): Promise<ConversationUsageStats[]> {
    const { limit = 50 } = options;
    const db = await getDb(schema);
    const convExpr = sql<string>`COALESCE(${aiModelCallLogs.conversationId}, 'unassigned')`;
    const costExpr = sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`;

    const rows = await db
      .select({
        conversationId: convExpr,
        modelName: aiModelCallLogs.modelName,
        requestCount: sql<number>`count(*)::int`,
        inputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.inputTokens}), 0)::int`,
        outputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.outputTokens}), 0)::int`,
        totalTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
        cost: costExpr,
        totalLatency: sql<number>`COALESCE(SUM(${aiModelCallLogs.latency}), 0)::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)))
      .groupBy(convExpr, aiModelCallLogs.modelName)
      .orderBy(desc(costExpr))
      .limit(limit);

    return rows.map((row) => {
      const requestCount = Number(row.requestCount ?? 0);
      return {
        conversationId: row.conversationId,
        modelName: row.modelName,
        requestCount,
        inputTokens: Number(row.inputTokens ?? 0),
        outputTokens: Number(row.outputTokens ?? 0),
        totalTokens: Number(row.totalTokens ?? 0),
        cost: Number(row.cost ?? 0),
        avgLatency: requestCount > 0 ? Math.round(Number(row.totalLatency ?? 0) / requestCount) : 0,
      };
    });
  }

  async getDailyUsageStats(options: UsageQueryOptions = {}): Promise<DailyUsageStats[]> {
    const db = await getDb(schema);
    const dateExpr = sql<string>`to_char(${aiModelCallLogs.createdAt}, 'YYYY-MM-DD')`;
    const rows = await db
      .select({
        date: dateExpr,
        requestCount: sql<number>`count(*)::int`,
        inputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.inputTokens}), 0)::int`,
        outputTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.outputTokens}), 0)::int`,
        totalTokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
        cost: sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`,
        totalLatency: sql<number>`COALESCE(SUM(${aiModelCallLogs.latency}), 0)::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)))
      .groupBy(dateExpr)
      .orderBy(dateExpr);

    return rows.map((row) => {
      const requestCount = Number(row.requestCount ?? 0);
      return {
        date: row.date,
        requestCount,
        inputTokens: Number(row.inputTokens ?? 0),
        outputTokens: Number(row.outputTokens ?? 0),
        totalTokens: Number(row.totalTokens ?? 0),
        cost: Number(row.cost ?? 0),
        avgLatency: requestCount > 0 ? Math.round(Number(row.totalLatency ?? 0) / requestCount) : 0,
      };
    });
  }

  async getHourlyUsageStats(options: Pick<UsageQueryOptions, "startDate" | "endDate"> = {}): Promise<HourlyUsageStats[]> {
    const db = await getDb(schema);
    const hourExpr = sql<string>`to_char(${aiModelCallLogs.createdAt}, 'HH24')`;
    const rows = await db
      .select({
        hour: hourExpr,
        requestCount: sql<number>`count(*)::int`,
      })
      .from(aiModelCallLogs)
      .where(whereClause(buildConditions(options)))
      .groupBy(hourExpr)
      .orderBy(hourExpr);

    return rows.map((row) => ({
      hour: row.hour,
      requestCount: Number(row.requestCount ?? 0),
    }));
  }

  async getMonthlyCostTrend(options: { months?: number } = {}): Promise<{ month: string; cost: number; requests: number; tokens: number }[]> {
    const { months = 12 } = options;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months + 1);
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);

    const db = await getDb(schema);
    const monthExpr = sql<string>`to_char(${aiModelCallLogs.createdAt}, 'YYYY-MM')`;
    const rows = await db
      .select({
        month: monthExpr,
        cost: sql<string>`COALESCE(SUM(${aiModelCallLogs.totalCost}), 0)`,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`COALESCE(SUM(${aiModelCallLogs.totalTokens}), 0)::int`,
      })
      .from(aiModelCallLogs)
      .where(gte(aiModelCallLogs.createdAt, startDate))
      .groupBy(monthExpr)
      .orderBy(monthExpr);

    return rows.map((row) => ({
      month: row.month,
      cost: Number(row.cost ?? 0),
      requests: Number(row.requests ?? 0),
      tokens: Number(row.tokens ?? 0),
    }));
  }

  async cleanOldLogs(retentionDays: number = 365): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const db = await getDb(schema);
    const deleted = await db
      .delete(aiModelCallLogs)
      .where(lte(aiModelCallLogs.createdAt, cutoffDate))
      .returning({ id: aiModelCallLogs.id });
    return deleted.length;
  }
}

export const aiModelCallLogManager = new AiModelCallLogManager();
