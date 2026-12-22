/**
 * 财务域数据服务（PostgreSQL 持久层）
 *
 * 覆盖三件事，全部复用 @/lib/trade 下的纯领域算法，本文件只负责落库：
 *   1. 成本分摊：头程/关税等「一单一个总额」按重量/体积/数量摊到 SKU，
 *      结果之和严格等于总额（最大余数法），落 cost_allocations。
 *   2. 结算核销：平台结算单与订单应收逐笔匹配，差异分类挂账，落 settlement_allocations。
 *   3. 利润快照：按周期把 SKU 维度的利润口径物化到 profit_snapshots，供报表复用。
 *
 * 一致性：分摊/核销/快照的「先删后插 + 汇总状态回写」在同一 withTransaction 事务内完成，
 * 避免出现「明细写了、汇总没更新」或「重复核销产生两套明细」。
 * 金额一律以 numeric(20,6) 字符串落库（toNumeric），读回再转 number。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import { AppError } from '@/lib/api-utils';
import { createLogger } from '@/lib/logger';
import { roundMoney, MoneyError } from '@/lib/trade/money';
import {
  allocateCost,
  type AllocationBasis,
  type AllocationLine,
} from '@/lib/trade/cost-allocation';
import {
  reconcileSettlements,
  type MatchStats,
  type OrderReceivable,
  type ReconcileOptions,
  type SettlementRecord,
} from '@/lib/trade/settlement';
import { computeSkuProfit, type SkuCostLine } from '@/lib/trade/profit';
import {
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  timestampToIsoOrNull,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('FinanceDataManager');

let idSeq = 0;
function generateId(prefix: string): string {
  idSeq = (idSeq + 1) % 100000;
  return `${prefix}_${String(Date.now()).padStart(13, '0')}_${String(idSeq).padStart(5, '0')}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function generateDocNumber(prefix: string): string {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}-${ymd}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

async function withStorage<T>(op: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof MoneyError) {
      throw AppError.validation(error.message, { code: error.code });
    }
    logger.error(`财务存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`财务存储不可用：${op}`);
  }
}

// ============================================================
// 类型
// ============================================================

export interface CostAllocationRecord {
  id: string;
  batchId: string;
  refType: string;
  refId: string;
  sku: string;
  basis: AllocationBasis;
  basisValue: number;
  ratio: number;
  allocated: number;
  currency: string;
  createdAt: string;
}

export interface SaveCostAllocationInput {
  /** 分摊批次号；缺省自动生成。同一批次重复提交会先清后写，保证幂等 */
  batchId?: string;
  refType?: string;
  refId?: string;
  currency?: string;
  total: number;
  basis: AllocationBasis;
  lines: AllocationLine[];
  onZeroBasis?: 'equal' | 'error';
}

export interface CostAllocationOutcome {
  batchId: string;
  basis: AllocationBasis;
  total: number;
  fallback: boolean;
  items: CostAllocationRecord[];
  /** 校验：分摊明细之和 */
  allocatedSum: number;
}

export interface Settlement {
  id: string;
  settlementNumber: string;
  channel: string;
  shopId: string;
  period: string;
  currency: string;
  exchangeRate: number;
  totalAmount: number;
  settledAt: string;
  status: string;
  note: string | null;
  createdAt: string;
}

export interface SettlementAllocation {
  id: string;
  settlementId: string;
  orderNumber: string;
  allocatedAmount: number;
  diff: number;
  diffType: string | null;
  status: string;
  note: string | null;
  createdAt: string;
}

export interface CreateSettlementInput {
  settlementNumber?: string;
  channel?: string;
  shopId?: string;
  period?: string;
  currency?: string;
  exchangeRate?: number;
  totalAmount: number;
  settledAt?: string;
  note?: string;
}

export interface ReconcileSettlementOutcome {
  settlement: Settlement;
  stats: MatchStats;
  allocations: SettlementAllocation[];
}

export interface FinanceDocument {
  id: string;
  docNumber: string;
  type: string;
  refType: string;
  refId: string;
  sku: string | null;
  currency: string;
  exchangeRate: number;
  amount: number;
  baseAmount: number;
  status: string;
  note: string | null;
  occurredAt: string;
  createdAt: string;
}

export interface RecordFinanceDocumentInput {
  docNumber?: string;
  type: string;
  refType?: string;
  refId?: string;
  sku?: string;
  currency?: string;
  exchangeRate?: number;
  amount: number;
  status?: string;
  note?: string;
  occurredAt?: string;
}

export interface ProfitSnapshot {
  id: string;
  period: string;
  sku: string;
  currency: string;
  revenue: number;
  productCost: number;
  firstLegFreight: number;
  grossProfit: number;
  platformFee: number;
  adSpend: number;
  storageFee: number;
  refund: number;
  netProfit: number;
  takenAt: string;
  createdAt: string;
}

// ============================================================
// 映射
// ============================================================

function rowToCostAllocation(row: Record<string, any>): CostAllocationRecord {
  return {
    id: row.id,
    batchId: row.batch_id,
    refType: row.ref_type ?? '',
    refId: row.ref_id ?? '',
    sku: row.sku,
    basis: row.basis as AllocationBasis,
    basisValue: fromNumeric(row.basis_value),
    ratio: fromNumeric(row.ratio),
    allocated: fromNumeric(row.allocated),
    currency: row.currency ?? 'CNY',
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToSettlement(row: Record<string, any>): Settlement {
  return {
    id: row.id,
    settlementNumber: row.settlement_number,
    channel: row.channel ?? 'internal',
    shopId: row.shop_id ?? '',
    period: row.period ?? '',
    currency: row.currency ?? 'CNY',
    exchangeRate: fromNumeric(row.exchange_rate) || 1,
    totalAmount: fromNumeric(row.total_amount),
    settledAt: timestampToIso(row.settled_at),
    status: row.status ?? 'open',
    note: row.note ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToSettlementAllocation(row: Record<string, any>): SettlementAllocation {
  return {
    id: row.id,
    settlementId: row.settlement_id,
    orderNumber: row.order_number,
    allocatedAmount: fromNumeric(row.allocated_amount),
    diff: fromNumeric(row.diff),
    diffType: row.diff_type ?? null,
    status: row.status ?? 'open',
    note: row.note ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToFinanceDocument(row: Record<string, any>): FinanceDocument {
  return {
    id: row.id,
    docNumber: row.doc_number,
    type: row.type,
    refType: row.ref_type ?? '',
    refId: row.ref_id ?? '',
    sku: row.sku ?? null,
    currency: row.currency ?? 'CNY',
    exchangeRate: fromNumeric(row.exchange_rate) || 1,
    amount: fromNumeric(row.amount),
    baseAmount: fromNumeric(row.base_amount),
    status: row.status ?? 'open',
    note: row.note ?? null,
    occurredAt: timestampToIso(row.occurred_at),
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToProfitSnapshot(row: Record<string, any>): ProfitSnapshot {
  return {
    id: row.id,
    period: row.period,
    sku: row.sku,
    currency: row.currency ?? 'CNY',
    revenue: fromNumeric(row.revenue),
    productCost: fromNumeric(row.product_cost),
    firstLegFreight: fromNumeric(row.first_leg_freight),
    grossProfit: fromNumeric(row.gross_profit),
    platformFee: fromNumeric(row.platform_fee),
    adSpend: fromNumeric(row.ad_spend),
    storageFee: fromNumeric(row.storage_fee),
    refund: fromNumeric(row.refund),
    netProfit: fromNumeric(row.net_profit),
    takenAt: timestampToIso(row.taken_at),
    createdAt: timestampToIso(row.created_at),
  };
}

// ============================================================
// FinanceDataManager
// ============================================================

export class FinanceDataManager {
  // ------------------------------------------
  // 成本分摊
  // ------------------------------------------

  /**
   * 分摊并保存成本。
   * 同一 batchId 重复提交 = 覆盖（先删后写），保证幂等且不会累积重复明细。
   */
  async saveCostAllocation(input: SaveCostAllocationInput): Promise<CostAllocationOutcome> {
    return withStorage('saveCostAllocation', async () => {
      if (!Array.isArray(input.lines) || input.lines.length === 0) {
        throw AppError.validation('成本分摊至少需要一行明细', { field: 'lines' });
      }

      const outcome = allocateCost(input.total, input.lines, input.basis, {
        onZeroBasis: input.onZeroBasis ?? 'equal',
      });

      const batchId = input.batchId?.trim() || generateId('costbatch');
      const currency = input.currency ?? 'CNY';
      const now = new Date();

      await withTransaction(async (client) => {
        await client.query('DELETE FROM cost_allocations WHERE batch_id = $1', [batchId]);
        for (const item of outcome.items) {
          await client.query(
            `INSERT INTO cost_allocations
              (id, batch_id, ref_type, ref_id, sku, basis, basis_value, ratio, allocated, currency, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              generateId('cost'),
              batchId,
              input.refType ?? '',
              input.refId ?? '',
              item.sku,
              outcome.basis,
              toNumeric(item.basisValue),
              toNumeric(item.ratio),
              toNumeric(item.allocated),
              currency,
              now,
            ],
          );
        }
      });

      const items = await this.getCostAllocations(batchId);
      const allocatedSum = roundMoney(items.reduce((s, i) => s + i.allocated, 0));

      // 领域不变量：分摊之和必须严格等于总额（精确到分）
      if (allocatedSum !== outcome.total) {
        logger.error('成本分摊结果之和与总额不符', {
          batchId,
          total: outcome.total,
          allocatedSum,
        });
        throw AppError.internal('成本分摊校验失败：明细之和不等于总额', { batchId, allocatedSum });
      }

      return {
        batchId,
        basis: outcome.basis,
        total: outcome.total,
        fallback: outcome.fallback,
        items,
        allocatedSum,
      };
    });
  }

  async getCostAllocations(batchId: string): Promise<CostAllocationRecord[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM cost_allocations WHERE batch_id = $1 ORDER BY sku ASC',
      [batchId],
    );
    return rows.map(rowToCostAllocation);
  }

  async listCostAllocationsByRef(refType: string, refId: string): Promise<CostAllocationRecord[]> {
    return withStorage('listCostAllocationsByRef', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM cost_allocations WHERE ref_type = $1 AND ref_id = $2 ORDER BY sku ASC',
        [refType, refId],
      );
      return rows.map(rowToCostAllocation);
    });
  }

  // ------------------------------------------
  // 结算核销
  // ------------------------------------------

  async createSettlement(input: CreateSettlementInput): Promise<Settlement> {
    return withStorage('createSettlement', async () => {
      if (!Number.isFinite(input.totalAmount)) {
        throw AppError.validation('结算单金额必须是有限数字', { field: 'totalAmount' });
      }
      const id = generateId('stl');
      const settlementNumber = input.settlementNumber?.trim() || generateDocNumber('STL');
      const now = new Date();
      const settledAt = input.settledAt?.trim() || now.toISOString();

      await pool.query(
        `INSERT INTO settlements
          (id, settlement_number, channel, shop_id, period, currency, exchange_rate, total_amount,
           settled_at, status, note, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open', $10, $11)`,
        [
          id,
          settlementNumber,
          input.channel?.trim() || 'internal',
          input.shopId ?? '',
          input.period ?? '',
          input.currency ?? 'CNY',
          toNumeric(Number(input.exchangeRate) > 0 ? Number(input.exchangeRate) : 1),
          toNumeric(roundMoney(input.totalAmount)),
          settledAt,
          input.note ?? null,
          now,
        ],
      );

      const row = await queryOne<Record<string, any>>(pool, 'SELECT * FROM settlements WHERE id = $1', [id]);
      if (!row) throw AppError.internal('结算单写入后读取失败', { settlementId: id });
      return rowToSettlement(row);
    });
  }

  /**
   * 结算核销：把「结算单内逐订单的实收金额」与订单应收逐笔匹配，差异分类挂账。
   * 同一结算单重复核销 = 覆盖（先删后写），避免重复挂账。
   */
  async reconcileSettlement(
    settlementId: string,
    allocations: readonly SettlementRecord[],
    receivables: readonly OrderReceivable[],
    options: ReconcileOptions = {},
  ): Promise<ReconcileSettlementOutcome> {
    return withStorage('reconcileSettlement', async () => {
      const result = reconcileSettlements(receivables, allocations, options);
      const now = new Date();

      const settlementRow = await withTransaction(async (client) => {
        const locked = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM settlements WHERE id = $1 FOR UPDATE',
          [settlementId],
        );
        if (!locked) throw AppError.notFound('结算单不存在', { settlementId });

        await client.query('DELETE FROM settlement_allocations WHERE settlement_id = $1', [settlementId]);
        for (const item of result.items) {
          await client.query(
            `INSERT INTO settlement_allocations
              (id, settlement_id, order_number, allocated_amount, diff, diff_type, status, note, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              generateId('stla'),
              settlementId,
              item.orderNumber,
              toNumeric(roundMoney(item.settledAmount ?? 0)),
              toNumeric(roundMoney(item.diff)),
              item.diffType ?? null,
              item.matched ? 'matched' : 'open',
              item.note,
              now,
            ],
          );
        }

        await client.query('UPDATE settlements SET status = $1 WHERE id = $2', [
          result.stats.diffCount === 0 ? 'reconciled' : 'reconciled_with_diff',
          settlementId,
        ]);

        const updated = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM settlements WHERE id = $1',
          [settlementId],
        );
        return updated!;
      });

      const savedAllocations = await this.getSettlementAllocations(settlementId);

      logger.info('结算核销完成', {
        settlementId,
        total: result.stats.total,
        diffCount: result.stats.diffCount,
        diffRate: result.stats.diffRate,
      });

      return {
        settlement: rowToSettlement(settlementRow),
        stats: result.stats,
        allocations: savedAllocations,
      };
    });
  }

  async getSettlement(id: string): Promise<Settlement | undefined> {
    return withStorage('getSettlement', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM settlements WHERE id = $1',
        [id],
      );
      return row ? rowToSettlement(row) : undefined;
    });
  }

  async getSettlementAllocations(settlementId: string): Promise<SettlementAllocation[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM settlement_allocations WHERE settlement_id = $1 ORDER BY order_number ASC',
      [settlementId],
    );
    return rows.map(rowToSettlementAllocation);
  }

  async listSettlements(limit = 50): Promise<Settlement[]> {
    return withStorage('listSettlements', async () => {
      const capped = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM settlements ORDER BY settled_at DESC, id DESC LIMIT $1',
        [capped],
      );
      return rows.map(rowToSettlement);
    });
  }

  // ------------------------------------------
  // 财务单据
  // ------------------------------------------

  async recordFinanceDocument(input: RecordFinanceDocumentInput): Promise<FinanceDocument> {
    return withStorage('recordFinanceDocument', async () => {
      const type = String(input?.type ?? '').trim();
      if (!type) throw AppError.validation('财务单据缺少 type', { field: 'type' });
      if (!Number.isFinite(input.amount)) {
        throw AppError.validation('财务单据金额必须是有限数字', { field: 'amount' });
      }

      const id = generateId('fin');
      const docNumber = input.docNumber?.trim() || generateDocNumber('FIN');
      const rate = Number(input.exchangeRate) > 0 ? Number(input.exchangeRate) : 1;
      const now = new Date();
      const occurredAt = input.occurredAt?.trim() || now.toISOString();

      await pool.query(
        `INSERT INTO finance_documents
          (id, doc_number, type, ref_type, ref_id, sku, currency, exchange_rate, amount, base_amount,
           status, note, occurred_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          id,
          docNumber,
          type,
          input.refType ?? '',
          input.refId ?? '',
          input.sku ?? null,
          input.currency ?? 'CNY',
          toNumeric(rate),
          toNumeric(roundMoney(input.amount)),
          toNumeric(roundMoney(input.amount * rate)),
          input.status ?? 'open',
          input.note ?? null,
          occurredAt,
          now,
        ],
      );

      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM finance_documents WHERE id = $1',
        [id],
      );
      if (!row) throw AppError.internal('财务单据写入后读取失败', { id });
      return rowToFinanceDocument(row);
    });
  }

  async listFinanceDocuments(
    filter: { refType?: string; refId?: string; type?: string; limit?: number } = {},
  ): Promise<FinanceDocument[]> {
    return withStorage('listFinanceDocuments', async () => {
      const conditions: string[] = [];
      const params: unknown[] = [];
      if (filter.refType) {
        params.push(filter.refType);
        conditions.push(`ref_type = $${params.length}`);
      }
      if (filter.refId) {
        params.push(filter.refId);
        conditions.push(`ref_id = $${params.length}`);
      }
      if (filter.type) {
        params.push(filter.type);
        conditions.push(`type = $${params.length}`);
      }
      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Number(filter.limit) || 100, 1), 500);
      params.push(limit);
      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT * FROM finance_documents ${where}
         ORDER BY occurred_at DESC, id DESC LIMIT $${params.length}`,
        params,
      );
      return rows.map(rowToFinanceDocument);
    });
  }

  // ------------------------------------------
  // 利润快照
  // ------------------------------------------

  /**
   * 按周期物化 SKU 利润快照。
   * 同一 (period, sku) 覆盖写，保证「同一周期同一 SKU 只有一份口径」。
   */
  async saveProfitSnapshots(
    period: string,
    lines: readonly SkuCostLine[],
    currency = 'CNY',
  ): Promise<ProfitSnapshot[]> {
    return withStorage('saveProfitSnapshots', async () => {
      const p = String(period ?? '').trim();
      if (!p) throw AppError.validation('利润快照缺少 period', { field: 'period' });
      if (!Array.isArray(lines) || lines.length === 0) {
        throw AppError.validation('利润快照至少需要一行明细', { field: 'lines' });
      }

      const profits = computeSkuProfit(lines);
      const now = new Date();

      await withTransaction(async (client) => {
        for (const item of profits) {
          await client.query(
            `INSERT INTO profit_snapshots
              (id, period, sku, currency, revenue, product_cost, first_leg_freight, gross_profit,
               platform_fee, ad_spend, storage_fee, refund, net_profit, taken_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)
             ON CONFLICT (period, sku) DO UPDATE SET
               currency = excluded.currency,
               revenue = excluded.revenue,
               product_cost = excluded.product_cost,
               first_leg_freight = excluded.first_leg_freight,
               gross_profit = excluded.gross_profit,
               platform_fee = excluded.platform_fee,
               ad_spend = excluded.ad_spend,
               storage_fee = excluded.storage_fee,
               refund = excluded.refund,
               net_profit = excluded.net_profit,
               taken_at = excluded.taken_at`,
            [
              generateId('pf'),
              p,
              item.sku,
              currency,
              toNumeric(item.revenue),
              toNumeric(item.productCost),
              toNumeric(item.firstLegFreight),
              toNumeric(item.grossProfit),
              toNumeric(item.platformFee),
              toNumeric(item.adSpend),
              toNumeric(item.storageFee),
              toNumeric(item.refund),
              toNumeric(item.netProfit),
              now,
            ],
          );
        }
      });

      logger.info('利润快照已生成', { period: p, skuCount: profits.length });
      return this.getProfitSnapshots(p);
    });
  }

  async getProfitSnapshots(period: string): Promise<ProfitSnapshot[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM profit_snapshots WHERE period = $1 ORDER BY sku ASC',
      [period],
    );
    return rows.map(rowToProfitSnapshot);
  }

  /** 周期利润汇总（各 SKU 之和），供灰度指标与报表复用 */
  async summarizeProfit(period: string): Promise<Record<string, number>> {
    return withStorage('summarizeProfit', async () => {
      const snapshots = await this.getProfitSnapshots(period);
      const sum = (pick: (s: ProfitSnapshot) => number) =>
        roundMoney(snapshots.reduce((acc, s) => acc + pick(s), 0));
      return {
        skuCount: snapshots.length,
        revenue: sum((s) => s.revenue),
        productCost: sum((s) => s.productCost),
        firstLegFreight: sum((s) => s.firstLegFreight),
        grossProfit: sum((s) => s.grossProfit),
        platformFee: sum((s) => s.platformFee),
        adSpend: sum((s) => s.adSpend),
        storageFee: sum((s) => s.storageFee),
        refund: sum((s) => s.refund),
        netProfit: sum((s) => s.netProfit),
      };
    });
  }
}

export const financeDataManager = new FinanceDataManager();
