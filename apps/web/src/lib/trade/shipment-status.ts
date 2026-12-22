/**
 * 履约 / 发货单状态机
 *
 * 主链：待拣货 → 拣货中 → 已打包 → 已发货 → 已签收
 * 旁路：异常 / 已退回 / 已取消
 *
 * 与库存的联动：状态到达「已发货」时必须回填物流单号与承运商，
 * 并触发平台回传；「已退回」触发退货入库（return_in）。
 */

import type { StateMachine } from './state-machine';

export const SHIPMENT_STATUSES = [
  'pending',
  'picking',
  'packed',
  'shipped',
  'delivered',
  'exception',
  'returned',
  'cancelled',
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  pending: '待拣货',
  picking: '拣货中',
  packed: '已打包',
  shipped: '已发货',
  delivered: '已签收',
  exception: '异常',
  returned: '已退回',
  cancelled: '已取消',
};

export const SHIPMENT_STATE_MACHINE: StateMachine<ShipmentStatus> = {
  name: '发货单',
  states: SHIPMENT_STATUSES,
  initial: 'pending',
  terminal: ['returned', 'cancelled'],
  transitions: {
    pending: ['picking', 'cancelled', 'exception'],
    picking: ['packed', 'cancelled', 'exception'],
    packed: ['shipped', 'cancelled', 'exception'],
    shipped: ['delivered', 'returned', 'exception'],
    delivered: ['returned'],
    exception: ['pending', 'cancelled', 'returned'],
    returned: [],
    cancelled: [],
  },
};

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
  return typeof value === 'string' && (SHIPMENT_STATUSES as readonly string[]).includes(value);
}

/** 是否已实际出库（发货之后）——决定异常处置走"释放锁定"还是"退货入库" */
export function isOutboundDone(status: ShipmentStatus): boolean {
  return status === 'shipped' || status === 'delivered' || status === 'returned';
}
