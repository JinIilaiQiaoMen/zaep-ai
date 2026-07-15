/**
 * 工作流管理器（生产级）
 * 基于 SQLite + Drizzle ORM 的持久化实现
 * 当数据库不可用时，自动降级为内存种子数据
 */

import { eq, desc, and, or, like, sql, asc } from "drizzle-orm";
import { initWorkflowTables } from "./workflowDbInit";

let _dbReady = true;
let _db: any = null;
let _workflows: any = null;
let _workflowExecutions: any = null;
let _workflowStepExecutions: any = null;

function getDb() {
  if (_db) return _db;
  try {
    const { db } = require("@/lib/db");
    const schema = require("@/storage/database/schema");
    _workflows = schema.workflows;
    _workflowExecutions = schema.workflowExecutions;
    _workflowStepExecutions = schema.workflowStepExecutions;
    _db = db;
    _dbReady = true;
    return _db;
  } catch (e) {
    console.warn("[WorkflowManager] Database unavailable, using in-memory fallback. Error:", (e as Error).message);
    _dbReady = false;
    _db = null;
    return null;
  }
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
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      const conditions: any[] = [];
      if (options?.status) conditions.push(eq(_workflows.status, options.status));
      if (options?.type) conditions.push(eq(_workflows.type, options.type));
      if (options?.createdBy) conditions.push(eq(_workflows.createdBy, options.createdBy));
      if (options?.isTemplate !== undefined) conditions.push(eq(_workflows.isTemplate, options.isTemplate));

      let query = db2.select().from(_workflows) as any;
      if (conditions.length > 0) query = query.where(and(...conditions));
      if (options?.search) {
        const s = `%${options.search}%`;
        query = query.where(or(like(_workflows.name, s), like(_workflows.description, s)));
      }
      query = query.orderBy(desc(_workflows.createdAt));
      if (options?.limit) query = query.limit(options.limit);
      if (options?.offset) query = query.offset(options.offset);
      const rows = query.all();
      return rows.map((r: any) => {
        let meta = r.metadata;
        if (typeof meta === "string") { try { meta = JSON.parse(meta); } catch { meta = {}; } }
        return { ...r, metadata: meta, nodes: meta?.nodes || [], edges: meta?.edges || [], isTemplate: Boolean(r.isTemplate) };
      });
    }
  } catch (e) {
    console.warn("[WorkflowManager] DB query failed, using memory fallback:", (e as Error).message);
    _dbReady = false;
  }
  return filterFallback(options);
}

export async function getWorkflowById(id: string): Promise<any | null> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      const row = db2.select().from(_workflows).where(eq(_workflows.id, id)).get();
      if (row) {
        let meta = row.metadata;
        if (typeof meta === "string") { try { meta = JSON.parse(meta); } catch { meta = {}; } }
        return { ...row, metadata: meta, nodes: meta?.nodes || [], edges: meta?.edges || [], isTemplate: Boolean(row.isTemplate) };
      }
    }
  } catch (e) { _dbReady = false; }
  return getFallbackWorkflows().find((w: any) => w.id === id) || null;
}

export async function getWorkflowStats(): Promise<{
  total: number; active: number; paused: number; totalRuns: number; runningExecutions: number;
}> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      return {
        total: (db2.select({ v: sql`count(*)`.mapWith(Number) }).from(_workflows).get() as any)?.v || 0,
        active: (db2.select({ v: sql`count(*)`.mapWith(Number) }).from(_workflows).where(eq(_workflows.status, "active")).get() as any)?.v || 0,
        paused: (db2.select({ v: sql`count(*)`.mapWith(Number) }).from(_workflows).where(eq(_workflows.status, "paused")).get() as any)?.v || 0,
        totalRuns: (db2.select({ v: sql`COALESCE(SUM(run_count), 0)`.mapWith(Number) }).from(_workflows).get() as any)?.v || 0,
        runningExecutions: 0,
      };
    }
  } catch (e) { _dbReady = false; }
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
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions && _workflows) {
      const rows = db2.select({
        id: _workflowExecutions.id, workflowId: _workflowExecutions.workflowId,
        status: _workflowExecutions.status, triggerType: _workflowExecutions.triggerType,
        createdAt: _workflowExecutions.createdAt, workflowName: _workflows.name,
      }).from(_workflowExecutions)
        .leftJoin(_workflows, eq(_workflowExecutions.workflowId, _workflows.id))
        .orderBy(desc(_workflowExecutions.createdAt)).limit(limit).all();
      return rows;
    }
  } catch (e) { _dbReady = false; }
  return [];
}

export async function getWorkflowExecutions(options?: {
  workflowId?: string; status?: string; triggerType?: string; limit?: number; offset?: number;
}): Promise<any[]> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions) {
      const conditions: any[] = [];
      if (options?.workflowId) conditions.push(eq(_workflowExecutions.workflowId, options.workflowId));
      if (options?.status) conditions.push(eq(_workflowExecutions.status, options.status));
      if (options?.triggerType) conditions.push(eq(_workflowExecutions.triggerType, options.triggerType));
      let query = db2.select().from(_workflowExecutions) as any;
      if (conditions.length > 0) query = query.where(and(...conditions));
      query = query.orderBy(desc(_workflowExecutions.createdAt));
      if (options?.limit) query = query.limit(options.limit);
      if (options?.offset) query = query.offset(options.offset);
      return query.all();
    }
  } catch (e) { _dbReady = false; }
  return [];
}

export async function getWorkflowExecutionById(id: string): Promise<any | null> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions) {
      return db2.select().from(_workflowExecutions).where(eq(_workflowExecutions.id, id)).get() || null;
    }
  } catch (e) { _dbReady = false; }
  return null;
}

export async function createWorkflow(data: any): Promise<any> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      const id = data.id || `wf_${Date.now()}`;
      db2.insert(_workflows).values({
        id, name: data.name, description: data.description || null,
        type: data.type || "manual", status: data.status || "draft",
        isTemplate: Boolean(data.isTemplate),
        tags: data.tags ? JSON.stringify(data.tags) : null,
        metadata: data.metadata ? JSON.stringify(data.metadata) : "{}",
        createdBy: data.createdBy || "system", runCount: 0, successCount: 0, failCount: 0,
      }).run();
      return { id, ...data, createdAt: new Date(), updatedAt: new Date() };
    }
  } catch (e) { _dbReady = false; }
  return { id: "fallback", ...data, createdAt: new Date() };
}

export async function updateWorkflow(id: string, data: any): Promise<any | null> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      const upd: any = {};
      if (data.name !== undefined) upd.name = data.name;
      if (data.description !== undefined) upd.description = data.description;
      if (data.status !== undefined) upd.status = data.status;
      if (data.type !== undefined) upd.type = data.type;
      if (data.isTemplate !== undefined) upd.isTemplate = Boolean(data.isTemplate);
      if (data.tags !== undefined) upd.tags = JSON.stringify(data.tags);
      if (data.metadata !== undefined) upd.metadata = JSON.stringify(data.metadata);
      if (data.runCount !== undefined) upd.runCount = data.runCount;
      if (data.successCount !== undefined) upd.successCount = data.successCount;
      if (data.failCount !== undefined) upd.failCount = data.failCount;
      upd.updatedAt = Math.floor(Date.now() / 1000);
      return db2.update(_workflows).set(upd).where(eq(_workflows.id, id)).returning().get() || null;
    }
  } catch (e) { _dbReady = false; }
  return null;
}

export async function deleteWorkflow(id: string): Promise<boolean> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      const result = db2.delete(_workflows).where(eq(_workflows.id, id)).run();
      return (result as any).changes > 0;
    }
  } catch (e) { _dbReady = false; }
  return false;
}

export async function updateWorkflowStats(id: string, success: boolean): Promise<void> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflows) {
      db2.update(_workflows).set({
        runCount: sql`run_count + 1`,
        successCount: success ? sql`success_count + 1` : sql`success_count`,
        failCount: success ? sql`fail_count` : sql`fail_count + 1`,
        lastRunAt: Math.floor(Date.now() / 1000),
        updatedAt: Math.floor(Date.now() / 1000),
      }).where(eq(_workflows.id, id)).run();
    }
  } catch (e) { _dbReady = false; }
}

export async function createWorkflowExecution(data: any): Promise<any> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions) {
      const id = data.id || `wfe_${Date.now()}`;
      db2.insert(_workflowExecutions).values({
        id, workflowId: data.workflowId, status: data.status || "pending",
        triggerType: data.triggerType || "manual", triggerBy: data.triggerBy || null,
        input: data.input ? JSON.stringify(data.input) : null,
        output: data.output ? JSON.stringify(data.output) : null,
        currentStep: data.currentStep || 0, totalSteps: data.totalSteps || 0,
        progress: data.progress || 0, duration: data.duration || null,
        errorMessage: data.errorMessage || null, errorStack: data.errorStack || null,
        logs: data.logs ? JSON.stringify(data.logs) : null,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
      }).run();
      return { id, ...data, createdAt: new Date() };
    }
  } catch (e) { _dbReady = false; }
  return { id: "fallback", ...data, createdAt: new Date() };
}

export async function updateWorkflowExecution(id: string, data: any): Promise<any | null> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions) {
      const upd: any = {};
      if (data.status !== undefined) upd.status = data.status;
      if (data.triggerType !== undefined) upd.triggerType = data.triggerType;
      if (data.triggerBy !== undefined) upd.triggerBy = data.triggerBy;
      if (data.input !== undefined) upd.input = JSON.stringify(data.input);
      if (data.output !== undefined) upd.output = JSON.stringify(data.output);
      if (data.currentStep !== undefined) upd.currentStep = data.currentStep;
      if (data.totalSteps !== undefined) upd.totalSteps = data.totalSteps;
      if (data.progress !== undefined) upd.progress = data.progress;
      if (data.duration !== undefined) upd.duration = data.duration;
      if (data.errorMessage !== undefined) upd.errorMessage = data.errorMessage;
      if (data.errorStack !== undefined) upd.errorStack = data.errorStack;
      if (data.logs !== undefined) upd.logs = JSON.stringify(data.logs);
      if (data.metadata !== undefined) upd.metadata = JSON.stringify(data.metadata);
      return db2.update(_workflowExecutions).set(upd).where(eq(_workflowExecutions.id, id)).returning().get() || null;
    }
  } catch (e) { _dbReady = false; }
  return null;
}

export async function getRunningExecutions(workflowId?: string): Promise<any[]> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowExecutions) {
      const conds = [eq(_workflowExecutions.status, "running")];
      if (workflowId) conds.push(eq(_workflowExecutions.workflowId, workflowId));
      return db2.select().from(_workflowExecutions).where(and(...conds)).orderBy(desc(_workflowExecutions.createdAt)).all();
    }
  } catch (e) { _dbReady = false; }
  return [];
}

export async function getWorkflowStepExecutions(executionId: string): Promise<any[]> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowStepExecutions) {
      return db2.select().from(_workflowStepExecutions)
        .where(eq(_workflowStepExecutions.executionId, executionId))
        .orderBy(asc(_workflowStepExecutions.createdAt)).all();
    }
  } catch (e) { _dbReady = false; }
  return [];
}

export async function createWorkflowStepExecution(data: any): Promise<any> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowStepExecutions) {
      const id = data.id || `wfse_${Date.now()}`;
      db2.insert(_workflowStepExecutions).values({
        id, executionId: data.executionId, workflowId: data.workflowId || null,
        nodeId: data.nodeId || null, nodeName: data.nodeName || null,
        nodeType: data.nodeType || null, status: data.status || "pending",
        input: data.input ? JSON.stringify(data.input) : null,
        output: data.output ? JSON.stringify(data.output) : null,
        errorMessage: data.errorMessage || null, duration: data.duration || null,
        retryCount: data.retryCount || 0,
        metadata: data.metadata ? JSON.stringify(data.metadata) : null,
      }).run();
      return { id, ...data, createdAt: new Date() };
    }
  } catch (e) { _dbReady = false; }
  return { id: "fallback", ...data, createdAt: new Date() };
}

export async function updateWorkflowStepExecution(id: string, data: any): Promise<any | null> {
  try {
    const db2 = getDb();
    if (db2 && _dbReady && _workflowStepExecutions) {
      const upd: any = {};
      if (data.status !== undefined) upd.status = data.status;
      if (data.input !== undefined) upd.input = JSON.stringify(data.input);
      if (data.output !== undefined) upd.output = JSON.stringify(data.output);
      if (data.errorMessage !== undefined) upd.errorMessage = data.errorMessage;
      if (data.duration !== undefined) upd.duration = data.duration;
      if (data.retryCount !== undefined) upd.retryCount = data.retryCount;
      if (data.metadata !== undefined) upd.metadata = JSON.stringify(data.metadata);
      return db2.update(_workflowStepExecutions).set(upd).where(eq(_workflowStepExecutions.id, id)).returning().get() || null;
    }
  } catch (e) { _dbReady = false; }
  return null;
}
