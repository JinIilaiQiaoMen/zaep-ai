/**
 * MCP 写工具幂等去重表（PostgreSQL 专用表持久化）
 *
 * 幂等键 = hash(server + tool + 规范化参数)。同一业务意图重复提交时，
 * 只有第一次真正执行，后续直接返回首次结果，避免「重复发货 / 重复采购单」。
 *
 * 状态机：
 *   pending  --(执行成功)-->  succeeded（缓存结果，重放直接命中）
 *   pending  --(执行失败)-->  failed   （释放占用，允许重试）
 *
 * 存储：PostgreSQL mcp_idempotency 表（迁移 0002_mcp_persistence.sql），
 * key 为唯一主键，占用通过 INSERT ... ON CONFLICT 原子完成，保证并发只生效一次。
 * 幂等属安全状态，禁止写入 app_state_records 白名单；查询/写入失败一律抛错。
 */

import { createHash, randomBytes } from "node:crypto";

import { getMcpPool } from "./pg";

export type IdempotencyStatus = "pending" | "succeeded" | "failed";

export interface IdempotencyRecord {
  id: string;
  key: string;
  server: string;
  tool: string;
  status: IdempotencyStatus;
  /** 成功时的结果快照（JSON 可序列化） */
  result?: unknown;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReserveResult {
  /** true 表示本次成功占用，调用方应真正执行 */
  reserved: boolean;
  /** 已存在的记录（重复提交时返回，用于回放结果） */
  existing?: IdempotencyRecord;
}

interface IdempotencyRow {
  id: string;
  key: string;
  server: string;
  tool: string;
  status: string;
  result: unknown;
  error: string | null;
  created_at: Date;
  updated_at: Date;
}

/** 规范化参数：对对象键排序，保证同语义参数得到同一 hash */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return entries.map(([k, v]) => [k, canonicalize(v)]);
  }
  return value;
}

/** 构造幂等键：默认对 server+tool+参数取 sha256 */
export function buildIdempotencyKey(
  server: string,
  tool: string,
  args: unknown,
): string {
  const payload = JSON.stringify({ server, tool, args: canonicalize(args ?? {}) });
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${randomBytes(4).toString("hex")}`;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toRecord(row: IdempotencyRow): IdempotencyRecord {
  const record: IdempotencyRecord = {
    id: row.id,
    key: row.key,
    server: row.server,
    tool: row.tool,
    status: row.status as IdempotencyStatus,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
  if (row.result !== null && row.result !== undefined) record.result = row.result;
  if (row.error) record.error = row.error;
  return record;
}

/**
 * 占用幂等键（原子）：
 * - 无记录 → 插入 pending，占用成功，调用方执行；
 * - 已成功 / 执行中（pending）→ 返回已存在记录，拒绝重复执行；
 * - 上次失败（failed）→ 原子重置为 pending，允许重试。
 *
 * 并发语义：key 为主键，INSERT ... ON CONFLICT DO UPDATE ... WHERE status='failed'
 * 只会有一方命中（返回行即占用成功），其余方随后读取到 pending/succeeded。
 */
export async function reserveIdempotencyKey(
  key: string,
  meta: { server: string; tool: string },
): Promise<ReserveResult> {
  const pool = await getMcpPool();

  const reserved = await pool.query<IdempotencyRow>(
    `INSERT INTO mcp_idempotency (id, key, server, tool, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'pending', now(), now())
     ON CONFLICT (key) DO UPDATE
       SET status = 'pending', result = NULL, error = NULL, updated_at = now()
       WHERE mcp_idempotency.status = 'failed'
     RETURNING *`,
    [makeId("idem"), key, meta.server, meta.tool],
  );

  if (reserved.rows[0]) {
    return { reserved: true };
  }

  const existing = await pool.query<IdempotencyRow>(
    "SELECT * FROM mcp_idempotency WHERE key = $1",
    [key],
  );
  if (!existing.rows[0]) {
    throw new Error(`幂等键占用失败：key=${key} 未插入且未查询到既有记录`);
  }
  return { reserved: false, existing: toRecord(existing.rows[0]) };
}

/** 标记执行成功并缓存结果 */
export async function completeIdempotencyKey(key: string, result: unknown): Promise<void> {
  const pool = await getMcpPool();
  await pool.query(
    `UPDATE mcp_idempotency
        SET status = 'succeeded', result = $2::jsonb, error = NULL, updated_at = now()
      WHERE key = $1`,
    [key, result === undefined ? null : JSON.stringify(result)],
  );
}

/** 标记执行失败并释放占用，允许后续重试 */
export async function failIdempotencyKey(key: string, error: string): Promise<void> {
  const pool = await getMcpPool();
  await pool.query(
    `UPDATE mcp_idempotency
        SET status = 'failed', error = $2, updated_at = now()
      WHERE key = $1`,
    [key, error],
  );
}

/** 查询幂等记录（供运维排查）；不存在返回 undefined */
export async function findIdempotencyRecord(key: string): Promise<IdempotencyRecord | undefined> {
  const pool = await getMcpPool();
  const result = await pool.query<IdempotencyRow>(
    "SELECT * FROM mcp_idempotency WHERE key = $1",
    [key],
  );
  return result.rows[0] ? toRecord(result.rows[0]) : undefined;
}

/** 测试辅助：清空去重表 */
export async function clearIdempotencyStore(): Promise<void> {
  const pool = await getMcpPool();
  await pool.query("DELETE FROM mcp_idempotency");
}
