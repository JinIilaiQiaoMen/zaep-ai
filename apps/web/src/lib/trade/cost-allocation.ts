/**
 * 成本分摊（纯领域逻辑，零 IO）
 *
 * 场景：头程运费、关税等「一张单一个总额」的成本，需要按重量 / 体积 / 数量
 * 分摊到各个 SKU，供利润核算使用。分摊方式必须可配置。
 *
 * 数据一致性要求：**分摊结果之和必须严格等于总额**（精确到分）。
 * 因此不能简单地对每行独立四舍五入——那会产生 1~N 分的尾差。
 * 这里采用「最大余数法（largest remainder）」：先按比例取整到分，
 * 再把剩余的分逐一分给余数最大的 SKU。
 */

import { MONEY_SCALE, MoneyError, roundMoney } from './money';

export type AllocationBasis = 'weight' | 'volume' | 'quantity';

export const ALLOCATION_BASIS_LABELS: Record<AllocationBasis, string> = {
  weight: '重量',
  volume: '体积',
  quantity: '数量',
};

export interface AllocationLine {
  sku: string;
  weight?: number;
  volume?: number;
  quantity?: number;
}

export interface AllocationResult {
  sku: string;
  /** 参与分摊的基准值（如总重量） */
  basisValue: number;
  /** 占比，0~1，已归一 */
  ratio: number;
  /** 分摊到该 SKU 的金额（元，保留 2 位） */
  allocated: number;
}

export interface AllocateOptions {
  /**
   * 基准值合计为 0 时的策略：
   *   - 'equal'（默认）：退化为按 SKU 均摊，并在结果中标记 fallback
   *   - 'error'：直接报错，要求上游补齐重量/体积/数量
   */
  onZeroBasis?: 'equal' | 'error';
}

export interface AllocationOutcome {
  basis: AllocationBasis;
  total: number;
  items: AllocationResult[];
  /** true 表示基准值全为 0，已退化为均摊 */
  fallback: boolean;
}

function basisOf(line: AllocationLine, basis: AllocationBasis): number {
  const raw = line[basis];
  if (raw === undefined || raw === null) return 0;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new MoneyError(
      `分摊基准「${ALLOCATION_BASIS_LABELS[basis]}」必须为非负数字：${line.sku}=${String(raw)}`,
      'ALLOCATION_BASIS_INVALID'
    );
  }
  return value;
}

/** 按 sku 聚合基准值（同一 SKU 多行则累加），保持首次出现顺序 */
function aggregate(lines: readonly AllocationLine[], basis: AllocationBasis): Array<{ sku: string; value: number }> {
  const order: string[] = [];
  const acc = new Map<string, number>();
  for (const line of lines) {
    const sku = String(line?.sku ?? '').trim();
    if (!sku) {
      throw new MoneyError('分摊行缺少 sku', 'ALLOCATION_SKU_MISSING');
    }
    if (!acc.has(sku)) {
      acc.set(sku, 0);
      order.push(sku);
    }
    acc.set(sku, (acc.get(sku) ?? 0) + basisOf(line, basis));
  }
  return order.map((sku) => ({ sku, value: acc.get(sku)! }));
}

/**
 * 最大余数法把 totalCents 按权重切分，保证各份之和严格等于 totalCents。
 * 返回与 weights 等长的整数分数组。
 */
function splitCents(totalCents: number, weights: readonly number[]): number[] {
  const weightTotal = weights.reduce((s, w) => s + w, 0);
  if (weightTotal <= 0) {
    // 均摊：先整除，余数给前几项
    const base = Math.floor(totalCents / weights.length);
    const remainder = totalCents - base * weights.length;
    return weights.map((_, i) => base + (i < remainder ? 1 : 0));
  }

  const exact = weights.map((w) => (totalCents * w) / weightTotal);
  const floored = exact.map((v) => Math.floor(v));
  let remaining = totalCents - floored.reduce((s, v) => s + v, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => (b.frac === a.frac ? a.i - b.i : b.frac - a.frac));

  const result = [...floored];
  for (const { i } of order) {
    if (remaining <= 0) break;
    result[i] += 1;
    remaining -= 1;
  }
  return result;
}

/**
 * 把总额按指定基准分摊到 SKU。
 * 返回结果按 sku 升序，且 sum(items.allocated) === roundMoney(total)。
 */
export function allocateCost(
  total: number,
  lines: readonly AllocationLine[],
  basis: AllocationBasis,
  options: AllocateOptions = {}
): AllocationOutcome {
  if (!Number.isFinite(total)) {
    throw new MoneyError('分摊总额必须是有限数字', 'ALLOCATION_TOTAL_INVALID');
  }
  if (!lines || lines.length === 0) {
    throw new MoneyError('分摊至少需要一行明细', 'ALLOCATION_EMPTY');
  }

  const aggregated = aggregate(lines, basis);
  const basisTotal = aggregated.reduce((s, a) => s + a.value, 0);

  let fallback = false;
  let weights = aggregated.map((a) => a.value);
  if (basisTotal <= 0) {
    if ((options.onZeroBasis ?? 'equal') === 'error') {
      throw new MoneyError(
        `分摊基准「${ALLOCATION_BASIS_LABELS[basis]}」合计为 0，无法按比例分摊`,
        'ALLOCATION_ZERO_BASIS'
      );
    }
    fallback = true;
    weights = aggregated.map(() => 1);
  }

  const totalCents = Math.round(roundMoney(total) * MONEY_SCALE);
  const cents = splitCents(totalCents, weights);
  const weightTotal = weights.reduce((s, w) => s + w, 0);

  const items = aggregated
    .map((a, i) => ({
      sku: a.sku,
      basisValue: a.value,
      ratio: weightTotal > 0 ? a.value / weightTotal : 1 / aggregated.length,
      allocated: cents[i] / MONEY_SCALE,
    }))
    .sort((a, b) => a.sku.localeCompare(b.sku));

  return { basis, total: roundMoney(total), items, fallback };
}
