/**
 * 交易域库存记账共用件（异步 PostgreSQL，必须在调用方 withTransaction 内使用）
 *
 * 订单 / 采购 / 履约三个数据管理器都要在「业务单据状态迁移」的同一事务里
 * 写库存流水。把这段逻辑收敛到一处，避免三份实现出现方向或幂等口径漂移。
 *
 * 铁律：
 *   1. 本函数必须传入 withTransaction 的事务 client，业务回滚时流水与
 *      幂等占用一并回滚，不会留下悬空占用。
 *   2. 复用 ledger-core 的 planEntries 决定变动方向，持久层不自行推断正负。
 *   3. 幂等键即 groupId，同一业务动作重复提交只记一次账；同键不同请求体
 *      直接 409 冲突，不做静默覆盖。
 *
 * 说明：本文件同时承载交易域共用的 PostgreSQL 查询/数值工具函数，
 * 以免为小工具新增文件（当前任务的授权写入范围只覆盖既有文件）。
 */

import type { Pool, PoolClient } from 'pg';

import { AppError } from '@/lib/api-utils';
import { planEntries, roundQty, type MovementType } from '@/lib/inventory/ledger-core';
import { buildTradeIdempotencyKey, completeTradeKey, reserveTradeKey } from './tradeIdempotency';

/** 事务内可用的最小查询接口（PoolClient 或 Pool 均满足） */
export type Queryable = Pool | PoolClient;

export interface ApplyMovementParams {
  movementType: MovementType;
  sku: string;
  warehouseId: string;
  quantity: number;
  unitCost?: number;
  batchNo?: string;
  refType: string;
  refId: string;
  operator?: string;
  note?: string;
  productId?: string | null;
  occurredAt?: string;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// ============================================================
// PostgreSQL 通用工具（numeric / timestamptz / 参数化查询）
// ============================================================

/**
 * 权威数量/金额一律以 numeric(20,6) 字符串写入。
 * 用 toFixed(6) 前先归一到 6 位小数，避免 JS 浮点尾差污染数据库。
 */
export function toNumeric(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number(value) : Number(value ?? 0);
  if (!Number.isFinite(n)) return '0.000000';
  return (Math.round(n * 1_000_000) / 1_000_000).toFixed(6);
}

/** 读取 numeric 列：pg 返回字符串，这里统一转 number（仅用于对外 API 数值） */
export function fromNumeric(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** timestamptz → ISO 字符串（保留对外响应契约） */
export function timestampToIso(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

export function timestampToIsoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return timestampToIso(value);
}

export async function queryRows<T extends Record<string, any>>(
  db: Queryable,
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await db.query(text, params as any[]);
  return result.rows as T[];
}

export async function queryOne<T extends Record<string, any>>(
  db: Queryable,
  text: string,
  params: unknown[] = [],
): Promise<T | undefined> {
  const rows = await queryRows<T>(db, text, params);
  return rows[0];
}

export async function execute(db: Queryable, text: string, params: unknown[] = []): Promise<number> {
  const result = await db.query(text, params as any[]);
  return result.rowCount ?? 0;
}

/**
 * 在当前事务内写入一组库存流水。
 * 返回 applied=false 表示命中幂等键、本次未重复记账。
 */
export async function applyInventoryMovement(
  db: Queryable,
  params: ApplyMovementParams,
): Promise<{ applied: boolean }> {
  const planned = planEntries({
    movementType: params.movementType,
    sku: params.sku,
    warehouseId: params.warehouseId,
    quantity: params.quantity,
    unitCost: params.unitCost ?? 0,
    batchNo: params.batchNo,
    refType: params.refType,
    refId: params.refId,
    operator: params.operator,
    note: params.note,
    occurredAt: params.occurredAt,
  });

  const idempotencyKey = buildTradeIdempotencyKey(
    'inventory',
    params.movementType,
    params.refType,
    params.refId,
    params.sku,
    params.warehouseId,
  );

  // 请求指纹：同键不同请求体必须 409，避免「重放成功」掩盖参数被篡改
  const fingerprint = JSON.stringify({
    movementType: params.movementType,
    sku: params.sku,
    warehouseId: params.warehouseId,
    quantity: toNumeric(params.quantity),
    refType: params.refType,
    refId: params.refId,
  });

  const reservation = await reserveTradeKey(db, {
    key: idempotencyKey,
    scope: 'inventory',
    refType: params.refType,
    refId: params.refId,
  });
  if (!reservation.reserved) {
    const existingFingerprint = (reservation.existing?.result as { fingerprint?: string } | undefined)?.fingerprint;
    if (existingFingerprint && existingFingerprint !== fingerprint) {
      throw AppError.conflict('幂等键已被不同的库存变动请求占用', { key: idempotencyKey });
    }
    return { applied: false };
  }

  const groupId = idempotencyKey;
  for (const entry of planned) {
    await execute(
      db,
      `INSERT INTO inventory_ledger
        (id, group_id, sku, product_id, warehouse_id, movement_type, bucket, quantity,
         unit_cost, total_cost, batch_no, ref_type, ref_id, operator, note, occurred_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, now())`,
      [
        generateId('led'),
        groupId,
        entry.sku,
        params.productId ?? null,
        entry.warehouseId,
        entry.movementType,
        entry.bucket,
        toNumeric(entry.quantity),
        toNumeric(entry.unitCost),
        toNumeric(entry.totalCost),
        entry.batchNo,
        entry.refType,
        entry.refId,
        entry.operator,
        entry.note,
        entry.occurredAt,
      ],
    );
  }

  await completeTradeKey(db, idempotencyKey, { groupId, entryCount: planned.length, fingerprint });
  return { applied: true };
}

/** 记账后读取余额，产出负库存告警（不阻断业务） */
export async function collectInventoryWarnings(
  db: Queryable,
  sku: string,
  warehouseId: string,
): Promise<string[]> {
  const rows = await queryRows<{ bucket: string; qty: string }>(
    db,
    `SELECT bucket, COALESCE(SUM(quantity), 0)::text AS qty
     FROM inventory_ledger WHERE sku = $1 AND warehouse_id = $2 GROUP BY bucket`,
    [sku, warehouseId],
  );

  const totals: Record<string, number> = {};
  for (const r of rows) totals[r.bucket] = (totals[r.bucket] ?? 0) + fromNumeric(r.qty);

  const onHand = roundQty(totals.on_hand ?? 0);
  const reserved = roundQty(totals.reserved ?? 0);
  const available = roundQty(onHand - reserved);
  const warnings: string[] = [];
  const eps = 1e-6;
  if (onHand < -eps) warnings.push(`${sku}@${warehouseId} 在库为负（${onHand}）`);
  if (reserved < -eps) warnings.push(`${sku}@${warehouseId} 锁定为负（${reserved}）`);
  if (available < -eps) warnings.push(`${sku}@${warehouseId} 可用量为负，存在超卖（${available}）`);
  return warnings;
}

/** 通用业务单号生成：SO / PO / SHP / RCV / STL 等 */
export function generateBusinessNumber(prefix: string): string {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${ymd}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}
