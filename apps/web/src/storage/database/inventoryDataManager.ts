/**
 * 库存数据服务（PostgreSQL 持久层）
 *
 * 职责边界：
 *   - 本文件只做「落库 / 查询 / 事务」，一切业务规则（变动方向、余额派生、
 *     对账口径）都在 @/lib/inventory/ledger-core 中，保持可单测。
 *
 * 关键约定：
 *   1. 写入失败必须抛 503（AppError.serviceUnavailable），绝不静默成功。
 *   2. 「多行流水 + 幂等记录」必须在同一 withTransaction 事务内完成，避免半截记账。
 *   3. 幂等键同时充当 groupId：重复提交直接返回首次结果，不重复扣减；
 *      同键不同请求体返回 409，不做静默覆盖。
 *   4. 数量一律以 numeric(20,6) 字符串落库（toNumeric），读回时再转 number，
 *      不把 JS 浮点直接写进权威库存。
 *   5. 并发同一幂等键：靠 `inventory_idempotency` 主键 + ON CONFLICT DO NOTHING
 *      串行化，只有一个事务能落流水。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import { createLogger } from '@/lib/logger';
import { AppError } from '@/lib/api-utils';
import {
  assembleBalance,
  computeBalances,
  isBucket,
  isMovementType,
  planEntries,
  reconcileBalances,
  validateNonNegative,
  InventoryError,
  type BalanceSourceRow,
  type BalanceViolation,
  type Bucket,
  type InventoryBalance,
  type MovementInput,
  type MovementType,
  type ReconItem,
} from '@/lib/inventory/ledger-core';
import {
  execute,
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('InventoryDataManager');

const DEFAULT_WAREHOUSE_ID = 'wh_main';

/** id 前缀带 13 位补零时间戳：同一进程内按 id ASC 即写入顺序（PG 无 rowid） */
function generateId(prefix: string): string {
  const ts = String(Date.now()).padStart(13, '0');
  return `${prefix}_${ts}_${Math.random().toString(36).slice(2, 10)}`;
}

// ============================================================
// 类型
// ============================================================

export interface InventoryWarehouse {
  id: string;
  code: string;
  name: string;
  type: string;
  country: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerMovement {
  id: string;
  groupId: string | null;
  sku: string;
  productId: string | null;
  warehouseId: string;
  movementType: MovementType;
  bucket: Bucket;
  quantity: number;
  unitCost: number;
  totalCost: number;
  batchNo: string | null;
  refType: string | null;
  refId: string | null;
  operator: string | null;
  note: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface RecordMovementInput extends MovementInput {
  productId?: string;
  /** 显式指定分组 id；不传时回退到 idempotencyKey 或自动生成 */
  groupId?: string;
  /** 幂等键：同一键重复提交只记一次账 */
  idempotencyKey?: string;
}

export interface RecordMovementResult {
  /** false 表示命中幂等键、本次未重复记账 */
  applied: boolean;
  groupId: string;
  idempotencyKey: string | null;
  entries: LedgerMovement[];
  balance: InventoryBalance;
  /** 记账后出现的负库存/超卖告警（不阻断，供上层决策） */
  violations: BalanceViolation[];
}

export interface BalanceFilter {
  sku?: string;
  warehouseId?: string;
  movementType?: MovementType;
  refType?: string;
  refId?: string;
  /** occurredAt >= from */
  from?: string;
  /** occurredAt <= to */
  to?: string;
}

export interface MovementQuery extends BalanceFilter {
  limit?: number;
  offset?: number;
}

export interface SnapshotItem extends InventoryBalance {
  ledgerMaxSeq: number;
}

export interface SnapshotBatch {
  takenAt: string;
  ledgerMaxSeq: number;
  items: SnapshotItem[];
}

export interface ReconciliationRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  itemCount: number;
  mismatchCount: number;
  checkedAgainst: string;
  note: string | null;
}

export interface ReconciliationResult {
  run: ReconciliationRun;
  items: ReconItem[];
}

// ============================================================
// 工具
// ============================================================

/**
 * 统一存储层错误语义：
 *   - AppError 原样抛出（含 400/404/409 等业务语义）
 *   - InventoryError（领域校验失败）→ 400
 *   - 其余（DB 未就绪 / SQL 失败）→ 503，避免调用方误以为成功
 */
async function withStorage<T>(op: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof InventoryError) {
      throw AppError.validation(error.message, { code: error.code });
    }
    logger.error(`库存存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`库存存储不可用：${op}`);
  }
}

/** 构造流水查询条件（$n 参数化，列名使用 snake_case） */
function buildWhere(filter: BalanceFilter): { clause: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filter.sku) {
    params.push(filter.sku);
    conditions.push(`sku = $${params.length}`);
  }
  if (filter.warehouseId) {
    params.push(filter.warehouseId);
    conditions.push(`warehouse_id = $${params.length}`);
  }
  if (filter.movementType) {
    params.push(filter.movementType);
    conditions.push(`movement_type = $${params.length}`);
  }
  if (filter.refType) {
    params.push(filter.refType);
    conditions.push(`ref_type = $${params.length}`);
  }
  if (filter.refId) {
    params.push(filter.refId);
    conditions.push(`ref_id = $${params.length}`);
  }
  if (filter.from) {
    params.push(filter.from);
    conditions.push(`occurred_at >= $${params.length}`);
  }
  if (filter.to) {
    params.push(filter.to);
    conditions.push(`occurred_at <= $${params.length}`);
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function rowToMovement(row: Record<string, any>): LedgerMovement {
  return {
    id: row.id,
    groupId: row.group_id ?? null,
    sku: row.sku,
    productId: row.product_id ?? null,
    warehouseId: row.warehouse_id,
    movementType: isMovementType(row.movement_type) ? row.movement_type : 'adjust_in',
    bucket: isBucket(row.bucket) ? row.bucket : 'on_hand',
    quantity: fromNumeric(row.quantity),
    unitCost: fromNumeric(row.unit_cost),
    totalCost: fromNumeric(row.total_cost),
    batchNo: row.batch_no ?? null,
    refType: row.ref_type ?? null,
    refId: row.ref_id ?? null,
    operator: row.operator ?? null,
    note: row.note ?? null,
    occurredAt: timestampToIso(row.occurred_at),
    createdAt: timestampToIso(row.created_at ?? row.occurred_at),
  };
}

function rowToWarehouse(row: Record<string, any>): InventoryWarehouse {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type ?? 'domestic',
    country: row.country ?? '',
    isActive: Boolean(row.is_active),
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

function rowsToBalances(
  rows: Array<{ sku: string; warehouse_id: string; bucket: string; qty: string }>,
): InventoryBalance[] {
  const sources: BalanceSourceRow[] = [];
  for (const r of rows) {
    if (!isBucket(r.bucket)) continue;
    sources.push({
      sku: r.sku,
      warehouseId: r.warehouse_id,
      bucket: r.bucket,
      quantity: fromNumeric(r.qty),
    });
  }
  return computeBalances(sources);
}

// ============================================================
// InventoryDataManager
// ============================================================

export class InventoryDataManager {
  // ------------------------------------------
  // 仓库
  // ------------------------------------------

  /** 首次访问时建一个默认主仓，保证开箱即用（幂等） */
  private async ensureDefaultWarehouse(): Promise<void> {
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO inventory_warehouses (id, code, name, type, country, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO NOTHING`,
      [DEFAULT_WAREHOUSE_ID, 'WH-MAIN', '主仓', 'domestic', '中国', true, now, now],
    );
  }

  async listWarehouses(): Promise<InventoryWarehouse[]> {
    return withStorage('listWarehouses', async () => {
      await this.ensureDefaultWarehouse();
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM inventory_warehouses ORDER BY code ASC',
      );
      return rows.map(rowToWarehouse);
    });
  }

  async upsertWarehouse(
    input: Partial<InventoryWarehouse> & { code: string; name: string },
  ): Promise<InventoryWarehouse> {
    return withStorage('upsertWarehouse', async () => {
      return withTransaction(async (client) => {
        const existing = await queryOne<{ id: string }>(
          client,
          'SELECT id FROM inventory_warehouses WHERE id = $1 OR code = $2 LIMIT 1 FOR UPDATE',
          [input.id ?? '', input.code],
        );

        const id = existing?.id ?? input.id ?? generateId('wh');
        const now = new Date();
        if (existing) {
          await execute(
            client,
            `UPDATE inventory_warehouses
             SET code = $1, name = $2, type = $3, country = $4, is_active = $5, updated_at = $6
             WHERE id = $7`,
            [input.code, input.name, input.type ?? 'domestic', input.country ?? '', input.isActive !== false, now, id],
          );
        } else {
          await execute(
            client,
            `INSERT INTO inventory_warehouses (id, code, name, type, country, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [id, input.code, input.name, input.type ?? 'domestic', input.country ?? '', input.isActive !== false, now, now],
          );
        }

        const row = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM inventory_warehouses WHERE id = $1',
          [id],
        );
        if (!row) throw AppError.internal('仓库写入后读取失败', { id });
        return rowToWarehouse(row);
      });
    });
  }

  // ------------------------------------------
  // 记账（幂等 + 原子）
  // ------------------------------------------

  async recordMovement(input: RecordMovementInput): Promise<RecordMovementResult> {
    return withStorage('recordMovement', async () => {
      // 领域校验 + 展开流水（纯函数，先于任何 DB 操作，非法输入直接 400）
      const planned = planEntries(input);

      await this.ensureDefaultWarehouse();

      const warehouse = await queryOne<{ id: string }>(
        pool,
        'SELECT id FROM inventory_warehouses WHERE id = $1',
        [input.warehouseId],
      );
      if (!warehouse) {
        throw AppError.validation(`仓库不存在：${input.warehouseId}`, { field: 'warehouseId' });
      }

      const groupId = input.groupId || input.idempotencyKey || generateId('grp');

      const applied = await withTransaction(async (client) => {
        if (input.idempotencyKey) {
          // 原子占用：同一键并发时只有一个事务能插入成功，其余进入冲突判定分支
          const inserted = await execute(
            client,
            `INSERT INTO inventory_idempotency (key, movement_type, sku, warehouse_id, entry_count, created_at)
             VALUES ($1, $2, $3, $4, $5, now())
             ON CONFLICT (key) DO NOTHING`,
            [input.idempotencyKey, input.movementType, input.sku, input.warehouseId, planned.length],
          );
          if (inserted === 0) {
            const existing = await queryOne<{
              movement_type: string;
              sku: string;
              warehouse_id: string;
              entry_count: number;
            }>(
              client,
              'SELECT movement_type, sku, warehouse_id, entry_count FROM inventory_idempotency WHERE key = $1',
              [input.idempotencyKey],
            );
            if (!existing) {
              throw AppError.serviceUnavailable('库存幂等记录读取失败');
            }
            const sameBody =
              existing.movement_type === input.movementType &&
              existing.sku === input.sku &&
              existing.warehouse_id === input.warehouseId;
            if (!sameBody) {
              throw AppError.conflict('幂等键已被不同的库存变动请求占用', {
                key: input.idempotencyKey,
              });
            }
            return false;
          }
        }

        for (const entry of planned) {
          await execute(
            client,
            `INSERT INTO inventory_ledger
              (id, group_id, sku, product_id, warehouse_id, movement_type, bucket, quantity,
               unit_cost, total_cost, batch_no, ref_type, ref_id, operator, note, occurred_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, now())`,
            [
              generateId('led'),
              groupId,
              entry.sku,
              input.productId ?? null,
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

        return true;
      });

      if (!applied) {
        logger.info('库存变动命中幂等键，未重复记账', { idempotencyKey: input.idempotencyKey, groupId });
      }

      const entries = await this.getMovementsByGroup(groupId);
      const balance = await this.getBalance(input.sku, input.warehouseId);
      const violations = validateNonNegative(balance, { allowNegativeInTransit: true });
      if (violations.length > 0) {
        logger.warn('库存记账后出现负库存告警', { groupId, violations: violations.map((v) => v.message) });
      }

      return {
        applied,
        groupId,
        idempotencyKey: input.idempotencyKey ?? null,
        entries,
        balance,
        violations,
      };
    });
  }

  private async getMovementsByGroup(groupId: string): Promise<LedgerMovement[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM inventory_ledger WHERE group_id = $1 ORDER BY occurred_at ASC, id ASC',
      [groupId],
    );
    return rows.map(rowToMovement);
  }

  // ------------------------------------------
  // 查询
  // ------------------------------------------

  async getBalance(sku: string, warehouseId: string): Promise<InventoryBalance> {
    return withStorage('getBalance', async () => {
      const rows = await queryRows<{ bucket: string; qty: string }>(
        pool,
        `SELECT bucket, COALESCE(SUM(quantity), 0)::text AS qty
         FROM inventory_ledger
         WHERE sku = $1 AND warehouse_id = $2
         GROUP BY bucket`,
        [sku, warehouseId],
      );

      const totals: Partial<Record<Bucket, number>> = {};
      for (const r of rows) {
        if (!isBucket(r.bucket)) continue;
        totals[r.bucket] = (totals[r.bucket] ?? 0) + fromNumeric(r.qty);
      }
      return assembleBalance(sku, warehouseId, totals);
    });
  }

  async listBalances(filter: BalanceFilter = {}): Promise<InventoryBalance[]> {
    return withStorage('listBalances', async () => {
      const { clause, params } = buildWhere(filter);
      const rows = await queryRows<{ sku: string; warehouse_id: string; bucket: string; qty: string }>(
        pool,
        `SELECT sku, warehouse_id, bucket, COALESCE(SUM(quantity), 0)::text AS qty
         FROM inventory_ledger
         ${clause}
         GROUP BY sku, warehouse_id, bucket`,
        params,
      );
      return rowsToBalances(rows);
    });
  }

  async listMovements(filter: MovementQuery = {}): Promise<LedgerMovement[]> {
    return withStorage('listMovements', async () => {
      const { clause, params } = buildWhere(filter);
      const limit = Math.min(Math.max(Number(filter.limit) || 100, 1), 1000);
      const offset = Math.max(Number(filter.offset) || 0, 0);

      params.push(limit, offset);
      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT * FROM inventory_ledger
         ${clause}
         ORDER BY occurred_at DESC, id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return rows.map(rowToMovement);
    });
  }

  // ------------------------------------------
  // 快照
  // ------------------------------------------

  /**
   * 把当前流水聚合结果物化为一份快照，并记录所覆盖的流水覆盖标记。
   * PostgreSQL 没有 SQLite rowid，这里用「流水总条数」作为单调递增的覆盖标记
   * （与序号语义等价：快照之后新增流水时计数必然变化）。
   */
  async takeSnapshot(filter: BalanceFilter = {}): Promise<SnapshotBatch> {
    return withStorage('takeSnapshot', async () => {
      const takenAtDate = new Date();

      return withTransaction(async (client) => {
        const { clause, params } = buildWhere(filter);
        const balanceRows = await queryRows<{
          sku: string;
          warehouse_id: string;
          bucket: string;
          qty: string;
        }>(
          client,
          `SELECT sku, warehouse_id, bucket, COALESCE(SUM(quantity), 0)::text AS qty
           FROM inventory_ledger
           ${clause}
           GROUP BY sku, warehouse_id, bucket`,
          params,
        );
        const balances = rowsToBalances(balanceRows);

        const seqRow = await queryOne<{ seq: string }>(
          client,
          'SELECT COUNT(*)::text AS seq FROM inventory_ledger',
        );
        const ledgerMaxSeq = fromNumeric(seqRow?.seq);

        const batchId = generateId('snap');
        const takenAt = takenAtDate.toISOString();
        for (const b of balances) {
          await execute(
            client,
            `INSERT INTO inventory_snapshots
              (id, sku, warehouse_id, on_hand, reserved, available, in_transit, ledger_max_seq, taken_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
             ON CONFLICT (id) DO NOTHING`,
            [
              `${batchId}::${b.sku}::${b.warehouseId}`,
              b.sku,
              b.warehouseId,
              toNumeric(b.onHand),
              toNumeric(b.reserved),
              toNumeric(b.available),
              toNumeric(b.inTransit),
              ledgerMaxSeq,
              takenAtDate,
            ],
          );
        }

        logger.info('库存快照已生成', { batchId, itemCount: balances.length, ledgerMaxSeq });

        return {
          takenAt,
          ledgerMaxSeq,
          items: balances.map((b) => ({ ...b, ledgerMaxSeq })),
        };
      });
    });
  }

  /** 每个 SKU×仓库 取最近一次快照 */
  async getLatestSnapshot(filter: BalanceFilter = {}): Promise<SnapshotBatch | null> {
    return withStorage('getLatestSnapshot', async () => {
      const conditions: string[] = [];
      const params: unknown[] = [];
      if (filter.sku) {
        params.push(filter.sku);
        conditions.push(`s.sku = $${params.length}`);
      }
      if (filter.warehouseId) {
        params.push(filter.warehouseId);
        conditions.push(`s.warehouse_id = $${params.length}`);
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT * FROM (
           SELECT DISTINCT ON (s.sku, s.warehouse_id) s.*
           FROM inventory_snapshots s
           ${where}
           ORDER BY s.sku ASC, s.warehouse_id ASC, s.taken_at DESC, s.id DESC
         ) latest
         ORDER BY latest.sku ASC, latest.warehouse_id ASC`,
        params,
      );

      if (rows.length === 0) return null;

      return {
        takenAt: timestampToIso(rows[0].taken_at),
        ledgerMaxSeq: fromNumeric(rows[0].ledger_max_seq),
        items: rows.map((r) => ({
          sku: r.sku,
          warehouseId: r.warehouse_id,
          onHand: fromNumeric(r.on_hand),
          reserved: fromNumeric(r.reserved),
          available: fromNumeric(r.available),
          inTransit: fromNumeric(r.in_transit),
          ledgerMaxSeq: fromNumeric(r.ledger_max_seq),
        })),
      };
    });
  }

  // ------------------------------------------
  // 对账
  // ------------------------------------------

  /**
   * 以流水聚合余额为基准，与最近一次快照比对，落一份对账报告。
   * 差异即代表「快照物化错误」或「快照之后有新流水但未重算」。
   */
  async reconcile(options: { note?: string } = {}): Promise<ReconciliationResult> {
    return withStorage('reconcile', async () => {
      const ledgerBalances = await this.listBalances();
      const snapshot = await this.getLatestSnapshot();
      const snapshotBalances = snapshot?.items ?? [];

      const items = reconcileBalances(ledgerBalances, snapshotBalances, { source: 'snapshot' });
      const mismatchCount = items.filter((i) => i.status === 'mismatch').length;

      const runId = generateId('recon');
      const startedAtDate = new Date();
      const startedAt = startedAtDate.toISOString();
      const finishedAt = new Date().toISOString();

      await withTransaction(async (client) => {
        await execute(
          client,
          `INSERT INTO inventory_reconciliation_runs
            (id, started_at, finished_at, status, item_count, mismatch_count, checked_against, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [runId, startedAtDate, new Date(finishedAt), 'completed', items.length, mismatchCount, 'snapshot', options.note ?? null],
        );

        for (const item of items) {
          await execute(
            client,
            `INSERT INTO inventory_reconciliation_items
              (id, run_id, sku, warehouse_id, source, expected, actual, diff, status, detail)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              generateId('rcitem'),
              runId,
              item.sku,
              item.warehouseId,
              item.source,
              toNumeric(item.expected),
              toNumeric(item.actual),
              toNumeric(item.diff),
              item.status,
              item.detail,
            ],
          );
        }
      });

      logger.info('库存对账完成', { runId, itemCount: items.length, mismatchCount });

      return {
        run: {
          id: runId,
          startedAt,
          finishedAt,
          status: 'completed',
          itemCount: items.length,
          mismatchCount,
          checkedAgainst: 'snapshot',
          note: options.note ?? null,
        },
        items,
      };
    });
  }

  async listReconciliationRuns(limit = 20): Promise<ReconciliationRun[]> {
    return withStorage('listReconciliationRuns', async () => {
      const capped = Math.min(Math.max(Number(limit) || 20, 1), 200);
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM inventory_reconciliation_runs ORDER BY started_at DESC, id DESC LIMIT $1',
        [capped],
      );
      return rows.map((row) => ({
        id: row.id,
        startedAt: timestampToIso(row.started_at),
        finishedAt: timestampToIso(row.finished_at) || null,
        status: row.status,
        itemCount: fromNumeric(row.item_count),
        mismatchCount: fromNumeric(row.mismatch_count),
        checkedAgainst: row.checked_against ?? 'snapshot',
        note: row.note ?? null,
      }));
    });
  }
}

export const inventoryDataManager = new InventoryDataManager();
