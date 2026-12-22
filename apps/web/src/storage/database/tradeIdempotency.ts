/**
 * 交易闭环统一幂等去重（PostgreSQL 版）
 *
 * 覆盖订单 / 库存 / 资金三类写操作。本表与业务写入**同一事务**：
 * 只要业务行回滚，占用记录一并回滚，不会出现"幂等键已占用但业务没落库"的悬空状态。
 *
 * 状态机：
 *   pending --成功--> succeeded（缓存结果，重放直接命中）
 *   pending --失败--> failed   （允许重试）
 *
 * 并发正确性：占用使用 `INSERT ... ON CONFLICT (key) DO NOTHING`，
 * 同一键的并发事务中只有一个能拿到行，其余在冲突处等待首个事务提交/回滚后
 * 再判定为「已占用」（重放）或「可重试」。
 */

import { createHash } from 'node:crypto';

import type { Pool, PoolClient } from 'pg';

export type TradeIdempotencyScope = 'order' | 'inventory' | 'finance' | 'purchase' | 'shipment';
export type TradeIdempotencyStatus = 'pending' | 'succeeded' | 'failed';

/** 事务内可用的最小查询接口（PoolClient 或 Pool 均满足） */
export type SqlExecutor = Pool | PoolClient;

export interface TradeIdempotencyRecord {
  key: string;
  scope: string;
  refType: string;
  refId: string;
  status: TradeIdempotencyStatus;
  result?: unknown;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReserveTradeKeyInput {
  key: string;
  scope: TradeIdempotencyScope;
  refType?: string;
  refId?: string;
}

export interface ReserveTradeKeyResult {
  /** true 表示本次占用成功，调用方应真正执行业务写入 */
  reserved: boolean;
  existing?: TradeIdempotencyRecord;
}

/**
 * 由业务要素拼幂等键。空值片段会被跳过，避免 `undefined` 与 `''` 产生不同 hash。
 * 例：buildTradeIdempotencyKey('order', channel, shopId, channelOrderNo)
 */
export function buildTradeIdempotencyKey(...parts: Array<string | number | null | undefined>): string {
  const payload = parts
    .filter((p) => p !== null && p !== undefined && String(p).trim() !== '')
    .map((p) => String(p).trim())
    .join('|');
  return createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

function toIso(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function rowToRecord(row: Record<string, any>): TradeIdempotencyRecord {
  return {
    key: row.key,
    scope: row.scope,
    refType: row.ref_type ?? '',
    refId: row.ref_id ?? '',
    status: row.status as TradeIdempotencyStatus,
    result: row.result ?? undefined,
    error: row.error ?? undefined,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function getTradeKey(db: SqlExecutor, key: string): Promise<TradeIdempotencyRecord | undefined> {
  const result = await db.query('SELECT * FROM trade_idempotency WHERE key = $1', [key]);
  const row = result.rows[0];
  return row ? rowToRecord(row as Record<string, any>) : undefined;
}

/**
 * 占用幂等键（必须在业务事务内调用，保证与业务写入同生共死）。
 * - 无记录 / 上次失败 → 占用成功
 * - 已成功 / 执行中   → 返回已存在记录（调用方据此回放或拒绝）
 */
export async function reserveTradeKey(
  db: SqlExecutor,
  input: ReserveTradeKeyInput,
): Promise<ReserveTradeKeyResult> {
  const inserted = await db.query(
    `INSERT INTO trade_idempotency (key, scope, ref_type, ref_id, status, result, error, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'pending', NULL, NULL, now(), now())
     ON CONFLICT (key) DO NOTHING
     RETURNING key`,
    [input.key, input.scope, input.refType ?? '', input.refId ?? ''],
  );

  if ((inserted.rowCount ?? 0) > 0) {
    return { reserved: true };
  }

  const existing = await getTradeKey(db, input.key);
  if (existing && existing.status === 'failed') {
    await db.query(
      `UPDATE trade_idempotency
       SET scope = $1, ref_type = $2, ref_id = $3, status = 'pending', result = NULL, error = NULL, updated_at = now()
       WHERE key = $4`,
      [input.scope, input.refType ?? '', input.refId ?? '', input.key],
    );
    return { reserved: true };
  }

  return { reserved: false, existing };
}

/** 标记成功并缓存重放结果（JSONB 直接接收对象，避免字符串二次编码） */
export async function completeTradeKey(db: SqlExecutor, key: string, result: unknown): Promise<void> {
  await db.query(
    `UPDATE trade_idempotency SET status = 'succeeded', result = $1, error = NULL, updated_at = now() WHERE key = $2`,
    [result ?? null, key],
  );
}

/** 标记失败（允许后续重试） */
export async function failTradeKey(db: SqlExecutor, key: string, error: string): Promise<void> {
  await db.query(
    `UPDATE trade_idempotency SET status = 'failed', error = $1, updated_at = now() WHERE key = $2`,
    [error, key],
  );
}
