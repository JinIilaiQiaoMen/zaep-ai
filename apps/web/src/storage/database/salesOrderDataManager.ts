/**
 * 销售订单数据服务（PostgreSQL 持久层）
 *
 * 职责：
 *   - 平台订单归集（按 平台+店铺+平台订单号 去重）
 *   - 订单主表 / 行 / 状态流转日志（只追加，不覆盖历史）
 *   - 状态迁移的**库存副作用**：审核通过锁定库存、取消释放锁定
 *
 * 一致性设计：
 *   状态更新、状态日志追加、库存流水写入、幂等占用**在同一个 withTransaction
 *   事务内完成**——任一步失败整体回滚，不会出现「订单已取消但库存没还回去」。
 *   状态迁移先对订单行 SELECT ... FOR UPDATE，避免并发迁移重复触发库存副作用。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import { AppError } from '@/lib/api-utils';
import { createLogger } from '@/lib/logger';
import { roundMoney } from '@/lib/trade/money';
import { assertTransition, StateTransitionError } from '@/lib/trade/state-machine';
import {
  ORDER_STATE_MACHINE,
  isOrderStatus,
  orderInventoryEffects,
  type OrderStatus,
} from '@/lib/trade/order-status';
import { InventoryError, type MovementType } from '@/lib/inventory/ledger-core';
import {
  buildTradeIdempotencyKey,
  completeTradeKey,
  reserveTradeKey,
} from './tradeIdempotency';
import {
  applyInventoryMovement,
  collectInventoryWarnings,
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  timestampToIsoOrNull,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('SalesOrderDataManager');

const DEFAULT_WAREHOUSE_ID = 'wh_main';

/** id 前缀带 13 位补零时间戳 + 进程内计数器：PG 无 rowid，按 id ASC 即写入顺序 */
let idSeq = 0;
function generateId(prefix: string): string {
  idSeq = (idSeq + 1) % 100000;
  return `${prefix}_${String(Date.now()).padStart(13, '0')}_${String(idSeq).padStart(5, '0')}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function generateOrderNumber(): string {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `SO-${ymd}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

// ============================================================
// 类型
// ============================================================

export interface SalesOrderLine {
  id: string;
  orderId: string;
  sku: string;
  productId: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  createdAt: string;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  channel: string;
  shopId: string;
  channelOrderNo: string;
  customerId: string;
  customerName: string;
  currency: string;
  exchangeRate: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: string;
  warehouseId: string | null;
  shippingAddress: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  lines?: SalesOrderLine[];
}

export interface OrderStatusLog {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  operator: string | null;
  note: string | null;
  createdAt: string;
}

export interface SalesOrderLineInput {
  sku: string;
  productId?: string;
  productName?: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateSalesOrderInput {
  orderNumber?: string;
  channel?: string;
  shopId?: string;
  channelOrderNo?: string;
  customerId?: string;
  customerName?: string;
  currency?: string;
  exchangeRate?: number;
  warehouseId?: string;
  shippingAddress?: string;
  notes?: string;
  lines: SalesOrderLineInput[];
  operator?: string;
}

export interface TransitionOrderInput {
  toStatus: OrderStatus;
  operator?: string;
  note?: string;
}

export interface TransitionOrderResult {
  applied: boolean;
  order: SalesOrder;
  /** 本次触发的库存变动类型（空数组表示无副作用） */
  inventoryEffects: MovementType[];
  /** 库存记账后出现的告警（如负库存），不阻断 */
  warnings: string[];
}

export interface SalesOrderFilter {
  status?: OrderStatus;
  channel?: string;
  customerId?: string;
  sku?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

// ============================================================
// 工具
// ============================================================

/** 统一错误语义：AppError/领域错误原样，其余归为 503，避免静默成功 */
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
    logger.error(`订单存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`订单存储不可用：${op}`);
  }
}

function rowToOrder(row: Record<string, any>): SalesOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    channel: row.channel ?? 'internal',
    shopId: row.shop_id ?? '',
    channelOrderNo: row.channel_order_no ?? '',
    customerId: row.customer_id ?? '',
    customerName: row.customer_name ?? '',
    currency: row.currency ?? 'CNY',
    exchangeRate: fromNumeric(row.exchange_rate) || 1,
    totalAmount: fromNumeric(row.total_amount),
    status: isOrderStatus(row.status) ? row.status : 'pending_review',
    paymentStatus: row.payment_status ?? 'unpaid',
    warehouseId: row.warehouse_id ?? null,
    shippingAddress: row.shipping_address ?? '',
    notes: row.notes ?? '',
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

function rowToLine(row: Record<string, any>): SalesOrderLine {
  return {
    id: row.id,
    orderId: row.order_id,
    sku: row.sku,
    productId: row.product_id ?? null,
    productName: row.product_name ?? '',
    quantity: fromNumeric(row.quantity),
    unitPrice: fromNumeric(row.unit_price),
    amount: fromNumeric(row.amount),
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToStatusLog(row: Record<string, any>): OrderStatusLog {
  return {
    id: row.id,
    orderId: row.order_id,
    fromStatus: isOrderStatus(row.from_status) ? row.from_status : null,
    toStatus: row.to_status,
    operator: row.operator ?? null,
    note: row.note ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

// ============================================================
// SalesOrderDataManager
// ============================================================

export class SalesOrderDataManager {
  private async loadLines(orderId: string): Promise<SalesOrderLine[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM sales_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
      [orderId],
    );
    return rows.map(rowToLine);
  }

  async getOrder(id: string): Promise<SalesOrder | undefined> {
    return withStorage('getOrder', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM sales_orders WHERE id = $1',
        [id],
      );
      if (!row) return undefined;
      const order = rowToOrder(row);
      order.lines = await this.loadLines(id);
      return order;
    });
  }

  async getOrderByNumber(orderNumber: string): Promise<SalesOrder | undefined> {
    return withStorage('getOrderByNumber', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM sales_orders WHERE order_number = $1',
        [orderNumber],
      );
      if (!row) return undefined;
      const order = rowToOrder(row);
      order.lines = await this.loadLines(String(row.id));
      return order;
    });
  }

  async getStatusLog(orderId: string): Promise<OrderStatusLog[]> {
    return withStorage('getStatusLog', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM sales_order_status_log WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
        [orderId],
      );
      return rows.map(rowToStatusLog);
    });
  }

  async listOrders(filter: SalesOrderFilter = {}): Promise<SalesOrder[]> {
    return withStorage('listOrders', async () => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (filter.status) {
        params.push(filter.status);
        conditions.push(`o.status = $${params.length}`);
      }
      if (filter.channel) {
        params.push(filter.channel);
        conditions.push(`o.channel = $${params.length}`);
      }
      if (filter.customerId) {
        params.push(filter.customerId);
        conditions.push(`o.customer_id = $${params.length}`);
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
          `EXISTS (SELECT 1 FROM sales_order_lines l WHERE l.order_id = o.id AND l.sku = $${params.length})`,
        );
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Number(filter.limit) || 100, 1), 500);
      const offset = Math.max(Number(filter.offset) || 0, 0);
      params.push(limit, offset);

      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT o.* FROM sales_orders o ${where}
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return rows.map(rowToOrder);
    });
  }

  /**
   * 归集一条订单（内部或平台来源）。
   *
   * 幂等：
   *   - 平台订单：幂等键 = channel + shopId + channelOrderNo（同一平台订单只入池一次）
   *   - 内部订单：幂等键 = 内部单号
   * 命中幂等键时直接返回已存在订单，不重复建单、不重复锁库存。
   */
  async createOrder(input: CreateSalesOrderInput): Promise<{ created: boolean; order: SalesOrder }> {
    return withStorage('createOrder', async () => {
      if (!Array.isArray(input.lines) || input.lines.length === 0) {
        throw AppError.validation('订单至少需要一行明细', { field: 'lines' });
      }
      for (const line of input.lines) {
        if (!line?.sku || typeof line.sku !== 'string' || line.sku.trim() === '') {
          throw AppError.validation('订单行缺少 sku', { field: 'sku' });
        }
        if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
          throw AppError.validation(`订单行 ${line.sku} 数量必须为正数`, { field: 'quantity' });
        }
        if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
          throw AppError.validation(`订单行 ${line.sku} 单价必须为非负数`, { field: 'unitPrice' });
        }
      }

      const channel = input.channel?.trim() || 'internal';
      const shopId = input.shopId?.trim() || '';
      const channelOrderNo = input.channelOrderNo?.trim() || '';
      const orderNumber = input.orderNumber?.trim() || generateOrderNumber();

      const idempotencyKey = buildTradeIdempotencyKey(
        'order',
        channel,
        shopId,
        channelOrderNo || orderNumber,
      );

      const now = new Date();
      const orderId = generateId('so');
      const warehouseId = input.warehouseId?.trim() || DEFAULT_WAREHOUSE_ID;

      const created = await withTransaction(async (client): Promise<{ created: boolean; orderId: string }> => {
        const reservation = await reserveTradeKey(client, {
          key: idempotencyKey,
          scope: 'order',
          refType: 'sales_order',
          refId: channelOrderNo || orderNumber,
        });

        if (!reservation.reserved) {
          const hit = await queryOne<{ id: string }>(
            client,
            `SELECT id FROM sales_orders
             WHERE order_number = $1 OR (channel = $2 AND shop_id = $3 AND channel_order_no = $4)
             LIMIT 1`,
            [orderNumber, channel, shopId, channelOrderNo],
          );
          return {
            created: false,
            orderId: hit?.id ?? String(reservation.existing?.refId ?? ''),
          };
        }

        const totalAmount = roundMoney(
          input.lines.reduce((s, l) => s + roundMoney(l.quantity * l.unitPrice), 0),
        );

        await client.query(
          `INSERT INTO sales_orders
            (id, order_number, channel, shop_id, channel_order_no, customer_id, customer_name,
             currency, exchange_rate, total_amount, status, payment_status, warehouse_id,
             shipping_address, notes, idempotency_key, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending_review', 'unpaid', $11, $12, $13, $14, $15, $15)`,
          [
            orderId,
            orderNumber,
            channel,
            shopId,
            channelOrderNo,
            input.customerId ?? '',
            input.customerName ?? '',
            input.currency ?? 'CNY',
            toNumeric(Number(input.exchangeRate) > 0 ? Number(input.exchangeRate) : 1),
            toNumeric(totalAmount),
            warehouseId,
            input.shippingAddress ?? '',
            input.notes ?? '',
            idempotencyKey,
            now,
          ],
        );

        for (const line of input.lines) {
          await client.query(
            `INSERT INTO sales_order_lines
              (id, order_id, sku, product_id, product_name, quantity, unit_price, amount, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              generateId('sol'),
              orderId,
              line.sku.trim(),
              line.productId ?? null,
              line.productName ?? '',
              toNumeric(line.quantity),
              toNumeric(line.unitPrice),
              toNumeric(roundMoney(line.quantity * line.unitPrice)),
              now,
            ],
          );
        }

        await client.query(
          `INSERT INTO sales_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
           VALUES ($1, $2, NULL, 'pending_review', $3, '订单创建', $4)`,
          [generateId('sosl'), orderId, input.operator ?? null, now],
        );

        await completeTradeKey(client, idempotencyKey, { orderId, orderNumber });
        return { created: true, orderId };
      });

      const order = await this.getOrder(created.orderId);
      if (!order) {
        throw AppError.internal('订单写入后读取失败', { orderId: created.orderId });
      }
      if (!created.created) {
        logger.info('订单命中幂等键，未重复建单', { idempotencyKey, orderNumber });
      }
      return { created: created.created, order };
    });
  }

  /**
   * 迁移订单状态。
   *
   * 一个事务内完成：行锁 → 状态机校验 → 更新主表 → 追加状态日志 → 库存副作用
   * （审核通过锁库存 / 取消释放锁定）。
   */
  async transitionOrder(id: string, input: TransitionOrderInput): Promise<TransitionOrderResult> {
    return withStorage('transitionOrder', async () => {
      if (!isOrderStatus(input.toStatus)) {
        throw AppError.validation(`未知订单状态：${String(input.toStatus)}`, { field: 'toStatus' });
      }

      const warnings: string[] = [];

      const result = await withTransaction(async (client): Promise<{ effects: MovementType[] }> => {
        // 固定行锁顺序：单订单行锁（并发迁移串行化）
        const row = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM sales_orders WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (!row) {
          throw AppError.notFound('订单不存在', { orderId: id });
        }
        const current = rowToOrder(row);
        assertTransition(ORDER_STATE_MACHINE, current.status, input.toStatus);

        const now = new Date();
        await client.query('UPDATE sales_orders SET status = $1, updated_at = $2 WHERE id = $3', [
          input.toStatus,
          now,
          id,
        ]);
        await client.query(
          `INSERT INTO sales_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            generateId('sosl'),
            id,
            current.status,
            input.toStatus,
            input.operator ?? null,
            input.note ?? null,
            now,
          ],
        );

        const effects = orderInventoryEffects(current.status, input.toStatus);
        if (effects.length > 0) {
          const lineRows = await queryRows<Record<string, any>>(
            client,
            'SELECT * FROM sales_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
            [id],
          );
          const warehouseId = current.warehouseId || DEFAULT_WAREHOUSE_ID;

          for (const movementType of effects) {
            for (const lineRow of lineRows) {
              const line = rowToLine(lineRow);
              await applyInventoryMovement(client, {
                movementType,
                sku: line.sku,
                warehouseId,
                quantity: line.quantity,
                refType: 'sales_order',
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
      if (!order) throw AppError.internal('订单状态更新后读取失败', { orderId: id });

      return {
        applied: true,
        order,
        inventoryEffects: result.effects,
        warnings,
      };
    });
  }

  async getStats(): Promise<Record<string, number>> {
    return withStorage('getStats', async () => {
      const rows = await queryRows<{ status: string; cnt: string }>(
        pool,
        'SELECT status, COUNT(*)::text AS cnt FROM sales_orders GROUP BY status',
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

export const salesOrderDataManager = new SalesOrderDataManager();
