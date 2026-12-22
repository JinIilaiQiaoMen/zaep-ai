/**
 * 利润口径（纯领域逻辑，零 IO）
 *
 * 口径固定写进代码，而不是留给报表配置——否则同一订单在不同报表会出现不同金额。
 *   毛利 = 收入 − 商品成本 − 头程
 *   净利 = 毛利 − 平台费 − 广告 − 仓储 − 退款
 *
 * 所有输入先经 roundMoney 归一到分，再计算，保证「明细之和 = 汇总」。
 */

import { roundMoney, sumMoney } from './money';

export interface ProfitInput {
  /** 收入（已折算本位币） */
  revenue: number;
  /** 商品采购成本 */
  productCost: number;
  /** 头程 / 海运费 */
  firstLegFreight: number;
  /** 平台佣金 + 平台物流费 */
  platformFee: number;
  /** 推广 / 广告费 */
  adSpend: number;
  /** 仓储费 */
  storageFee: number;
  /** 退款与调整费 */
  refund: number;
}

export interface ProfitResult {
  revenue: number;
  productCost: number;
  firstLegFreight: number;
  grossProfit: number;
  platformFee: number;
  adSpend: number;
  storageFee: number;
  refund: number;
  netProfit: number;
  /** 毛利率 = 毛利 / 收入，收入为 0 时为 null */
  grossMargin: number | null;
  /** 净利率 = 净利 / 收入，收入为 0 时为 null */
  netMargin: number | null;
}

export const PROFIT_FORMULA = '毛利 = 收入 − 商品成本 − 头程；净利 = 毛利 − 平台费 − 广告 − 仓储 − 退款';

function safeRatio(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(denominator) || denominator === 0) return null;
  return Number((numerator / denominator).toFixed(6));
}

export function computeProfit(input: ProfitInput): ProfitResult {
  const revenue = roundMoney(input.revenue ?? 0);
  const productCost = roundMoney(input.productCost ?? 0);
  const firstLegFreight = roundMoney(input.firstLegFreight ?? 0);
  const platformFee = roundMoney(input.platformFee ?? 0);
  const adSpend = roundMoney(input.adSpend ?? 0);
  const storageFee = roundMoney(input.storageFee ?? 0);
  const refund = roundMoney(input.refund ?? 0);

  const grossProfit = roundMoney(revenue - productCost - firstLegFreight);
  const netProfit = roundMoney(
    sumMoney([grossProfit, -platformFee, -adSpend, -storageFee, -refund])
  );

  return {
    revenue,
    productCost,
    firstLegFreight,
    grossProfit,
    platformFee,
    adSpend,
    storageFee,
    refund,
    netProfit,
    grossMargin: safeRatio(grossProfit, revenue),
    netMargin: safeRatio(netProfit, revenue),
  };
}

/**
 * 按 SKU 汇总成本项。商品成本与头程按行给，平台费/广告/仓储/退款按金额给，
 * 统一折算本位币后再汇总，避免多币种直接相加。
 */
export interface SkuCostLine {
  sku: string;
  revenue: number;
  productCost: number;
  firstLegFreight: number;
  platformFee?: number;
  adSpend?: number;
  storageFee?: number;
  refund?: number;
}

export interface SkuProfit extends ProfitResult {
  sku: string;
}

export function computeSkuProfit(lines: readonly SkuCostLine[]): SkuProfit[] {
  const acc = new Map<string, ProfitInput>();

  for (const line of lines) {
    const sku = String(line?.sku ?? '').trim();
    if (!sku) continue;
    const current = acc.get(sku) ?? {
      revenue: 0,
      productCost: 0,
      firstLegFreight: 0,
      platformFee: 0,
      adSpend: 0,
      storageFee: 0,
      refund: 0,
    };
    current.revenue += line.revenue ?? 0;
    current.productCost += line.productCost ?? 0;
    current.firstLegFreight += line.firstLegFreight ?? 0;
    current.platformFee += line.platformFee ?? 0;
    current.adSpend += line.adSpend ?? 0;
    current.storageFee += line.storageFee ?? 0;
    current.refund += line.refund ?? 0;
    acc.set(sku, current);
  }

  return [...acc.entries()]
    .map(([sku, input]) => ({ sku, ...computeProfit(input) }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}
