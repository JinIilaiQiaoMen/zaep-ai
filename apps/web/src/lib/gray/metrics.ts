/**
 * 灰度监控指标与放量 / 回滚判据（纯计算，零 IO）
 *
 * 阈值与方案「表 13 灰度期核心监控指标」一一对应：
 *   订单处理成功率 ≥ 99.5% / 库存差异率 = 0（硬闸门）/ 财务对账差异率 < 0.1%
 *   重复单据数 = 0（硬闸门）/ 接口错误率 < 1% / 人工介入率逐阶段下降 / 补单数量趋势归零
 *
 * 硬闸门零容忍：只要非 0 即回滚，不给容差——因为库存写错账和重复单据
 * 无法靠「比例很小」来辩解。
 */

import { GRAY_STAGES, isGrayStage, type GrayStage } from './feature-flags';

export type MetricVerdict = 'pass' | 'warn' | 'rollback';

export interface MetricReading {
  key: string;
  label: string;
  /** 指标值（比率类为百分数，如 99.5 表示 99.5%） */
  value: number;
  /** 展示用字符串 */
  display: string;
  /** 阈值描述 */
  threshold: string;
  verdict: MetricVerdict;
  /** 硬闸门：非 0 即回滚 */
  hard: boolean;
}

export interface GrayMetricsInput {
  orderTotal: number;
  orderSucceeded: number;
  inventoryTotalSku: number;
  inventoryMismatchSku: number;
  settlementTotalAmount: number;
  settlementUnmatchedAmount: number;
  duplicateDocuments: number;
  interfaceCalls: number;
  interfaceErrors: number;
  ordersNeedingManual: number;
  backfillDocuments: number;
}

export interface GrayGateResult {
  verdict: MetricVerdict;
  readings: MetricReading[];
  /** 触发回滚的指标（含硬闸门命中） */
  breaches: MetricReading[];
  evaluatedAt: string;
}

export const GRAY_THRESHOLDS = {
  /** 订单处理成功率：≥99.5 通过，≥99 警告，否则回滚 */
  orderSuccessRate: { pass: 99.5, warn: 99 },
  /** 库存差异率：硬闸门，必须为 0 */
  inventoryDiffRate: { pass: 0, hard: true },
  /** 财务对账差异率：<0.1 通过，<0.5 警告，否则回滚 */
  financeDiffRate: { pass: 0.1, warn: 0.5 },
  /** 重复单据数：硬闸门，必须为 0 */
  duplicateDocuments: { pass: 0, hard: true },
  /** 接口错误率：<1 通过，<5 警告，否则回滚 */
  interfaceErrorRate: { pass: 1, warn: 5 },
} as const;

/** 比率计算，分母非正一律返回 0，避免除零把指标算成 Infinity 触发误回滚 */
export function safeRate(numerator: number, denominator: number): number {
  const n = Number(numerator);
  const d = Number(denominator);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0) return 0;
  return round4((n / d) * 100);
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10000) / 10000;
}

function pct(value: number): string {
  return `${round4(value)}%`;
}

function rateVerdict(value: number, pass: number, warn: number, higherIsBetter: boolean): MetricVerdict {
  if (higherIsBetter) {
    if (value >= pass) return 'pass';
    if (value >= warn) return 'warn';
    return 'rollback';
  }
  if (value <= pass) return 'pass';
  if (value <= warn) return 'warn';
  return 'rollback';
}

const NO_DATA = '无数据';

interface RateReadingParams {
  key: string;
  label: string;
  numerator: number;
  denominator: number;
  pass: number;
  warn: number;
  /** true 表示越大越好（成功率），false 表示越小越好（差异率） */
  higherIsBetter: boolean;
  threshold: string;
  hard?: boolean;
}

/**
 * 比率类指标统一构造。
 * 关键：分母为 0 表示「本窗口无数据」，判 pass 而非 0% —— 否则新租户
 * 第一天就会因为「一单都没有」被判定失败并回滚。
 */
function rateReading(params: RateReadingParams): MetricReading {
  const hasData = Number(params.denominator) > 0;
  const value = hasData ? safeRate(params.numerator, params.denominator) : 0;
  const verdict: MetricVerdict = !hasData
    ? 'pass'
    : params.hard
      ? value <= params.pass
        ? 'pass'
        : 'rollback'
      : rateVerdict(value, params.pass, params.warn, params.higherIsBetter);

  return {
    key: params.key,
    label: params.label,
    value,
    display: hasData ? pct(value) : NO_DATA,
    threshold: params.threshold,
    verdict,
    hard: params.hard === true,
  };
}

/** 计数类硬闸门：非 0 即回滚 */
function countReading(key: string, label: string, value: number, threshold: string): MetricReading {
  const n = Number.isFinite(value) ? value : 0;
  return {
    key,
    label,
    value: n,
    display: String(n),
    threshold,
    verdict: n <= 0 ? 'pass' : 'rollback',
    hard: true,
  };
}

export interface EvaluateOptions {
  /** 上一窗口指标，用于判断「人工介入率下降」「补单趋势归零」这类趋势型指标 */
  previous?: Partial<GrayMetricsInput>;
  /** 上一窗口的人工介入率（百分数）。与 previous 二选一，直接给率更省事 */
  previousManualRate?: number | null;
  now?: string;
}

/**
 * 汇总一次闸门评估。
 * 任一硬闸门命中，或任一比率指标落入 rollback 档，整体即为 rollback。
 * 趋势型指标只产生 warn，不单独触发回滚（需配合比率指标共同判断）。
 */
export function evaluateGate(input: GrayMetricsInput, options: EvaluateOptions = {}): GrayGateResult {
  const manualRate = safeRate(input.ordersNeedingManual, input.orderTotal);
  const prevManualRate =
    options.previousManualRate !== undefined
      ? options.previousManualRate
      : options.previous
        ? safeRate(options.previous.ordersNeedingManual ?? 0, options.previous.orderTotal ?? 0)
        : null;

  const readings: MetricReading[] = [];

  // 比率类指标一律走 rateReading：分母为 0 时判 pass 而非 0%，
  // 否则新租户「一单都没有」会被算成成功率 0% 直接触发回滚。
  readings.push(
    rateReading({
      key: 'orderSuccessRate',
      label: '订单处理成功率',
      numerator: input.orderSucceeded,
      denominator: input.orderTotal,
      pass: GRAY_THRESHOLDS.orderSuccessRate.pass,
      warn: GRAY_THRESHOLDS.orderSuccessRate.warn,
      higherIsBetter: true,
      threshold: '≥ 99.5%',
    })
  );

  readings.push(
    rateReading({
      key: 'inventoryDiffRate',
      label: '库存差异率',
      numerator: input.inventoryMismatchSku,
      denominator: input.inventoryTotalSku,
      pass: GRAY_THRESHOLDS.inventoryDiffRate.pass,
      warn: 0,
      higherIsBetter: false,
      threshold: '= 0（硬闸门）',
      hard: true,
    })
  );

  readings.push(
    rateReading({
      key: 'financeDiffRate',
      label: '财务对账差异率',
      numerator: input.settlementUnmatchedAmount,
      denominator: input.settlementTotalAmount,
      pass: GRAY_THRESHOLDS.financeDiffRate.pass,
      warn: GRAY_THRESHOLDS.financeDiffRate.warn,
      higherIsBetter: false,
      threshold: '< 0.1%',
    })
  );

  readings.push(countReading('duplicateDocuments', '重复单据数', input.duplicateDocuments, '= 0（硬闸门）'));

  readings.push(
    rateReading({
      key: 'interfaceErrorRate',
      label: '接口错误率',
      numerator: input.interfaceErrors,
      denominator: input.interfaceCalls,
      pass: GRAY_THRESHOLDS.interfaceErrorRate.pass,
      warn: GRAY_THRESHOLDS.interfaceErrorRate.warn,
      higherIsBetter: false,
      threshold: '< 1%',
    })
  );

  // 趋势型：人工介入率应逐阶段下降；无上一窗口时只报数不判负
  const manualWorse = prevManualRate !== null && manualRate > prevManualRate;
  readings.push({
    key: 'manualRate',
    label: '人工介入率',
    value: manualRate,
    display: pct(manualRate),
    threshold: '逐阶段下降',
    verdict: manualWorse ? 'warn' : 'pass',
    hard: false,
  });

  const prevBackfill = options.previous?.backfillDocuments ?? null;
  const backfillWorse = prevBackfill !== null && input.backfillDocuments > 0 && input.backfillDocuments >= prevBackfill;
  readings.push({
    key: 'backfillDocuments',
    label: '补单数量',
    value: input.backfillDocuments,
    display: String(input.backfillDocuments),
    threshold: '趋势归零',
    verdict: backfillWorse ? 'warn' : 'pass',
    hard: false,
  });

  const breaches = readings.filter((r) => r.verdict === 'rollback');
  const verdict: MetricVerdict = breaches.length > 0 ? 'rollback' : readings.some((r) => r.verdict === 'warn') ? 'warn' : 'pass';

  return {
    verdict,
    readings,
    breaches,
    evaluatedAt: options.now ?? new Date().toISOString(),
  };
}

export function nextStage(stage: GrayStage): GrayStage | null {
  const idx = GRAY_STAGES.indexOf(stage);
  if (idx < 0 || idx >= GRAY_STAGES.length - 1) return null;
  return GRAY_STAGES[idx + 1];
}

export function previousStage(stage: GrayStage): GrayStage | null {
  const idx = GRAY_STAGES.indexOf(stage);
  if (idx <= 0) return null;
  return GRAY_STAGES[idx - 1];
}

export interface StageDecision {
  action: 'advance' | 'hold' | 'rollback';
  target: GrayStage | null;
  reason: string;
}

/**
 * 由闸门结果推导阶段动作。
 * - rollback：回退一档（S0 已是地板，则原地停住并人工介入）
 * - warn：原地观察，不放量也不回退
 * - pass：推进一档；已在 S4 则保持
 */
export function decideStageAction(current: GrayStage, gate: GrayGateResult): StageDecision {
  const stage = isGrayStage(current) ? current : 'S0';

  if (gate.verdict === 'rollback') {
    const target = previousStage(stage);
    const detail = gate.breaches.map((b) => `${b.label}=${b.display}`).join('、');
    if (!target) {
      return { action: 'hold', target: null, reason: `已在最低阶段 ${stage}，命中回滚判据（${detail}），需人工介入定位` };
    }
    return { action: 'rollback', target, reason: `命中回滚判据（${detail}），回退一档至 ${target}` };
  }

  if (gate.verdict === 'warn') {
    const warns = gate.readings.filter((r) => r.verdict === 'warn').map((r) => `${r.label}=${r.display}`).join('、');
    return { action: 'hold', target: null, reason: `指标进入观察档（${warns}），原地观察不放量` };
  }

  const target = nextStage(stage);
  if (!target) {
    return { action: 'hold', target: null, reason: `已在最高阶段 ${stage}，指标持续达标，保持全量` };
  }
  return { action: 'advance', target, reason: `指标全部达标，推进至 ${target}` };
}
