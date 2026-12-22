/**
 * 金额与多币种（纯领域逻辑，零 IO）
 *
 * 口径写进代码而非报表配置：
 *   - 所有金额统一保留 2 位小数（分），避免浮点累加出现 0.1+0.2 级假差异。
 *   - 多币种折算只允许「经本位币」一次，避免同一订单在不同报表出现不同金额。
 *   - 汇率必须为正的有限数；缺失汇率时明确报错，不静默按 1 处理。
 */

export const MONEY_SCALE = 100;

export class MoneyError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'MONEY_INVALID'
  ) {
    super(message);
    this.name = 'MoneyError';
  }
}

/** 四舍五入到分。非有限数一律归 0，避免 NaN 污染账目 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * MONEY_SCALE) / MONEY_SCALE;
}

export function sumMoney(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += Number.isFinite(v) ? v : 0;
  return roundMoney(total);
}

export function assertPositiveRate(rate: unknown, field = 'exchangeRate'): asserts rate is number {
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new MoneyError(`汇率必须为正的有限数字：${field}`, 'MONEY_RATE_INVALID');
  }
}

/**
 * 折算到本位币。
 * rate 语义统一为「1 单位原币 = rate 单位本位币」，避免各调用点口径相反。
 */
export function convertToBase(amount: number, rate: number): number {
  assertPositiveRate(rate);
  return roundMoney(amount * rate);
}

/** 由原币金额与其对原币的汇率，折算到目标币种 */
export function convertCurrency(amount: number, fromRate: number, toRate: number): number {
  assertPositiveRate(fromRate, 'fromRate');
  assertPositiveRate(toRate, 'toRate');
  return roundMoney((amount * fromRate) / toRate);
}

export interface Money {
  amount: number;
  currency: string;
}

export function money(amount: number, currency = 'CNY'): Money {
  return { amount: roundMoney(amount), currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new MoneyError(`币种不一致，禁止直接相加：${a.currency} vs ${b.currency}`, 'MONEY_CURRENCY_MISMATCH');
  }
  return money(a.amount + b.amount, a.currency);
}
