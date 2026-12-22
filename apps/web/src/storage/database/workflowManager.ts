/**
 * 工作流管理器（生产级）
 * 基于 PostgreSQL（Drizzle ORM）的持久化实现：
 * workflows / workflow_executions / workflow_step_executions 三张表由
 * 版本化迁移 drizzle/0000_authoritative_schema.sql 建立（本文件不执行 DDL）。
 *
 * 当数据库不可用时：
 * - 读取：降级为内存种子数据，保证页面可读（可接受）
 * - 写入：**抛错**（503），绝不返回占位对象或 null/false。
 *   历史缺陷：写入失败曾返回 { id: "fallback" } / null / false，而 API 层照常
 *   返回 201/200，用户以为创建成功、数据实则未落库（静默数据丢失）。
 *   例外：updateWorkflowStats、updateLastLogin 这类旁路计数写入只记错误日志不抛错，
 *   避免掩盖真正的业务执行结果（调用方见 persistentEngine 的 safe* 包装）。
 */

import { eq, desc, and, or, like, sql, asc } from "drizzle-orm";
import { AppError } from "@/lib/api-utils";
import { db } from "@/lib/db";
import {
  workflows,
  workflowExecutions,
  workflowStepExecutions,
} from "@/storage/database/shared/schema";

// Drizzle 的 jsonb/timestamp 列在类型层较严格；这里保持历史 any 映射风格，
// 避免为了类型体操改动工作流业务逻辑（真正的列类型由迁移保证）。
const database: any = db;

/** 解析 metadata：兼容历史上被二次编码为 JSON 字符串的数据 */
function parseMetadata(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value as Record<string, any>;
}

/** 把数据库行映射为既有 API 契约对象（nodes/edges 优先取 metadata 内的历史结构） */
function toWorkflow(row: any): any {
  const metadata = parseMetadata(row?.metadata);
  return {
    ...row,
    metadata,
    nodes: metadata.nodes ?? row?.nodes ?? [],
    edges: metadata.edges ?? row?.edges ?? [],
    isTemplate: Boolean(row?.isTemplate),
  };
}

// Fallback in-memory seed data
let _fallbackCache: any[] | null = null;
function getFallbackWorkflows(): any[] {
  if (_fallbackCache) return _fallbackCache;
  _fallbackCache = [
    {
      id: "wf_1", name: "客户咨询自动回复", description: "当收到客户咨询时，自动使用AI生成回复并发送",
      type: "event", status: "active", isTemplate: false, createdBy: "system",
      runCount: 1523, successCount: 1498, failCount: 25,
      metadata: { nodes: [
        { id: "n1", type: "webhook", name: "接收消息", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["message"] },
        { id: "n2", type: "llm", name: "生成回复", position: { x: 350, y: 150 }, config: { model: "doubao", temperature: 0.7 }, inputs: ["message"], outputs: ["reply"] },
        { id: "n3", type: "message", name: "发送回复", position: { x: 600, y: 150 }, config: { platform: "taobao" }, inputs: ["reply"], outputs: [] },
      ], edges: [
        { id: "e1", source: "n1", target: "n2", label: "消息内容" },
        { id: "e2", source: "n2", target: "n3", label: "AI回复" },
      ] },
      createdAt: new Date("2026-01-15"), updatedAt: new Date("2026-07-01"),
    },
    {
      id: "wf_2", name: "订单状态通知", description: "订单状态变更时，自动发送通知给客户",
      type: "event", status: "active", isTemplate: false, createdBy: "system",
      runCount: 892, successCount: 885, failCount: 7,
      metadata: { nodes: [
        { id: "n1", type: "webhook", name: "订单事件", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["order"] },
        { id: "n2", type: "condition", name: "状态判断", position: { x: 350, y: 150 }, config: { field: "status" }, inputs: ["order"], outputs: ["true", "false"] },
        { id: "n3", type: "email", name: "发送邮件", position: { x: 600, y: 100 }, config: {}, inputs: ["true"], outputs: [] },
        { id: "n4", type: "message", name: "发送短信", position: { x: 600, y: 200 }, config: {}, inputs: ["false"], outputs: [] },
      ], edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3", label: "已发货" },
        { id: "e3", source: "n2", target: "n4", label: "其他" },
      ] },
      createdAt: new Date("2026-02-20"), updatedAt: new Date("2026-06-15"),
    },
    {
      id: "wf_3", name: "数据同步工作流", description: "定时同步多平台数据到本地数据库",
      type: "scheduled", status: "paused", isTemplate: false, createdBy: "system",
      runCount: 45, successCount: 42, failCount: 3,
      metadata: { nodes: [
        { id: "n1", type: "schedule", name: "每日同步", position: { x: 100, y: 150 }, config: { cron: "0 2 * * *" }, inputs: [], outputs: ["trigger"] },
        { id: "n2", type: "http", name: "获取API数据", position: { x: 350, y: 150 }, config: { url: "https://api.example.com/data" }, inputs: ["trigger"], outputs: ["data"] },
        { id: "n3", type: "transform", name: "数据转换", position: { x: 600, y: 150 }, config: {}, inputs: ["data"], outputs: ["transformed"] },
        { id: "n4", type: "database", name: "写入数据库", position: { x: 850, y: 150 }, config: { table: "sync_data" }, inputs: ["transformed"], outputs: [] },
      ], edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
        { id: "e3", source: "n3", target: "n4" },
      ] },
      createdAt: new Date("2026-03-10"), updatedAt: new Date("2026-05-20"),
    },
    {
      id: "wf_template_1", name: "智能客服工作流（模板）", description: "完整的智能客服处理流程，支持多平台接入",
      type: "manual", status: "draft", isTemplate: true, createdBy: "system",
      runCount: 0, successCount: 0, failCount: 0,
      metadata: { nodes: [
        { id: "n1", type: "trigger", name: "开始", position: { x: 100, y: 200 }, config: {}, inputs: [], outputs: ["start"] },
        { id: "n2", type: "agent", name: "客服智能体", position: { x: 350, y: 200 }, config: { agentId: "customer_service" }, inputs: ["start"], outputs: ["response"] },
        { id: "n3", type: "condition", name: "是否转人工", position: { x: 600, y: 200 }, config: {}, inputs: ["response"], outputs: ["yes", "no"] },
        { id: "n4", type: "message", name: "转人工客服", position: { x: 850, y: 150 }, config: {}, inputs: ["yes"], outputs: [] },
        { id: "n5", type: "message", name: "发送回复", position: { x: 850, y: 250 }, config: {}, inputs: ["no"], outputs: [] },
      ], edges: [
        { id: "e1", source: "n1", target: "n2" },
        { id: "e2", source: "n2", target: "n3" },
        { id: "e3", source: "n3", target: "n4", label: "需要人工" },
        { id: "e4", source: "n3", target: "n5", label: "AI回复" },
      ] },
      createdAt: new Date("2026-04-01"), updatedAt: new Date("2026-04-01"),
    },
  ];
  return _fallbackCache;
}

// Filter fallback workflows in-memory
function filterFallback(options?: any): any[] {
  let results = getFallbackWorkflows();
  if (options?.status) results = results.filter((w: any) => w.status === options.status);
  if (options?.type) results = results.filter((w: any) => w.type === options.type);
  if (options?.createdBy) results = results.filter((w: any) => w.createdBy === options.createdBy);
  if (options?.isTemplate !== undefined) results = results.filter((w: any) => w.isTemplate === options.isTemplate);
  if (options?.search) {
    const s = options.search.toLowerCase();
    results = results.filter((w: any) =>
      w.name.toLowerCase().includes(s) || w.description?.toLowerCase().includes(s)
    );
  }
  results.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  if (options?.offset) results = results.slice(options.offset);
  if (options?.limit) results = results.slice(0, options.limit);
  return results.map((w: any) => ({
    ...w,
    nodes: w.metadata?.nodes || [],
    edges: w.metadata?.edges || [],
  }));
}

// ========== Public API ==========

export async function getWorkflows(options?: {
  status?: string; type?: string; createdBy?: string;
  isTemplate?: boolean; search?: string; limit?: number; offset?: number;
}): Promise<any[]> {
  try {
    const conditions: any[] = [];
    if (options?.status) conditions.push(eq(workflows.status, options.status));
    if (options?.type) conditions.push(eq(workflows.type, options.type));
    if (options?.createdBy) conditions.push(eq(workflows.createdBy, options.createdBy));
    if (options?.isTemplate !== undefined) conditions.push(eq(workflows.isTemplate, options.isTemplate));
    if (options?.search) {
      const s = `%${options.search}%`;
      conditions.push(or(like(workflows.name, s), like(workflows.description, s)));
    }

    let query: any = database.select().from(workflows);
    if (conditions.length > 0) query = query.where(and(...conditions));
    query = query.orderBy(desc(workflows.createdAt));
    if (options?.limit) query = query.limit(options.limit);
    if (options?.offset) query = query.offset(options.offset);
    const rows = await query;
    return rows.map(toWorkflow);
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed, using memory fallback:", (e as Error).message);
  }
  return filterFallback(options);
}

export async function getWorkflowById(id: string): Promise<any | null> {
  try {
    const rows = await database.select().from(workflows).where(eq(workflows.id, id)).limit(1);
    if (rows[0]) return toWorkflow(rows[0]);
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return getFallbackWorkflows().find((w: any) => w.id === id) || null;
}

export async function getWorkflowStats(): Promise<{
  total: number; active: number; paused: number; totalRuns: number; runningExecutions: number;
}> {
  try {
    const totalRows = await database.select({ v: sql`count(*)`.mapWith(Number) }).from(workflows);
    const activeRows = await database.select({ v: sql`count(*)`.mapWith(Number) }).from(workflows).where(eq(workflows.status, "active"));
    const pausedRows = await database.select({ v: sql`count(*)`.mapWith(Number) }).from(workflows).where(eq(workflows.status, "paused"));
    const runRows = await database.select({ v: sql`COALESCE(SUM(run_count), 0)`.mapWith(Number) }).from(workflows);
    const runningRows = await database.select({ v: sql`count(*)`.mapWith(Number) }).from(workflowExecutions).where(eq(workflowExecutions.status, "running"));
    return {
      total: totalRows[0]?.v || 0,
      active: activeRows[0]?.v || 0,
      paused: pausedRows[0]?.v || 0,
      totalRuns: runRows[0]?.v || 0,
      runningExecutions: runningRows[0]?.v || 0,
    };
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  const wfs = getFallbackWorkflows();
  return {
    total: wfs.length, active: wfs.filter((w: any) => w.status === "active").length,
    paused: wfs.filter((w: any) => w.status === "paused").length,
    totalRuns: wfs.reduce((s: number, w: any) => s + (w.runCount || 0), 0),
    runningExecutions: 0,
  };
}

export async function getRecentExecutions(limit: number = 20): Promise<any[]> {
  try {
    return await database.select({
      id: workflowExecutions.id, workflowId: workflowExecutions.workflowId,
      status: workflowExecutions.status, triggerType: workflowExecutions.triggerType,
      createdAt: workflowExecutions.createdAt, workflowName: workflows.name,
    }).from(workflowExecutions)
      .leftJoin(workflows, eq(workflowExecutions.workflowId, workflows.id))
      .orderBy(desc(workflowExecutions.createdAt)).limit(limit);
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return [];
}

export async function getWorkflowExecutions(options?: {
  workflowId?: string; status?: string; triggerType?: string; limit?: number; offset?: number;
}): Promise<any[]> {
  try {
    const conditions: any[] = [];
    if (options?.workflowId) conditions.push(eq(workflowExecutions.workflowId, options.workflowId));
    if (options?.status) conditions.push(eq(workflowExecutions.status, options.status));
    if (options?.triggerType) conditions.push(eq(workflowExecutions.triggerType, options.triggerType));
    let query: any = database.select().from(workflowExecutions);
    if (conditions.length > 0) query = query.where(and(...conditions));
    query = query.orderBy(desc(workflowExecutions.createdAt));
    if (options?.limit) query = query.limit(options.limit);
    if (options?.offset) query = query.offset(options.offset);
    return await query;
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return [];
}

export async function getWorkflowExecutionById(id: string): Promise<any | null> {
  try {
    const rows = await database.select().from(workflowExecutions).where(eq(workflowExecutions.id, id)).limit(1);
    return rows[0] || null;
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return null;
}

export async function createWorkflow(data: any): Promise<any> {
  try {
    const id = data.id || `wf_${Date.now()}`;
    const inserted = await database.insert(workflows).values({
      id, name: data.name, description: data.description || null,
      type: data.type || "manual", status: data.status || "draft",
      isTemplate: Boolean(data.isTemplate),
      // jsonb 列由 Drizzle 自动序列化，必须传对象/数组
      tags: data.tags ?? null,
      metadata: data.metadata ?? {},
      createdBy: data.createdBy || "system", runCount: 0, successCount: 0, failCount: 0,
    }).returning();
    const row = inserted[0];
    return {
      id,
      ...data,
      createdAt: row?.createdAt ?? new Date(),
      updatedAt: row?.updatedAt ?? new Date(),
    };
  } catch (e) {
    console.error("[WorkflowManager] 工作流创建失败:", e);
  }
  // 写入失败必须让调用方感知：不能返回占位 id，否则 API 会谎报 201 但数据并未落库
  throw AppError.serviceUnavailable(`工作流写入失败：数据库不可用`);
}

export async function updateWorkflow(id: string, data: any): Promise<any | null> {
  try {
    const upd: any = {};
    if (data.name !== undefined) upd.name = data.name;
    if (data.description !== undefined) upd.description = data.description;
    if (data.status !== undefined) upd.status = data.status;
    if (data.type !== undefined) upd.type = data.type;
    if (data.isTemplate !== undefined) upd.isTemplate = Boolean(data.isTemplate);
    // tags/metadata 列为 jsonb，Drizzle 会自动序列化，这里必须传对象
    if (data.tags !== undefined) upd.tags = data.tags;
    if (data.metadata !== undefined) upd.metadata = data.metadata;
    if (data.runCount !== undefined) upd.runCount = data.runCount;
    if (data.successCount !== undefined) upd.successCount = data.successCount;
    if (data.failCount !== undefined) upd.failCount = data.failCount;
    upd.updatedAt = new Date();
    const rows = await database.update(workflows).set(upd).where(eq(workflows.id, id)).returning();
    return rows[0] ? toWorkflow(rows[0]) : null;
  } catch (e) {
    console.error("[WorkflowManager] 工作流更新失败:", e);
  }
  // 写入失败必须让调用方感知：返回 null 会让 API 误判为「更新成功但资源不存在」(404)
  throw AppError.serviceUnavailable(`工作流更新失败：数据库不可用`);
}

export async function deleteWorkflow(id: string): Promise<boolean> {
  try {
    const rows = await database.delete(workflows).where(eq(workflows.id, id)).returning({ id: workflows.id });
    return rows.length > 0;
  } catch (e) {
    console.error("[WorkflowManager] 工作流删除失败:", e);
  }
  // 写入失败必须让调用方感知：返回 false 会被 API 当成「工作流不存在」(404)
  throw AppError.serviceUnavailable(`工作流删除失败：数据库不可用`);
}

export async function updateWorkflowStats(id: string, success: boolean): Promise<void> {
  try {
    await database.update(workflows).set({
      runCount: sql`run_count + 1`,
      successCount: success ? sql`success_count + 1` : sql`success_count`,
      failCount: success ? sql`fail_count` : sql`fail_count + 1`,
      lastRunAt: new Date(),
      updatedAt: new Date(),
    }).where(eq(workflows.id, id));
  } catch (e) {
    console.error("[WorkflowManager] 工作流统计写入失败（执行计数未持久化）:", e);
  }
  // 统计计数属于旁路数据：抛错会掩盖真正的执行结果，故此处仅记录错误日志，
  // 由调用方（persistentEngine）决定是否降级。
}

export async function createWorkflowExecution(data: any): Promise<any> {
  try {
    const id = data.id || `wfe_${Date.now()}`;
    const inserted = await database.insert(workflowExecutions).values({
      id, workflowId: data.workflowId, status: data.status || "pending",
      triggerType: data.triggerType || "manual", triggerBy: data.triggerBy || null,
      // input/output/logs/metadata 为 jsonb 列，直接传对象/数组
      input: data.input ?? null,
      output: data.output ?? null,
      currentStep: data.currentStep || 0, totalSteps: data.totalSteps || 0,
      progress: data.progress || 0, duration: data.duration || null,
      errorMessage: data.errorMessage || null, errorStack: data.errorStack || null,
      logs: data.logs ?? null,
      metadata: data.metadata ?? null,
    }).returning();
    const row = inserted[0];
    return { id, ...data, createdAt: row?.createdAt ?? new Date() };
  } catch (e) {
    console.error("[WorkflowManager] 工作流执行记录写入失败:", e);
  }
  // 写入失败必须让调用方感知：不能返回占位 id，否则 API 会谎报 201 但数据并未落库
  throw AppError.serviceUnavailable(`工作流执行记录写入失败：数据库不可用`);
}

export async function updateWorkflowExecution(id: string, data: any): Promise<any | null> {
  try {
    const upd: any = {};
    if (data.status !== undefined) upd.status = data.status;
    if (data.triggerType !== undefined) upd.triggerType = data.triggerType;
    if (data.triggerBy !== undefined) upd.triggerBy = data.triggerBy;
    // jsonb 列直接传对象/数组，避免二次编码
    if (data.input !== undefined) upd.input = data.input;
    if (data.output !== undefined) upd.output = data.output;
    if (data.currentStep !== undefined) upd.currentStep = data.currentStep;
    if (data.totalSteps !== undefined) upd.totalSteps = data.totalSteps;
    if (data.progress !== undefined) upd.progress = data.progress;
    if (data.duration !== undefined) upd.duration = data.duration;
    if (data.errorMessage !== undefined) upd.errorMessage = data.errorMessage;
    if (data.errorStack !== undefined) upd.errorStack = data.errorStack;
    if (data.logs !== undefined) upd.logs = data.logs;
    if (data.metadata !== undefined) upd.metadata = data.metadata;
    const rows = await database.update(workflowExecutions).set(upd).where(eq(workflowExecutions.id, id)).returning();
    return rows[0] || null;
  } catch (e) {
    console.error("[WorkflowManager] 工作流执行记录更新失败:", e);
  }
  // 写入失败必须让调用方感知：静默返回 null 会让「执行已完成」被记成失败/挂起，
  // 也会让前端一直轮询到超时。
  throw AppError.serviceUnavailable(`工作流执行记录更新失败：数据库不可用`);
}

export async function getRunningExecutions(workflowId?: string): Promise<any[]> {
  try {
    const conds = [eq(workflowExecutions.status, "running")];
    if (workflowId) conds.push(eq(workflowExecutions.workflowId, workflowId));
    return await database.select().from(workflowExecutions).where(and(...conds)).orderBy(desc(workflowExecutions.createdAt));
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return [];
}

export async function getWorkflowStepExecutions(executionId: string): Promise<any[]> {
  try {
    return await database.select().from(workflowStepExecutions)
      .where(eq(workflowStepExecutions.executionId, executionId))
      .orderBy(asc(workflowStepExecutions.createdAt));
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed:", (e as Error).message);
  }
  return [];
}

export async function createWorkflowStepExecution(data: any): Promise<any> {
  try {
    const id = data.id || `wfse_${Date.now()}`;
    const inserted = await database.insert(workflowStepExecutions).values({
      id, executionId: data.executionId, workflowId: data.workflowId || null,
      nodeId: data.nodeId || null, nodeName: data.nodeName || null,
      nodeType: data.nodeType || null, status: data.status || "pending",
      // jsonb 列直接传对象/数组
      input: data.input ?? null,
      output: data.output ?? null,
      errorMessage: data.errorMessage || null, duration: data.duration || null,
      retryCount: data.retryCount || 0,
      metadata: data.metadata ?? null,
    }).returning();
    const row = inserted[0];
    return { id, ...data, createdAt: row?.createdAt ?? new Date() };
  } catch (e) {
    console.error("[WorkflowManager] 工作流步骤执行记录写入失败:", e);
  }
  // 写入失败必须让调用方感知：不能返回占位 id，否则 API 会谎报 201 但数据并未落库
  throw AppError.serviceUnavailable(`工作流步骤执行记录写入失败：数据库不可用`);
}

export async function updateWorkflowStepExecution(id: string, data: any): Promise<any | null> {
  try {
    const upd: any = {};
    if (data.status !== undefined) upd.status = data.status;
    // jsonb 列直接传对象/数组，避免二次编码
    if (data.input !== undefined) upd.input = data.input;
    if (data.output !== undefined) upd.output = data.output;
    if (data.errorMessage !== undefined) upd.errorMessage = data.errorMessage;
    if (data.duration !== undefined) upd.duration = data.duration;
    if (data.retryCount !== undefined) upd.retryCount = data.retryCount;
    if (data.metadata !== undefined) upd.metadata = data.metadata;
    const rows = await database.update(workflowStepExecutions).set(upd).where(eq(workflowStepExecutions.id, id)).returning();
    return rows[0] || null;
  } catch (e) {
    console.error("[WorkflowManager] 工作流步骤执行记录更新失败:", e);
  }
  throw AppError.serviceUnavailable(`工作流步骤执行记录更新失败：数据库不可用`);
}
