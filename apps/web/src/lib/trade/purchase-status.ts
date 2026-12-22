/**
 * 采购单状态机
 *
 * 主链：草稿 → 待审 → 已确认 → 部分到货 → 已完成
 * 旁路：已取消；「待审」被驳回时退回草稿。
 *
 * 与库存的联动：只有「已确认」及之后的状态才允许登记到货入库，
 * 避免未确认的采购单提前把货记进在库。
 */

import type { StateMachine } from './state-machine';

export const PURCHASE_STATUSES = [
  'draft',
  'pending_approval',
  'confirmed',
  'partially_received',
  'received',
  'cancelled',
] as const;

export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  draft: '草稿',
  pending_approval: '待审',
  confirmed: '已确认',
  partially_received: '部分到货',
  received: '已完成',
  cancelled: '已取消',
};

export const PURCHASE_STATE_MACHINE: StateMachine<PurchaseStatus> = {
  name: '采购单',
  states: PURCHASE_STATUSES,
  initial: 'draft',
  terminal: ['received', 'cancelled'],
  transitions: {
    draft: ['pending_approval', 'cancelled'],
    pending_approval: ['confirmed', 'draft', 'cancelled'],
    confirmed: ['partially_received', 'received', 'cancelled'],
    partially_received: ['received', 'cancelled'],
    received: [],
    cancelled: [],
  },
};

export function isPurchaseStatus(value: unknown): value is PurchaseStatus {
  return typeof value === 'string' && (PURCHASE_STATUSES as readonly string[]).includes(value);
}

/** 是否允许登记到货入库：已确认之后（含部分到货）才可收货 */
export function canReceive(status: PurchaseStatus): boolean {
  return status === 'confirmed' || status === 'partially_received';
}
