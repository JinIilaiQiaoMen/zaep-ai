/**
 * 销售订单状态机
 *
 * 主链：待审核 → 待处理 → 配货中 → 已发货 → 已完成
 * 旁路：已取消 / 已退款 / 异常
 *
 * 设计要点：
 *   - 状态**只前进不回退**，且必须沿合法边迁移；跨状态直改一律拒绝。
 *   - 「异常」是可回归状态：人工复核后要么回到待处理继续履约，要么取消。
 *   - 已取消 / 已退款为终态，避免"退款后再发货"这类账实冲突。
 */

import type { MovementType } from '../inventory/ledger-core';
import type { StateMachine } from './state-machine';

export const ORDER_STATUSES = [
  'pending_review',
  'pending_process',
  'picking',
  'shipped',
  'completed',
  'cancelled',
  'refunded',
  'exception',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_review: '待审核',
  pending_process: '待处理',
  picking: '配货中',
  shipped: '已发货',
  completed: '已完成',
  cancelled: '已取消',
  refunded: '已退款',
  exception: '异常',
};

export const ORDER_STATE_MACHINE: StateMachine<OrderStatus> = {
  name: '销售订单',
  states: ORDER_STATUSES,
  initial: 'pending_review',
  terminal: ['cancelled', 'refunded'],
  transitions: {
    pending_review: ['pending_process', 'cancelled', 'exception'],
    pending_process: ['picking', 'cancelled', 'exception'],
    picking: ['shipped', 'cancelled', 'exception'],
    shipped: ['completed', 'refunded', 'exception'],
    completed: ['refunded'],
    exception: ['pending_process', 'cancelled'],
    cancelled: [],
    refunded: [],
  },
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

/**
 * 该状态是否「占用库存」——即订单已锁定/预占库存。
 * 用于取消/退款时决定是否要释放锁定，避免漏还库存。
 */
export function occupiesStock(status: OrderStatus): boolean {
  return status === 'pending_process' || status === 'picking' || status === 'exception';
}

/** 该状态是否已产生实际出库（发货后不可再释放锁定，只能走退货入库） */
export function hasShipped(status: OrderStatus): boolean {
  return status === 'shipped' || status === 'completed';
}

/**
 * 订单状态迁移触发的库存副作用（返回需写入的库存变动类型）。
 *
 * - 待审核 → 待处理：审核通过，锁定（预占）库存
 * - 待处理/配货中/异常 → 已取消：释放锁定，把货还给可用
 * - 已发货之后的状态迁移：不再动锁定（货已实际出库），
 *   退款走退货入库（return_in），由退货流程负责
 */
export function orderInventoryEffects(from: OrderStatus, to: OrderStatus): MovementType[] {
  if (to === 'pending_process' && from === 'pending_review') return ['sale_reserve'];
  if (to === 'cancelled' && occupiesStock(from)) return ['sale_release'];
  return [];
}
