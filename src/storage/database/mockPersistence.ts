/**
 * Mock 数据持久化层 - 直接使用 better-sqlite3 同步操作 SQLite
 *
 * 设计目的：让 mockManager 的内存数据持久化到 data/zaep.db，避免服务器重启丢失。
 * 独立于 db-client.ts（该层已创建 agents/tasks/knowledge_bases 表但列名不一致）。
 *
 * 使用 mock_ 前缀的独立表名，避免与 db-client.ts 创建的表冲突。
 * 字段映射：SQLite 表使用 snake_case（is_active），内存对象使用 camelCase（isActive）。
 * JSON 字段（capabilities/metadata）在写入前 JSON.stringify，读取后 JSON.parse。
 * Boolean 字段在 SQLite 中存储为 INTEGER 0/1。
 * Date 字段在 SQLite 中存储为 ISO 字符串。
 */

import path from "path";
import { createLogger } from "@/lib/logger";

const logger = createLogger("mockPersistence");

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "zaep.db");

let dbInstance: any = null;

function getDb(): any {
  if (dbInstance) return dbInstance;
  try {
    // 用 require 避免 Turbopack 对原生模块 ESM 导入的处理问题
    const Database = require("better-sqlite3");
    const fs = require("fs");
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    dbInstance = new Database(DB_PATH);
    // Vercel /tmp 环境禁用 WAL，避免无状态文件系统问题
    if (!DB_PATH.startsWith('/tmp')) {
      try { dbInstance.pragma("journal_mode = WAL"); } catch {}
    }
    try {
      ensureTables(dbInstance);
    } catch (tableErr: any) {
      logger.error(`ensureTables 失败: ${tableErr?.message || tableErr}`);
    }
    logger.info(`SQLite 持久化已连接: ${DB_PATH}`);
    return dbInstance;
  } catch (e: any) {
    logger.error(`SQLite 连接失败 [${DB_PATH}]: ${e?.message || String(e)} | code=${e?.code || ""}`);
    return new Proxy({}, {
      get: (_t, prop) => {
        if (prop === "prepare") return () => ({ all: () => [], run: () => ({}), get: () => null });
        if (prop === "exec") return () => {};
        if (prop === "pragma") return () => null;
        return () => null;
      },
    });
  }
}

function ensureTables(db: any) {
  // 使用 mock_ 前缀避免与 db-client.ts 的表冲突
  db.exec(`
    CREATE TABLE IF NOT EXISTS mock_agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      department TEXT,
      parent_id TEXT,
      description TEXT,
      system_prompt TEXT,
      capabilities TEXT,
      knowledge_base_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mock_agents_parent_id ON mock_agents(parent_id);
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS mock_tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      assigned_agent_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      priority TEXT NOT NULL DEFAULT 'medium',
      created_by TEXT NOT NULL,
      metadata TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mock_tasks_status ON mock_tasks(status);
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS mock_knowledge_bases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'individual',
      agent_id TEXT,
      description TEXT,
      document_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      modified_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mock_kb_agent_id ON mock_knowledge_bases(agent_id);
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS mock_agent_api_configs (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'REST',
      url TEXT NOT NULL,
      method TEXT NOT NULL DEFAULT 'GET',
      headers TEXT,
      query_params TEXT,
      body_template TEXT,
      auth_type TEXT,
      auth_config TEXT,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      timeout INTEGER NOT NULL DEFAULT 30000,
      retry_count INTEGER NOT NULL DEFAULT 0,
      rate_limit INTEGER NOT NULL DEFAULT 60,
      metadata TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_mock_api_configs_agent_id ON mock_agent_api_configs(agent_id);
  `);
}

// ============ 工具函数 ============

function safeJsonParse(s: any, fallback: any) {
  if (s == null) return fallback;
  if (typeof s !== "string") return s;
  try {
    return JSON.parse(s);
  } catch {
    return fallback;
  }
}

function dateToIso(d: any): string | null {
  if (d == null) return null;
  if (d instanceof Date) return d.toISOString();
  if (typeof d === "string") return d;
  return null;
}

function isoToDate(s: any): Date | null {
  if (s == null) return null;
  if (typeof s === "string") {
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

// ============ Agents 持久化 ============

export function saveAgent(agent: any): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO mock_agents
      (id, name, role, department, parent_id, description, system_prompt, capabilities, knowledge_base_id, is_active, created_at, updated_at)
      VALUES (@id, @name, @role, @department, @parent_id, @description, @system_prompt, @capabilities, @knowledge_base_id, @is_active, @created_at, @updated_at)
    `);
    stmt.run({
      id: agent.id,
      name: agent.name || "",
      role: agent.role || "",
      department: agent.department ?? null,
      parent_id: agent.parentId ?? null,
      description: agent.description ?? null,
      system_prompt: agent.systemPrompt ?? null,
      capabilities: agent.capabilities != null ? JSON.stringify(agent.capabilities) : null,
      knowledge_base_id: agent.knowledgeBaseId ?? null,
      is_active: agent.isActive === false ? 0 : 1,
      created_at: dateToIso(agent.createdAt) || new Date().toISOString(),
      updated_at: dateToIso(agent.updatedAt) || new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error(`saveAgent 失败 [id=${agent?.id}]: ${e?.message || e}`);
  }
}

export function deleteAgent(id: string): void {
  try {
    const db = getDb();
    db.prepare("DELETE FROM mock_agents WHERE id = ?").run(id);
  } catch (e: any) {
    logger.error(`deleteAgent 失败 [id=${id}]: ${e?.message || e}`);
  }
}

export function loadAgents(): any[] {
  try {
    const db = getDb();
    const rows = db.prepare("SELECT * FROM mock_agents ORDER BY created_at ASC").all() as any[];
    return rows.map(rowToAgent);
  } catch (e: any) {
    logger.error(`loadAgents 失败: ${e?.message || e}`);
    return [];
  }
}

function rowToAgent(r: any): any {
  return {
    id: r.id,
    name: r.name,
    role: r.role,
    department: r.department,
    parentId: r.parent_id,
    description: r.description,
    systemPrompt: r.system_prompt,
    capabilities: safeJsonParse(r.capabilities, []),
    knowledgeBaseId: r.knowledge_base_id,
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ============ Tasks 持久化 ============

export function saveTask(task: any): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO mock_tasks
      (id, title, description, assigned_agent_id, status, priority, created_by, metadata, completed_at, created_at, updated_at)
      VALUES (@id, @title, @description, @assigned_agent_id, @status, @priority, @created_by, @metadata, @completed_at, @created_at, @updated_at)
    `);
    stmt.run({
      id: task.id,
      title: task.title || "",
      description: task.description ?? null,
      assigned_agent_id: task.assignedAgentId ?? null,
      status: task.status || "pending",
      priority: task.priority || "medium",
      created_by: task.createdBy || "user",
      metadata: task.metadata != null ? JSON.stringify(task.metadata) : null,
      completed_at: dateToIso(task.completedAt),
      created_at: dateToIso(task.createdAt) || new Date().toISOString(),
      updated_at: dateToIso(task.updatedAt),
    });
  } catch (e: any) {
    logger.error(`saveTask 失败 [id=${task?.id}]: ${e?.message || e}`);
  }
}

export function deleteTask(id: string): void {
  try {
    const db = getDb();
    db.prepare("DELETE FROM mock_tasks WHERE id = ?").run(id);
  } catch (e: any) {
    logger.error(`deleteTask 失败 [id=${id}]: ${e?.message || e}`);
  }
}

export function loadTasks(): any[] {
  try {
    const db = getDb();
    const rows = db.prepare("SELECT * FROM mock_tasks ORDER BY created_at ASC").all() as any[];
    return rows.map(rowToTask);
  } catch (e: any) {
    logger.error(`loadTasks 失败: ${e?.message || e}`);
    return [];
  }
}

function rowToTask(r: any): any {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    assignedAgentId: r.assigned_agent_id,
    status: r.status,
    priority: r.priority,
    createdBy: r.created_by,
    metadata: safeJsonParse(r.metadata, {}),
    completedAt: isoToDate(r.completed_at),
    createdAt: isoToDate(r.created_at) || new Date(),
    updatedAt: isoToDate(r.updated_at),
  };
}

// ============ Knowledge Bases 持久化 ============

export function saveKnowledgeBase(kb: any): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO mock_knowledge_bases
      (id, name, type, agent_id, description, document_count, is_active, modified_by, created_at, updated_at)
      VALUES (@id, @name, @type, @agent_id, @description, @document_count, @is_active, @modified_by, @created_at, @updated_at)
    `);
    stmt.run({
      id: kb.id,
      name: kb.name || "",
      type: kb.type || "individual",
      agent_id: kb.agentId ?? null,
      description: kb.description ?? null,
      document_count: kb.documentCount ?? 0,
      is_active: kb.isActive === false ? 0 : 1,
      modified_by: kb.modifiedBy ?? null,
      created_at: dateToIso(kb.createdAt) || new Date().toISOString(),
      updated_at: dateToIso(kb.updatedAt),
    });
  } catch (e: any) {
    logger.error(`saveKnowledgeBase 失败 [id=${kb?.id}]: ${e?.message || e}`);
  }
}

export function deleteKnowledgeBase(id: string): void {
  try {
    const db = getDb();
    db.prepare("DELETE FROM mock_knowledge_bases WHERE id = ?").run(id);
  } catch (e: any) {
    logger.error(`deleteKnowledgeBase 失败 [id=${id}]: ${e?.message || e}`);
  }
}

export function loadKnowledgeBases(): any[] {
  try {
    const db = getDb();
    const rows = db.prepare("SELECT * FROM mock_knowledge_bases ORDER BY created_at ASC").all() as any[];
    return rows.map(rowToKb);
  } catch (e: any) {
    logger.error(`loadKnowledgeBases 失败: ${e?.message || e}`);
    return [];
  }
}

function rowToKb(r: any): any {
  return {
    id: r.id,
    name: r.name,
    type: r.type,
    agentId: r.agent_id,
    description: r.description,
    documentCount: r.document_count ?? 0,
    isActive: r.is_active === 1,
    modifiedBy: r.modified_by,
    createdAt: isoToDate(r.created_at) || new Date(),
    updatedAt: isoToDate(r.updated_at),
  };
}

// ============ Agent API Configs 持久化 ============

export function saveAgentApiConfig(config: any): void {
  try {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO mock_agent_api_configs
      (id, agent_id, name, type, url, method, headers, query_params, body_template, auth_type, auth_config, description, is_active, timeout, retry_count, rate_limit, metadata, created_at, updated_at)
      VALUES (@id, @agent_id, @name, @type, @url, @method, @headers, @query_params, @body_template, @auth_type, @auth_config, @description, @is_active, @timeout, @retry_count, @rate_limit, @metadata, @created_at, @updated_at)
    `);
    stmt.run({
      id: config.id,
      agent_id: config.agentId,
      name: config.name || "",
      type: config.type || "REST",
      url: config.url || "",
      method: config.method || "GET",
      headers: config.headers != null ? JSON.stringify(config.headers) : null,
      query_params: config.queryParams != null ? JSON.stringify(config.queryParams) : null,
      body_template: config.bodyTemplate ?? null,
      auth_type: config.authType ?? null,
      auth_config: config.authConfig != null ? JSON.stringify(config.authConfig) : null,
      description: config.description ?? null,
      is_active: config.isActive === false ? 0 : 1,
      timeout: config.timeout ?? 30000,
      retry_count: config.retryCount ?? 0,
      rate_limit: config.rateLimit ?? 60,
      metadata: config.metadata != null ? JSON.stringify(config.metadata) : null,
      created_at: dateToIso(config.createdAt) || new Date().toISOString(),
      updated_at: dateToIso(config.updatedAt),
    });
  } catch (e: any) {
    logger.error(`saveAgentApiConfig 失败 [id=${config?.id}]: ${e?.message || e}`);
  }
}

export function deleteAgentApiConfig(id: string): void {
  try {
    const db = getDb();
    db.prepare("DELETE FROM mock_agent_api_configs WHERE id = ?").run(id);
  } catch (e: any) {
    logger.error(`deleteAgentApiConfig 失败 [id=${id}]: ${e?.message || e}`);
  }
}

export function loadAgentApiConfigs(agentId: string): any[] {
  try {
    const db = getDb();
    const rows = db.prepare("SELECT * FROM mock_agent_api_configs WHERE agent_id = ? ORDER BY created_at DESC").all(agentId) as any[];
    return rows.map(rowToApiConfig);
  } catch (e: any) {
    logger.error(`loadAgentApiConfigs 失败 [agentId=${agentId}]: ${e?.message || e}`);
    return [];
  }
}

function rowToApiConfig(r: any): any {
  return {
    id: r.id,
    agentId: r.agent_id,
    name: r.name,
    type: r.type,
    url: r.url,
    method: r.method,
    headers: safeJsonParse(r.headers, null),
    queryParams: safeJsonParse(r.query_params, null),
    bodyTemplate: r.body_template,
    authType: r.auth_type,
    authConfig: safeJsonParse(r.auth_config, null),
    description: r.description,
    isActive: r.is_active === 1,
    timeout: r.timeout,
    retryCount: r.retry_count,
    rateLimit: r.rate_limit,
    metadata: safeJsonParse(r.metadata, null),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ============ 初始化加载 ============

export function loadAllFromDb(): { agents: any[]; tasks: any[]; knowledgeBases: any[] } {
  return {
    agents: loadAgents(),
    tasks: loadTasks(),
    knowledgeBases: loadKnowledgeBases(),
  };
}
