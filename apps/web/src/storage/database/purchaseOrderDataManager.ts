/**
 * 采购订单数据服务（PostgreSQL 持久层）
 *
 * 职责：
 *   - 采购单建单 / 状态流转（草稿 → 待审 → 已确认 → 部分到货 → 已完成）
 *   - 到货登记（收货单）与库存联动：确认下单记「在途」，到货记「在途 → 在库」
 *   - 到货数量回写采购行，全量到货自动收口为「已完成」
 *
 * 一致性设计：
 *   状态更新、状态日志、到货行回写、库存流水、幂等占用**在同一个 withTransaction
 *   事务内完成**；任一步失败整体回滚，不会出现「采购单已到货但库存没入账」。
 *   到货登记先对采购单行 SELECT ... FOR UPDATE，同一采购单的并发到货串行化，
 *   配合幂等键保证同一收货单号只入库一次。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import { AppError } from '@/lib/api-utils';
import { createLogger } from '@/lib/logger';
import { roundMoney } from '@/lib/trade/money';
import { assertTransition, StateTransitionError } from '@/lib/trade/state-machine';
import {
  PURCHASE_STATE_MACHINE,
  canReceive,
  isPurchaseStatus,
  type PurchaseStatus,
} from '@/lib/trade/purchase-status';
import { InventoryError, type MovementType } from '@/lib/inventory/ledger-core';
import { buildTradeIdempotencyKey, completeTradeKey, reserveTradeKey } from './tradeIdempotency';
import {
  applyInventoryMovement,
  collectInventoryWarnings,
  fromNumeric,
  generateBusinessNumber,
  queryOne,
  queryRows,
  timestampToIso,
  timestampToIsoOrNull,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('PurchaseOrderDataManager');

const DEFAULT_WAREHOUSE_ID = 'wh_main';

let idSeq = 0;
function generateId(prefix: string): string {
  idSeq = (idSeq + 1) % 100000;
  return `${prefix}_${String(Date.now()).padStart(13, '0')}_${String(idSeq).padStart(5, '0')}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

async function withStorage<T>(op: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof InventoryError) {
      throw AppError.validation(error.message, { code: error.code });
    }
    if (error instanceof StateTransitionError) {
      throw AppError.conflict(error.message, { code: error.code });
    }
    logger.error(`采购存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`采购存储不可用：${op}`);
  }
}

/** 数量归一到 6 位小数，避免浮点尾差把「刚好到齐」判成未到齐 */
function roundQtySafe(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1_000_000) / 1_000_000;
}

// ============================================================
// 类型
// ============================================================

export interface PurchaseOrderLine {
  id: string;
  orderId: string;
  sku: string;
  productId: string | null;
  productName: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number;
  amount: number;
  freight: number;
  tariff: number;
  weight: number;
  volume: number;
  batchNo: string | null;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  currency: string;
  exchangeRate: number;
  totalAmount: number;
  status: PurchaseStatus;
  expectedAt: string | null;
  warehouseId: string | null;
  notes: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  lines?: PurchaseOrderLine[];
}

export interface PurchaseStatusLog {
  id: string;
  orderId: string;
  fromStatus: PurchaseStatus | null;
  toStatus: PurchaseStatus;
  operator: string | null;
  note: string | null;
  createdAt: string;
}

export interface PurchaseOrderLineInput {
  sku: string;
  productId?: string;
  productName?: string;
  quantity: number;
  unitPrice: number;
  freight?: number;
  tariff?: number;
  weight?: number;
  volume?: number;
  batchNo?: string;
}

export interface CreatePurchaseOrderInput {
  orderNumber?: string;
  supplierId?: string;
  supplierName?: string;
  currency?: string;
  exchangeRate?: number;
  expectedAt?: string;
  warehouseId?: string;
  notes?: string;
  lines: PurchaseOrderLineInput[];
  operator?: string;
}

export interface TransitionPurchaseInput {
  toStatus: PurchaseStatus;
  operator?: string;
  note?: string;
}

export interface TransitionPurchaseResult {
  applied: boolean;
  order: PurchaseOrder;
  inventoryEffects: MovementType[];
  warnings: string[];
}

export interface ReceiveLineInput {
  sku: string;
  quantity: number;
  unitPrice?: number;
  batchNo?: string;
  /** 缺省按行 id 精确匹配，避免同 SKU 多行时错配 */
  lineId?: string;
}

export interface ReceiveInput {
  warehouseId?: string;
  receiptNumber?: string;
  receivedAt?: string;
  lines: ReceiveLineInput[];
  operator?: string;
  note?: string;
}

export interface PurchaseReceiptLine {
  id: string;
  receiptId: string;
  purchaseOrderId: string;
  lineId: string | null;
  sku: string;
  quantity: number;
  unitPrice: number;
  batchNo: string | null;
  createdAt: string;
}

export interface PurchaseReceipt {
  id: string;
  receiptNumber: string;
  purchaseOrderId: string;
  warehouseId: string;
  receivedAt: string;
  operator: string | null;
  note: string | null;
  createdAt: string;
  lines?: PurchaseReceiptLine[];
}

export interface ReceiveResult {
  applied: boolean;
  receipt: PurchaseReceipt;
  order: PurchaseOrder;
  /** 本次收货是否把采购单收口为「已完成」 */
  completed: boolean;
  warnings: string[];
}

export interface PurchaseOrderFilter {
  status?: PurchaseStatus;
  supplierId?: string;
  sku?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

// ============================================================
// 行映射
// ============================================================

function rowToLine(row: Record<string, any>): PurchaseOrderLine {
  return {
    id: row.id,
    orderId: row.order_id,
    sku: row.sku,
    productId: row.product_id ?? null,
    productName: row.product_name ?? '',
    quantity: fromNumeric(row.quantity),
    receivedQuantity: fromNumeric(row.received_quantity),
    unitPrice: fromNumeric(row.unit_price),
    amount: fromNumeric(row.amount),
    freight: fromNumeric(row.freight),
    tariff: fromNumeric(row.tariff),
    weight: fromNumeric(row.weight),
    volume: fromNumeric(row.volume),
    batchNo: row.batch_no ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToOrder(row: Record<string, any>): PurchaseOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    supplierId: row.supplier_id ?? '',
    supplierName: row.supplier_name ?? '',
    currency: row.currency ?? 'CNY',
    exchangeRate: fromNumeric(row.exchange_rate) || 1,
    totalAmount: fromNumeric(row.total_amount),
    status: isPurchaseStatus(row.status) ? row.status : 'draft',
    expectedAt: timestampToIsoOrNull(row.expected_at),
    warehouseId: row.warehouse_id ?? null,
    notes: row.notes ?? '',
    createdBy: row.created_by ?? null,
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

function rowToStatusLog(row: Record<string, any>): PurchaseStatusLog {
  return {
    id: row.id,
    orderId: row.order_id,
    fromStatus: isPurchaseStatus(row.from_status) ? row.from_status : null,
    toStatus: row.to_status,
    operator: row.operator ?? null,
    note: row.note ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToReceiptLine(row: Record<string, any>): PurchaseReceiptLine {
  return {
    id: row.id,
    receiptId: row.receipt_id,
    purchaseOrderId: row.purchase_order_id,
    lineId: row.line_id ?? null,
    sku: row.sku,
    quantity: fromNumeric(row.quantity),
    unitPrice: fromNumeric(row.unit_price),
    batchNo: row.batch_no ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

/** 采购单状态迁移对库存的副作用 */
function purchaseInventoryEffects(from: PurchaseStatus, to: PurchaseStatus): MovementType[] {
  // 确认下单 → 记在途
  if (to === 'confirmed' && from === 'pending_approval') return ['purchase_in_transit'];
  // 取消：已确认后取消需冲回未到货的在途
  if (to === 'cancelled' && (from === 'confirmed' || from === 'partially_received')) {
    return ['purchase_cancel'];
  }
  return [];
}

// ============================================================
// PurchaseOrderDataManager
// ============================================================

export class PurchaseOrderDataManager {
  private async loadLines(orderId: string): Promise<PurchaseOrderLine[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM purchase_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
      [orderId],
    );
    return rows.map(rowToLine);
  }

  async getOrder(id: string): Promise<PurchaseOrder | undefined> {
    return withStorage('getOrder', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_orders WHERE id = $1',
        [id],
      );
      if (!row) return undefined;
      const order = rowToOrder(row);
      order.lines = await this.loadLines(id);
      return order;
    });
  }

  async getOrderByNumber(orderNumber: string): Promise<PurchaseOrder | undefined> {
    return withStorage('getOrderByNumber', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_orders WHERE order_number = $1',
        [orderNumber],
      );
      if (!row) return undefined;
      const order = rowToOrder(row);
      order.lines = await this.loadLines(String(row.id));
      return order;
    });
  }

  async getStatusLog(orderId: string): Promise<PurchaseStatusLog[]> {
    return withStorage('getStatusLog', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_order_status_log WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
        [orderId],
      );
      return rows.map(rowToStatusLog);
    });
  }

  async listOrders(filter: PurchaseOrderFilter = {}): Promise<PurchaseOrder[]> {
    return withStorage('listOrders', async () => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (filter.status) {
        params.push(filter.status);
        conditions.push(`o.status = $${params.length}`);
      }
      if (filter.supplierId) {
        params.push(filter.supplierId);
        conditions.push(`o.supplier_id = $${params.length}`);
      }
      if (filter.from) {
        params.push(filter.from);
        conditions.push(`o.created_at >= $${params.length}`);
      }
      if (filter.to) {
        params.push(filter.to);
        conditions.push(`o.created_at <= $${params.length}`);
      }
      if (filter.sku) {
        params.push(filter.sku);
        conditions.push(
          `EXISTS (SELECT 1 FROM purchase_order_lines l WHERE l.order_id = o.id AND l.sku = $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Number(filter.limit) || 100, 1), 500);
      const offset = Math.max(Number(filter.offset) || 0, 0);
      params.push(limit, offset);

      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT o.* FROM purchase_orders o ${where}
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return rows.map(rowToOrder);
    });
  }

  async createOrder(input: CreatePurchaseOrderInput): Promise<{ created: boolean; order: PurchaseOrder }> {
    return withStorage('createOrder', async () => {
      if (!Array.isArray(input.lines) || input.lines.length === 0) {
        throw AppError.validation('采购单至少需要一行明细', { field: 'lines' });
      }
      for (const line of input.lines) {
        if (!line?.sku || typeof line.sku !== 'string' || line.sku.trim() === '') {
          throw AppError.validation('采购行缺少 sku', { field: 'sku' });
        }
        if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
          throw AppError.validation(`采购行 ${line.sku} 数量必须为正数`, { field: 'quantity' });
        }
        if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
          throw AppError.validation(`采购行 ${line.sku} 单价必须为非负数`, { field: 'unitPrice' });
        }
      }

      const supplierId = input.supplierId?.trim() || '';
      const orderNumber = input.orderNumber?.trim() || generateBusinessNumber('PO');
      const idempotencyKey = buildTradeIdempotencyKey('purchase', supplierId, orderNumber);

      const now = new Date();
      const orderId = generateId('po');

      const created = await withTransaction(async (client): Promise<{ created: boolean; orderId: string }> => {
        const reservation = await reserveTradeKey(client, {
          key: idempotencyKey,
          scope: 'purchase',
          refType: 'purchase_order',
          refId: orderNumber,
        });

        if (!reservation.reserved) {
          const hit = await queryOne<{ id: string }>(
            client,
            'SELECT id FROM purchase_orders WHERE order_number = $1 LIMIT 1',
            [orderNumber],
          );
          return {
            created: false,
            orderId: hit?.id ?? String(reservation.existing?.refId ?? ''),
          };
        }

        const totalAmount = roundMoney(
          input.lines.reduce(
            (s, l) => s + roundMoney(l.quantity * l.unitPrice + (l.freight ?? 0) + (l.tariff ?? 0)),
            0,
          ),
        );

        await client.query(
          `INSERT INTO purchase_orders
            (id, order_number, supplier_id, supplier_name, currency, exchange_rate, total_amount,
             status, expected_at, warehouse_id, notes, created_by, idempotency_key, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft', $8, $9, $10, $11, $12, $13, $13)`,
          [
            orderId,
            orderNumber,
            supplierId,
            input.supplierName ?? '',
            input.currency ?? 'CNY',
            toNumeric(Number(input.exchangeRate) > 0 ? Number(input.exchangeRate) : 1),
            toNumeric(totalAmount),
            input.expectedAt ?? null,
            input.warehouseId?.trim() || DEFAULT_WAREHOUSE_ID,
            input.notes ?? '',
            input.operator ?? null,
            idempotencyKey,
            now,
          ],
        );

        for (const line of input.lines) {
          await client.query(
            `INSERT INTO purchase_order_lines
              (id, order_id, sku, product_id, product_name, quantity, received_quantity,
               unit_price, amount, freight, tariff, weight, volume, batch_no, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, '0', $7, $8, $9, $10, $11, $12, $13, $14)`,
            [
              generateId('pol'),
              orderId,
              line.sku.trim(),
              line.productId ?? null,
              line.productName ?? '',
              toNumeric(line.quantity),
              toNumeric(line.unitPrice),
              toNumeric(roundMoney(line.quantity * line.unitPrice)),
              toNumeric(roundMoney(line.freight ?? 0)),
              toNumeric(roundMoney(line.tariff ?? 0)),
              toNumeric(Number(line.weight) || 0),
              toNumeric(Number(line.volume) || 0),
              line.batchNo ?? null,
              now,
            ],
          );
        }

        await client.query(
          `INSERT INTO purchase_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
           VALUES ($1, $2, NULL, 'draft', $3, '采购单创建', $4)`,
          [generateId('posl'), orderId, input.operator ?? null, now],
        );

        await completeTradeKey(client, idempotencyKey, { orderId, orderNumber });
        return { created: true, orderId };
      });

      const order = await this.getOrder(created.orderId);
      if (!order) throw AppError.internal('采购单写入后读取失败', { orderId: created.orderId });
      if (!created.created) logger.info('采购单命中幂等键，未重复建单', { idempotencyKey, orderNumber });
      return { created: created.created, order };
    });
  }

  /**
   * 迁移采购单状态。
   * 同一事务内：行锁 → 状态机校验 → 更新主表 → 追加状态日志 → 库存副作用（在途）。
   */
  async transitionOrder(id: string, input: TransitionPurchaseInput): Promise<TransitionPurchaseResult> {
    return withStorage('transitionOrder', async () => {
      if (!isPurchaseStatus(input.toStatus)) {
        throw AppError.validation(`未知采购单状态：${String(input.toStatus)}`, { field: 'toStatus' });
      }

      const warnings: string[] = [];

      const result = await withTransaction(async (client): Promise<{ effects: MovementType[] }> => {
        const row = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM purchase_orders WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (!row) throw AppError.notFound('采购单不存在', { orderId: id });
        const current = rowToOrder(row);
        assertTransition(PURCHASE_STATE_MACHINE, current.status, input.toStatus);

        const now = new Date();
        await client.query('UPDATE purchase_orders SET status = $1, updated_at = $2 WHERE id = $3', [
          input.toStatus,
          now,
          id,
        ]);
        await client.query(
          `INSERT INTO purchase_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            generateId('posl'),
            id,
            current.status,
            input.toStatus,
            input.operator ?? null,
            input.note ?? null,
            now,
          ],
        );

        const effects = purchaseInventoryEffects(current.status, input.toStatus);
        if (effects.length > 0) {
          const lineRows = await queryRows<Record<string, any>>(
            client,
            'SELECT * FROM purchase_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
            [id],
          );
          const warehouseId = current.warehouseId || DEFAULT_WAREHOUSE_ID;

          for (const movementType of effects) {
            for (const lineRow of lineRows) {
              const line = rowToLine(lineRow);
              // 取消时只冲回「已下但未到」的在途量 = 下单量 - 已到货量
              const qty =
                input.toStatus === 'cancelled'
                  ? roundQtySafe(line.quantity - line.receivedQuantity)
                  : line.quantity;
              if (qty <= 0) continue;

              await applyInventoryMovement(client, {
                movementType,
                sku: line.sku,
                warehouseId,
                quantity: qty,
                unitCost: line.unitPrice,
                refType: 'purchase_order',
                refId: current.orderNumber,
                operator: input.operator,
                note: `${current.orderNumber} ${input.toStatus}`,
              });
              warnings.push(...(await collectInventoryWarnings(client, line.sku, warehouseId)));
            }
          }
        }

        return { effects };
      });

      const order = await this.getOrder(id);
      if (!order) throw AppError.internal('采购单状态更新后读取失败', { orderId: id });

      return { applied: true, order, inventoryEffects: result.effects, warnings };
    });
  }

  /**
   * 登记到货（收货单）。
   *
   * 规则：
   *   - 仅「已确认 / 部分到货」的采购单可收货；
   *   - 每行到货量不得超过「下单量 - 已到货量」；
   *   - 库存按「在途 → 在库」结转（transit_received），单位成本取采购单价；
   *   - 全部行到齐后采购单自动收口为「已完成」。
   */
  async receive(id: string, input: ReceiveInput): Promise<ReceiveResult> {
    return withStorage('receive', async () => {
      if (!Array.isArray(input.lines) || input.lines.length === 0) {
        throw AppError.validation('到货登记至少需要一行明细', { field: 'lines' });
      }

      const warnings: string[] = [];
      const receiptNumber = input.receiptNumber?.trim() || generateBusinessNumber('RCV');
      const idempotencyKey = buildTradeIdempotencyKey('purchase_receipt', id, receiptNumber);
      const receiptId = generateId('rcv');
      const receivedAt = input.receivedAt?.trim() || new Date().toISOString();

      const outcome = await withTransaction(
        async (client): Promise<{ applied: boolean; receiptId: string; completed: boolean }> => {
          // 固定行锁顺序：先锁采购单（并发到货串行化），再处理幂等与明细
          const orderRow = await queryOne<Record<string, any>>(
            client,
            'SELECT * FROM purchase_orders WHERE id = $1 FOR UPDATE',
            [id],
          );
          if (!orderRow) throw AppError.notFound('采购单不存在', { orderId: id });
          const order = rowToOrder(orderRow);

          const reservation = await reserveTradeKey(client, {
            key: idempotencyKey,
            scope: 'purchase',
            refType: 'purchase_receipt',
            refId: receiptNumber,
          });
          if (!reservation.reserved) {
            const existing = await queryOne<{ id: string }>(
              client,
              'SELECT id FROM purchase_receipts WHERE receipt_number = $1 LIMIT 1',
              [receiptNumber],
            );
            return {
              applied: false,
              receiptId: existing?.id ?? String(reservation.existing?.refId ?? ''),
              completed: false,
            };
          }

          if (!canReceive(order.status)) {
            throw AppError.conflict(
              `采购单当前状态「${order.status}」不允许登记到货，请先确认采购单`,
              { orderId: id, status: order.status },
            );
          }

          const warehouseId = input.warehouseId?.trim() || order.warehouseId || DEFAULT_WAREHOUSE_ID;
          const now = new Date();

          await client.query(
            `INSERT INTO purchase_receipts
              (id, receipt_number, purchase_order_id, warehouse_id, received_at, operator, note, idempotency_key, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [receiptId, receiptNumber, id, warehouseId, receivedAt, input.operator ?? null, input.note ?? null, idempotencyKey, now],
          );

          const lineRows = await queryRows<Record<string, any>>(
            client,
            'SELECT * FROM purchase_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
            [id],
          );
          const byId = new Map<string, PurchaseOrderLine>();
          const bySku = new Map<string, PurchaseOrderLine>();
          for (const r of lineRows) {
            const line = rowToLine(r);
            byId.set(line.id, line);
            if (!bySku.has(line.sku)) bySku.set(line.sku, line);
          }

          for (const req of input.lines) {
            const qty = Number(req.quantity);
            if (!Number.isFinite(qty) || qty <= 0) {
              throw AppError.validation(`到货数量必须为正数（sku=${req.sku}）`, { field: 'quantity' });
            }

            const line = req.lineId ? byId.get(req.lineId) : bySku.get(String(req.sku ?? '').trim());
            if (!line) {
              throw AppError.validation(`采购单中不存在该明细行（sku=${req.sku}）`, { field: 'sku' });
            }

            const outstanding = roundQtySafe(line.quantity - line.receivedQuantity);
            if (qty > outstanding + 1e-6) {
              throw AppError.validation(
                `到货量超出来单量：${line.sku} 到货 ${qty}，未到 ${outstanding}`,
                { field: 'quantity', sku: line.sku },
              );
            }

            const unitPrice = req.unitPrice === undefined ? line.unitPrice : Number(req.unitPrice);
            const batchNo = req.batchNo ?? line.batchNo ?? null;

            await client.query(
              `INSERT INTO purchase_receipt_lines
                (id, receipt_id, purchase_order_id, line_id, sku, quantity, unit_price, batch_no, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
              [generateId('rcvl'), receiptId, id, line.id, line.sku, toNumeric(qty), toNumeric(unitPrice), batchNo, now],
            );

            // 在途 → 在库（成本按采购单价结转）
            await applyInventoryMovement(client, {
              movementType: 'transit_received',
              sku: line.sku,
              warehouseId,
              quantity: qty,
              unitCost: unitPrice,
              batchNo: batchNo ?? undefined,
              refType: 'purchase_receipt',
              refId: receiptNumber,
              operator: input.operator,
              note: `${order.orderNumber} 到货`,
              productId: line.productId,
              occurredAt: receivedAt,
            });
            warnings.push(...(await collectInventoryWarnings(client, line.sku, warehouseId)));

            await client.query(
              'UPDATE purchase_order_lines SET received_quantity = $1 WHERE id = $2',
              [toNumeric(roundQtySafe(line.receivedQuantity + qty)), line.id],
            );
          }

          // 收口判定：所有行到齐 → 已完成
          const after = await queryRows<{ quantity: string; received_quantity: string }>(
            client,
            'SELECT quantity, received_quantity FROM purchase_order_lines WHERE order_id = $1',
            [id],
          );
          const allReceived =
            after.length > 0 &&
            after.every(
              (r) => fromNumeric(r.received_quantity) + 1e-6 >= fromNumeric(r.quantity),
            );

          let completed = false;
          if (allReceived) {
            assertTransition(PURCHASE_STATE_MACHINE, order.status, 'received');
            await client.query('UPDATE purchase_orders SET status = $1, updated_at = $2 WHERE id = $3', [
              'received',
              now,
              id,
            ]);
            await client.query(
              `INSERT INTO purchase_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
               VALUES ($1, $2, $3, 'received', $4, '到货齐套自动收口', $5)`,
              [generateId('posl'), id, order.status, input.operator ?? null, now],
            );
            completed = true;
          } else if (order.status === 'confirmed') {
            assertTransition(PURCHASE_STATE_MACHINE, order.status, 'partially_received');
            await client.query('UPDATE purchase_orders SET status = $1, updated_at = $2 WHERE id = $3', [
              'partially_received',
              now,
              id,
            ]);
            await client.query(
              `INSERT INTO purchase_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
               VALUES ($1, $2, $3, 'partially_received', $4, '登记到货', $5)`,
              [generateId('posl'), id, order.status, input.operator ?? null, now],
            );
          }

          await completeTradeKey(client, idempotencyKey, { receiptId, receiptNumber, completed });
          return { applied: true, receiptId, completed };
        },
      );

      const receipt = await this.getReceipt(outcome.receiptId);
      if (!receipt) throw AppError.internal('收货单写入后读取失败', { receiptId: outcome.receiptId });
      const order = await this.getOrder(id);
      if (!order) throw AppError.internal('采购单读取失败', { orderId: id });

      return { applied: outcome.applied, receipt, order, completed: outcome.completed, warnings };
    });
  }

  async getReceipt(id: string): Promise<PurchaseReceipt | undefined> {
    return withStorage('getReceipt', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_receipts WHERE id = $1',
        [id],
      );
      if (!row) return undefined;
      const lineRows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_receipt_lines WHERE receipt_id = $1 ORDER BY created_at ASC, id ASC',
        [id],
      );
      return {
        id: row.id,
        receiptNumber: row.receipt_number,
        purchaseOrderId: row.purchase_order_id,
        warehouseId: row.warehouse_id,
        receivedAt: timestampToIso(row.received_at),
        operator: row.operator ?? null,
        note: row.note ?? null,
        createdAt: timestampToIso(row.created_at),
        lines: lineRows.map(rowToReceiptLine),
      };
    });
  }

  async listReceipts(purchaseOrderId: string): Promise<PurchaseReceipt[]> {
    return withStorage('listReceipts', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM purchase_receipts WHERE purchase_order_id = $1 ORDER BY received_at ASC, id ASC',
        [purchaseOrderId],
      );
      return rows.map((row) => ({
        id: row.id,
        receiptNumber: row.receipt_number,
        purchaseOrderId: row.purchase_order_id,
        warehouseId: row.warehouse_id,
        receivedAt: timestampToIso(row.received_at),
        operator: row.operator ?? null,
        note: row.note ?? null,
        createdAt: timestampToIso(row.created_at),
      }));
    });
  }

  async getStats(): Promise<Record<string, number>> {
    return withStorage('getStats', async () => {
      const rows = await queryRows<{ status: string; cnt: string }>(
        pool,
        'SELECT status, COUNT(*)::text AS cnt FROM purchase_orders GROUP BY status',
      );
      const stats: Record<string, number> = { total: 0 };
      for (const r of rows) {
        stats[r.status] = fromNumeric(r.cnt);
        stats.total += fromNumeric(r.cnt);
      }
      return stats;
    });
  }
}

export const purchaseOrderDataManager = new PurchaseOrderDataManager();
