/**
 * 履约 / 发货单数据服务（PostgreSQL 持久层）
 *
 * 职责：
 *   - 按销售订单生成发货单（可指定部分行）
 *   - 发货单状态流转（待拣货 → 拣货中 → 已打包 → 已发货 → 已签收；异常 / 退回 / 取消）
 *   - 与库存联动：到达「已发货」执行「锁定出库」(ship_reserved)；
 *     到达「已退回」执行「退货入库」(return_in)
 *   - 与订单联动：发货成功时把处于「配货中」的订单推进到「已发货」
 *
 * 一致性设计：
 *   发货单状态、状态日志、库存流水、订单状态推进、幂等占用在**同一 withTransaction
 *   事务**内完成；任一步失败整体回滚，不会出现「货已出库但发货单还停在待拣货」。
 *   固定行锁顺序：先锁发货单，再锁订单（订单迁移只锁订单，不会反向成环）。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import { AppError } from '@/lib/api-utils';
import { createLogger } from '@/lib/logger';
import { assertTransition, canTransition, StateTransitionError } from '@/lib/trade/state-machine';
import {
  SHIPMENT_STATE_MACHINE,
  isShipmentStatus,
  type ShipmentStatus,
} from '@/lib/trade/shipment-status';
import { ORDER_STATE_MACHINE, isOrderStatus, type OrderStatus } from '@/lib/trade/order-status';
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

const logger = createLogger('ShipmentDataManager');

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
    logger.error(`履约存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`履约存储不可用：${op}`);
  }
}

// ============================================================
// 类型
// ============================================================

export interface ShipmentLine {
  id: string;
  shipmentId: string;
  orderLineId: string | null;
  sku: string;
  quantity: number;
  createdAt: string;
}

export interface Shipment {
  id: string;
  shipmentNumber: string;
  orderId: string;
  orderNumber: string;
  warehouseId: string;
  carrier: string;
  trackingNo: string;
  status: ShipmentStatus;
  shippedAt: string | null;
  deliveredAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  lines?: ShipmentLine[];
}

export interface TrackingEvent {
  id: string;
  shipmentId: string;
  trackingNo: string;
  status: string;
  description: string;
  occurredAt: string;
  createdAt: string;
}

export interface CreateShipmentInput {
  orderId: string;
  warehouseId?: string;
  carrier?: string;
  trackingNo?: string;
  notes?: string;
  /** 指定发货行；缺省按订单全部明细生成 */
  lines?: Array<{ sku: string; quantity: number; orderLineId?: string }>;
  operator?: string;
}

export interface TransitionShipmentInput {
  toStatus: ShipmentStatus;
  carrier?: string;
  trackingNo?: string;
  operator?: string;
  note?: string;
}

export interface TransitionShipmentResult {
  applied: boolean;
  shipment: Shipment;
  inventoryEffects: MovementType[];
  /** 联动推进的订单状态（未联动为 null） */
  orderStatusSynced: OrderStatus | null;
  warnings: string[];
}

export interface ShipmentFilter {
  status?: ShipmentStatus;
  orderId?: string;
  orderNumber?: string;
  trackingNo?: string;
  limit?: number;
  offset?: number;
}

// ============================================================
// 映射
// ============================================================

function rowToShipment(row: Record<string, any>): Shipment {
  return {
    id: row.id,
    shipmentNumber: row.shipment_number,
    orderId: row.order_id,
    orderNumber: row.order_number,
    warehouseId: row.warehouse_id,
    carrier: row.carrier ?? '',
    trackingNo: row.tracking_no ?? '',
    status: isShipmentStatus(row.status) ? row.status : 'pending',
    shippedAt: timestampToIsoOrNull(row.shipped_at),
    deliveredAt: timestampToIsoOrNull(row.delivered_at),
    notes: row.notes ?? '',
    createdAt: timestampToIso(row.created_at),
    updatedAt: timestampToIso(row.updated_at),
  };
}

function rowToShipmentLine(row: Record<string, any>): ShipmentLine {
  return {
    id: row.id,
    shipmentId: row.shipment_id,
    orderLineId: row.order_line_id ?? null,
    sku: row.sku,
    quantity: fromNumeric(row.quantity),
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToTrackingEvent(row: Record<string, any>): TrackingEvent {
  return {
    id: row.id,
    shipmentId: row.shipment_id,
    trackingNo: row.tracking_no ?? '',
    status: row.status,
    description: row.description ?? '',
    occurredAt: timestampToIso(row.occurred_at),
    createdAt: timestampToIso(row.created_at),
  };
}

/** 发货单状态迁移对库存的副作用 */
function shipmentInventoryEffects(from: ShipmentStatus, to: ShipmentStatus): MovementType[] {
  if (to === 'shipped') return ['ship_reserved'];
  if (to === 'returned') return ['return_in'];
  return [];
}

// ============================================================
// ShipmentDataManager
// ============================================================

export class ShipmentDataManager {
  private async loadLines(shipmentId: string): Promise<ShipmentLine[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM shipment_lines WHERE shipment_id = $1 ORDER BY created_at ASC, id ASC',
      [shipmentId],
    );
    return rows.map(rowToShipmentLine);
  }

  async getShipment(id: string): Promise<Shipment | undefined> {
    return withStorage('getShipment', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM shipments WHERE id = $1',
        [id],
      );
      if (!row) return undefined;
      const shipment = rowToShipment(row);
      shipment.lines = await this.loadLines(id);
      return shipment;
    });
  }

  async listShipments(filter: ShipmentFilter = {}): Promise<Shipment[]> {
    return withStorage('listShipments', async () => {
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (filter.status) {
        params.push(filter.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filter.orderId) {
        params.push(filter.orderId);
        conditions.push(`order_id = $${params.length}`);
      }
      if (filter.orderNumber) {
        params.push(filter.orderNumber);
        conditions.push(`order_number = $${params.length}`);
      }
      if (filter.trackingNo) {
        params.push(filter.trackingNo);
        conditions.push(`tracking_no = $${params.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Number(filter.limit) || 100, 1), 500);
      const offset = Math.max(Number(filter.offset) || 0, 0);
      params.push(limit, offset);

      const rows = await queryRows<Record<string, any>>(
        pool,
        `SELECT * FROM shipments ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );
      return rows.map(rowToShipment);
    });
  }

  async getTrackingEvents(shipmentId: string): Promise<TrackingEvent[]> {
    return withStorage('getTrackingEvents', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM tracking_events WHERE shipment_id = $1 ORDER BY occurred_at ASC, id ASC',
        [shipmentId],
      );
      return rows.map(rowToTrackingEvent);
    });
  }

  /**
   * 按订单生成发货单。
   * 幂等：同一订单存在「未终结」的发货单时直接复用，避免重复建单导致重复出库。
   */
  async createShipment(input: CreateShipmentInput): Promise<{ created: boolean; shipment: Shipment }> {
    return withStorage('createShipment', async () => {
      if (!input?.orderId || String(input.orderId).trim() === '') {
        throw AppError.validation('缺少订单 id', { field: 'orderId' });
      }

      const orderRow = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM sales_orders WHERE id = $1',
        [input.orderId],
      );
      if (!orderRow) throw AppError.notFound('销售订单不存在', { orderId: input.orderId });

      const idempotencyKey = buildTradeIdempotencyKey('shipment', input.orderId);
      const shipmentId = generateId('shp');
      const shipmentNumber = generateBusinessNumber('SHP');
      const now = new Date();

      const created = await withTransaction(
        async (client): Promise<{ created: boolean; shipmentId: string }> => {
          // 已有未终结发货单 → 复用，不重复建单（并发下由幂等键兜底）
          const active = await queryOne<{ id: string }>(
            client,
            `SELECT id FROM shipments
             WHERE order_id = $1 AND status NOT IN ('returned', 'cancelled')
             ORDER BY created_at DESC, id DESC LIMIT 1`,
            [input.orderId],
          );
          if (active) return { created: false, shipmentId: active.id };

          const reservation = await reserveTradeKey(client, {
            key: idempotencyKey,
            scope: 'shipment',
            refType: 'shipment',
            refId: input.orderId,
          });
          if (!reservation.reserved) {
            const hit = await queryOne<{ id: string }>(
              client,
              'SELECT id FROM shipments WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
              [input.orderId],
            );
            return {
              created: false,
              shipmentId: hit?.id ?? String(reservation.existing?.refId ?? ''),
            };
          }

          const warehouseId =
            input.warehouseId?.trim() || orderRow.warehouse_id || DEFAULT_WAREHOUSE_ID;

          await client.query(
            `INSERT INTO shipments
              (id, shipment_number, order_id, order_number, warehouse_id, carrier, tracking_no,
               status, shipped_at, delivered_at, notes, idempotency_key, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', NULL, NULL, $8, $9, $10, $10)`,
            [
              shipmentId,
              shipmentNumber,
              input.orderId,
              orderRow.order_number,
              warehouseId,
              input.carrier ?? '',
              input.trackingNo ?? '',
              input.notes ?? '',
              idempotencyKey,
              now,
            ],
          );

          // 发货行：显式指定则按指定行，否则取订单全部明细
          const orderLines = await queryRows<Record<string, any>>(
            client,
            'SELECT * FROM sales_order_lines WHERE order_id = $1 ORDER BY created_at ASC, id ASC',
            [input.orderId],
          );

          if (input.lines && input.lines.length > 0) {
            for (const l of input.lines) {
              const qty = Number(l.quantity);
              if (!Number.isFinite(qty) || qty <= 0) {
                throw AppError.validation(`发货行数量必须为正数（sku=${l.sku}）`, { field: 'quantity' });
              }
              const match = l.orderLineId
                ? orderLines.find((o) => o.id === l.orderLineId)
                : orderLines.find((o) => o.sku === l.sku);
              await client.query(
                `INSERT INTO shipment_lines (id, shipment_id, order_line_id, sku, quantity, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [generateId('shpl'), shipmentId, match?.id ?? null, String(l.sku).trim(), toNumeric(qty), now],
              );
            }
          } else {
            if (orderLines.length === 0) {
              throw AppError.validation('订单没有可发货的明细行', { field: 'orderId' });
            }
            for (const o of orderLines) {
              await client.query(
                `INSERT INTO shipment_lines (id, shipment_id, order_line_id, sku, quantity, created_at)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [generateId('shpl'), shipmentId, o.id, o.sku, toNumeric(fromNumeric(o.quantity)), now],
              );
            }
          }

          await completeTradeKey(client, idempotencyKey, { shipmentId, shipmentNumber });
          return { created: true, shipmentId };
        },
      );

      const shipment = await this.getShipment(created.shipmentId);
      if (!shipment) throw AppError.internal('发货单写入后读取失败', { shipmentId: created.shipmentId });
      if (!created.created) logger.info('订单已存在未终结发货单，复用', { orderId: input.orderId });
      return { created: created.created, shipment };
    });
  }

  /**
   * 迁移发货单状态。
   * 同一事务内：行锁 → 状态机校验 → 更新主表 → 日志 → 库存副作用 → 订单状态联动。
   */
  async transitionShipment(
    id: string,
    input: TransitionShipmentInput,
  ): Promise<TransitionShipmentResult> {
    return withStorage('transitionShipment', async () => {
      if (!isShipmentStatus(input.toStatus)) {
        throw AppError.validation(`未知发货单状态：${String(input.toStatus)}`, { field: 'toStatus' });
      }

      const warnings: string[] = [];

      const result = await withTransaction(
        async (client): Promise<{ effects: MovementType[]; synced: OrderStatus | null }> => {
          const row = await queryOne<Record<string, any>>(
            client,
            'SELECT * FROM shipments WHERE id = $1 FOR UPDATE',
            [id],
          );
          if (!row) throw AppError.notFound('发货单不存在', { shipmentId: id });
          const current = rowToShipment(row);
          assertTransition(SHIPMENT_STATE_MACHINE, current.status, input.toStatus);

          const now = new Date();
          const carrier = input.carrier?.trim() || current.carrier;
          const trackingNo = input.trackingNo?.trim() || current.trackingNo;

          if (input.toStatus === 'shipped' && (!carrier || !trackingNo)) {
            throw AppError.validation('发货前必须填写承运商与物流单号', {
              field: !carrier ? 'carrier' : 'trackingNo',
            });
          }

          const shippedAt = input.toStatus === 'shipped' ? now : current.shippedAt || null;
          const deliveredAt = input.toStatus === 'delivered' ? now : current.deliveredAt || null;

          await client.query(
            `UPDATE shipments
             SET status = $1, carrier = $2, tracking_no = $3, shipped_at = $4, delivered_at = $5, updated_at = $6
             WHERE id = $7`,
            [input.toStatus, carrier, trackingNo, shippedAt, deliveredAt, now, id],
          );

          await client.query(
            `INSERT INTO tracking_events (id, shipment_id, tracking_no, status, description, occurred_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $6)`,
            [
              generateId('trk'),
              id,
              trackingNo,
              input.toStatus,
              input.note ?? `状态变更为「${input.toStatus}」`,
              now,
            ],
          );

          const effects = shipmentInventoryEffects(current.status, input.toStatus);
          if (effects.length > 0) {
            const lineRows = await queryRows<Record<string, any>>(
              client,
              'SELECT * FROM shipment_lines WHERE shipment_id = $1 ORDER BY created_at ASC, id ASC',
              [id],
            );
            const warehouseId = current.warehouseId || DEFAULT_WAREHOUSE_ID;

            for (const movementType of effects) {
              for (const lineRow of lineRows) {
                const line = rowToShipmentLine(lineRow);
                if (line.quantity <= 0) continue;
                await applyInventoryMovement(client, {
                  movementType,
                  sku: line.sku,
                  warehouseId,
                  quantity: line.quantity,
                  refType: 'shipment',
                  refId: current.shipmentNumber,
                  operator: input.operator,
                  note: `${current.shipmentNumber} ${input.toStatus}`,
                });
                warnings.push(...(await collectInventoryWarnings(client, line.sku, warehouseId)));
              }
            }
          }

          // 订单联动：发货成功时把「配货中」的订单推进到「已发货」
          let synced: OrderStatus | null = null;
          if (input.toStatus === 'shipped') {
            const orderRow = await queryOne<Record<string, any>>(
              client,
              'SELECT * FROM sales_orders WHERE id = $1 FOR UPDATE',
              [current.orderId],
            );
            const orderStatus: OrderStatus = isOrderStatus(orderRow?.status)
              ? orderRow!.status
              : 'pending_review';
            if (canTransition(ORDER_STATE_MACHINE, orderStatus, 'shipped')) {
              await client.query('UPDATE sales_orders SET status = $1, updated_at = $2 WHERE id = $3', [
                'shipped',
                now,
                current.orderId,
              ]);
              await client.query(
                `INSERT INTO sales_order_status_log (id, order_id, from_status, to_status, operator, note, created_at)
                 VALUES ($1, $2, $3, 'shipped', $4, $5, $6)`,
                [
                  generateId('sosl'),
                  current.orderId,
                  orderStatus,
                  input.operator ?? null,
                  `发货单 ${current.shipmentNumber} 已发货`,
                  now,
                ],
              );
              synced = 'shipped';
            } else if (orderStatus !== 'shipped' && orderStatus !== 'completed') {
              warnings.push(
                `订单 ${current.orderNumber} 当前状态「${orderStatus}」无法联动为「已发货」，请人工确认`,
              );
            }
          }

          return { effects, synced };
        },
      );

      const shipment = await this.getShipment(id);
      if (!shipment) throw AppError.internal('发货单状态更新后读取失败', { shipmentId: id });

      return {
        applied: true,
        shipment,
        inventoryEffects: result.effects,
        orderStatusSynced: result.synced,
        warnings,
      };
    });
  }

  async addTrackingEvent(
    shipmentId: string,
    input: { status: string; description?: string; occurredAt?: string },
  ): Promise<TrackingEvent> {
    return withStorage('addTrackingEvent', async () => {
      const row = await queryOne<{ tracking_no: string }>(
        pool,
        'SELECT tracking_no FROM shipments WHERE id = $1',
        [shipmentId],
      );
      if (!row) throw AppError.notFound('发货单不存在', { shipmentId });

      const status = String(input?.status ?? '').trim();
      if (!status) throw AppError.validation('物流事件缺少 status', { field: 'status' });

      const now = new Date();
      const id = generateId('trk');
      const occurredAt = input.occurredAt?.trim() || now.toISOString();
      await pool.query(
        `INSERT INTO tracking_events (id, shipment_id, tracking_no, status, description, occurred_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, shipmentId, row.tracking_no ?? '', status, input.description ?? '', occurredAt, now],
      );

      const inserted = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM tracking_events WHERE id = $1',
        [id],
      );
      if (!inserted) throw AppError.internal('物流事件写入后读取失败', { id });
      return rowToTrackingEvent(inserted);
    });
  }

  async getStats(): Promise<Record<string, number>> {
    return withStorage('getStats', async () => {
      const rows = await queryRows<{ status: string; cnt: string }>(
        pool,
        'SELECT status, COUNT(*)::text AS cnt FROM shipments GROUP BY status',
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

export const shipmentDataManager = new ShipmentDataManager();
