/**
 * 财务对账 / 回款核销（纯领域逻辑，零 IO）
 *
 * 场景：平台结算单（回款）与订单应收逐笔匹配。支持部分核销与差异挂账，
 * 差异必须分类，否则无法定位责任：
 *   - time_lag           时间差：订单已产生但尚未到结算周期，属正常滞后
 *   - amount_diff        金额差：金额对不上，需查佣金/退款/汇率
 *   - missing_settlement 缺失：订单超出结算窗口仍无回款
 *   - missing_order      缺失：有回款但找不到对应订单（可能是漏记订单）
 *
 * 金额先归一到分再比对，避免浮点尾差被误判为金额差。
 */

import { roundMoney } from './money';

export type MatchDiffType =
  | 'time_lag'
  | 'amount_diff'
  | 'missing_settlement'
  | 'missing_order';

export const MATCH_DIFF_LABELS: Record<MatchDiffType, string> = {
  time_lag: '时间差',
  amount_diff: '金额差',
  missing_settlement: '订单缺回款',
  missing_order: '回款缺订单',
};

export interface OrderReceivable {
  orderNumber: string;
  /** 应收金额（本位币） */
  amount: number;
  /** 订单发生时间 ISO */
  occurredAt: string;
}

export interface SettlementRecord {
  orderNumber: string;
  /** 实收金额（本位币） */
  amount: number;
  /** 结算时间 ISO */
  settledAt: string;
}

export interface MatchItem {
  orderNumber: string;
  orderAmount: number | null;
  settledAmount: number | null;
  /** orderAmount - settledAmount（单侧缺失时按 0 补齐后计算） */
  diff: number;
  matched: boolean;
  diffType?: MatchDiffType;
  note: string;
}

export interface MatchStats {
  total: number;
  matchedCount: number;
  diffCount: number;
  /** 未匹配金额 / 总结算金额 */
  diffRate: number;
  unmatchedAmount: number;
  totalSettledAmount: number;
}

export interface ReconcileOptions {
  /** 比对基准时间（默认当前时间），用于判定是否超出结算窗口 */
  asOf?: string | Date;
  /** 结算窗口天数：订单发生超过该天数仍未回款，才算 missing_settlement */
  lagDays?: number;
  /** 金额比对容差（元），默认 1 分 */
  epsilon?: number;
}

export interface ReconcileResult {
  items: MatchItem[];
  stats: MatchStats;
}

function toTime(value: string | Date | undefined): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const t = Date.parse(value);
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

function groupByOrderNumber<T extends { orderNumber: string }>(rows: readonly T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = String(row?.orderNumber ?? '').trim();
    if (!key) continue;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

/**
 * 逐笔匹配订单应收与平台结算。
 * 返回明细与汇总统计（含 diffRate，供灰度闸门使用）。
 */
export function reconcileSettlements(
  receivables: readonly OrderReceivable[],
  settlements: readonly SettlementRecord[],
  options: ReconcileOptions = {}
): ReconcileResult {
  const asOf = toTime(options.asOf ?? new Date());
  const lagMs = Math.max(0, options.lagDays ?? 30) * 24 * 60 * 60 * 1000;
  const epsilon = options.epsilon ?? 0.01;

  const orderMap = groupByOrderNumber(receivables);
  const settleMap = groupByOrderNumber(settlements);
  const keys = [...new Set([...orderMap.keys(), ...settleMap.keys()])].sort();

  const items: MatchItem[] = [];

  for (const key of keys) {
    const orders = orderMap.get(key) ?? [];
    const settles = settleMap.get(key) ?? [];

    const orderAmount = orders.length > 0 ? roundMoney(orders.reduce((s, o) => s + (o.amount || 0), 0)) : null;
    const settledAmount = settles.length > 0 ? roundMoney(settles.reduce((s, x) => s + (x.amount || 0), 0)) : null;

    if (orderAmount !== null && settledAmount !== null) {
      const diff = roundMoney(orderAmount - settledAmount);
      if (Math.abs(diff) <= epsilon) {
        items.push({ orderNumber: key, orderAmount, settledAmount, diff: 0, matched: true, note: '金额一致' });
      } else {
        items.push({
          orderNumber: key,
          orderAmount,
          settledAmount,
          diff,
          matched: false,
          diffType: 'amount_diff',
          note: `金额差 ${diff}（应收 ${orderAmount} / 实收 ${settledAmount}）`,
        });
      }
      continue;
    }

    if (orderAmount !== null && settledAmount === null) {
      const latest = Math.max(...orders.map((o) => toTime(o.occurredAt)));
      const overdue = asOf - latest > lagMs;
      const diffType: MatchDiffType = overdue ? 'missing_settlement' : 'time_lag';
      items.push({
        orderNumber: key,
        orderAmount,
        settledAmount: null,
        diff: orderAmount,
        matched: false,
        diffType,
        note: overdue
          ? `订单发生已超 ${options.lagDays ?? 30} 天仍无回款`
          : '尚未到结算周期，属正常滞后',
      });
      continue;
    }

    // 只有回款、没有订单
    items.push({
      orderNumber: key,
      orderAmount: null,
      settledAmount,
      diff: roundMoney(-(settledAmount ?? 0)),
      matched: false,
      diffType: 'missing_order',
      note: '有回款但找不到对应订单，疑似漏记订单',
    });
  }

  const totalSettledAmount = roundMoney(settlements.reduce((s, x) => s + (x.amount || 0), 0));
  const diffItems = items.filter((i) => !i.matched);
  const unmatchedAmount = roundMoney(
    diffItems.reduce((s, i) => {
      // 未匹配金额按「绝对缺口」口径统计：缺失侧按对侧金额计
      if (i.diffType === 'missing_order') return s + Math.abs(i.settledAmount ?? 0);
      return s + Math.abs(i.diff);
    }, 0)
  );

  const stats: MatchStats = {
    total: items.length,
    matchedCount: items.filter((i) => i.matched).length,
    diffCount: diffItems.length,
    diffRate:
      totalSettledAmount > 0 ? Number((unmatchedAmount / totalSettledAmount).toFixed(6)) : 0,
    unmatchedAmount,
    totalSettledAmount,
  };

  return { items, stats };
}
