/**
 * 影子双跑比对（纯逻辑，零 IO）
 *
 * 双跑期间：主路径写老系统（权威），新系统只做影子写入 + 影子读，
 * 新系统的读结果**不服务用户**，只用于比对。本模块负责「按订单号 / SKU / 仓库
 * 逐笔比对」并量化差异率，作为放量闸门（库存差异率 = 0）的计算口径。
 *
 * 差异必须分类，否则无法定位责任：
 *   - missing_in_shadow   主路径有、影子没有 → 新系统漏记
 *   - missing_in_primary  影子有、主路径没有 → 新系统多记（更危险，会导致超卖）
 *   - value_mismatch      两边都有但数值不同 → 口径或精度差异
 */

import { round4 } from './metrics';

export type ShadowDimension = 'order' | 'inventory' | 'finance';

export const SHADOW_DIMENSIONS = ['order', 'inventory', 'finance'] as const;

export function isShadowDimension(value: unknown): value is ShadowDimension {
  return typeof value === 'string' && (SHADOW_DIMENSIONS as readonly string[]).includes(value);
}

export const SHADOW_DIMENSION_LABELS: Record<ShadowDimension, string> = {
  order: '订单',
  inventory: '库存',
  finance: '财务',
};

export type ShadowDiffType = 'missing_in_shadow' | 'missing_in_primary' | 'value_mismatch';

export const SHADOW_DIFF_LABELS: Record<ShadowDiffType, string> = {
  missing_in_shadow: '新系统漏记',
  missing_in_primary: '新系统多记',
  value_mismatch: '数值不一致',
};

export interface ShadowRecord {
  /** 业务主键：订单号，或 `sku::warehouseId` */
  key: string;
  dimension: ShadowDimension;
  quantity?: number;
  amount?: number;
}

export interface ShadowDiff {
  key: string;
  dimension: ShadowDimension;
  type: ShadowDiffType;
  primaryQuantity: number | null;
  shadowQuantity: number | null;
  quantityDiff: number;
  primaryAmount: number | null;
  shadowAmount: number | null;
  amountDiff: number;
  detail: string;
}

export interface ShadowCompareResult {
  dimension: ShadowDimension;
  primaryCount: number;
  shadowCount: number;
  matchedCount: number;
  diffCount: number;
  /** 差异率 = 差异笔数 / 并集笔数（百分数），并集为 0 时为 0 */
  diffRate: number;
  diffs: ShadowDiff[];
  comparedAt: string;
}

export interface CompareOptions {
  dimension?: ShadowDimension;
  /** 数值容差，默认 1e-6，用于吸收浮点尾差 */
  epsilon?: number;
  now?: string;
}

export const DEFAULT_EPSILON = 1e-6;

function num(value: number | undefined): number | null {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function differs(a: number | null, b: number | null, epsilon: number): boolean {
  if (a === null && b === null) return false;
  if (a === null || b === null) return true;
  return Math.abs(a - b) > epsilon;
}

/**
 * 逐笔比对。以「主路径 ∪ 影子」为主键并集遍历，保证漏记/多记都能被发现
 * （只遍历主路径会漏掉「影子多记」这一类最危险的差异）。
 */
export function compareShadowRecords(
  primary: readonly ShadowRecord[],
  shadow: readonly ShadowRecord[],
  options: CompareOptions = {}
): ShadowCompareResult {
  const epsilon = Number.isFinite(options.epsilon) ? Number(options.epsilon) : DEFAULT_EPSILON;
  const dimension = options.dimension ?? primary[0]?.dimension ?? shadow[0]?.dimension ?? 'inventory';

  const primaryMap = new Map<string, ShadowRecord>();
  for (const r of primary) {
    if (r?.key) primaryMap.set(String(r.key), r);
  }
  const shadowMap = new Map<string, ShadowRecord>();
  for (const r of shadow) {
    if (r?.key) shadowMap.set(String(r.key), r);
  }

  const keys = new Set<string>([...primaryMap.keys(), ...shadowMap.keys()]);
  const diffs: ShadowDiff[] = [];
  let matchedCount = 0;

  for (const key of keys) {
    const p = primaryMap.get(key);
    const s = shadowMap.get(key);
    const pQty = num(p?.quantity);
    const sQty = num(s?.quantity);
    const pAmt = num(p?.amount);
    const sAmt = num(s?.amount);
    const quantityDiff = round4((pQty ?? 0) - (sQty ?? 0));
    const amountDiff = round4((pAmt ?? 0) - (sAmt ?? 0));

    if (!s) {
      diffs.push({
        key,
        dimension: p?.dimension ?? dimension,
        type: 'missing_in_shadow',
        primaryQuantity: pQty,
        shadowQuantity: null,
        quantityDiff,
        primaryAmount: pAmt,
        shadowAmount: null,
        amountDiff,
        detail: `主路径存在但新系统缺失：${key}`,
      });
      continue;
    }

    if (!p) {
      diffs.push({
        key,
        dimension: s.dimension ?? dimension,
        type: 'missing_in_primary',
        primaryQuantity: null,
        shadowQuantity: sQty,
        quantityDiff,
        primaryAmount: null,
        shadowAmount: sAmt,
        amountDiff,
        detail: `新系统多记但主路径没有：${key}`,
      });
      continue;
    }

    if (differs(pQty, sQty, epsilon) || differs(pAmt, sAmt, epsilon)) {
      diffs.push({
        key,
        dimension: p.dimension ?? s.dimension ?? dimension,
        type: 'value_mismatch',
        primaryQuantity: pQty,
        shadowQuantity: sQty,
        quantityDiff,
        primaryAmount: pAmt,
        shadowAmount: sAmt,
        amountDiff,
        detail: `数值不一致：${key}（数量差 ${quantityDiff}，金额差 ${amountDiff}）`,
      });
      continue;
    }

    matchedCount++;
  }

  const union = keys.size;
  return {
    dimension,
    primaryCount: primaryMap.size,
    shadowCount: shadowMap.size,
    matchedCount,
    diffCount: diffs.length,
    diffRate: union === 0 ? 0 : round4((diffs.length / union) * 100),
    diffs,
    comparedAt: options.now ?? new Date().toISOString(),
  };
}

/** 多维度比对结果的合并差异率（按并集笔数加权，而非简单平均） */
export function aggregateShadowDiffRate(results: readonly ShadowCompareResult[]): number {
  let union = 0;
  let diffs = 0;
  for (const r of results) {
    // 并集 = 匹配笔数 + 差异笔数：每个主键恰好落入「匹配」或「差异」之一。
    // 不能用 primaryCount + shadowCount - matchedCount —— value_mismatch 两边都有却不算 matched，
    // 会把并集算大、差异率算小（放量闸门偏松）。
    union += r.matchedCount + r.diffCount;
    diffs += r.diffCount;
  }
  if (union <= 0) return 0;
  return round4((diffs / union) * 100);
}

/** 只保留「新系统多记」——这是会导致超卖的一类，必须优先人工核对 */
export function criticalDiffs(result: ShadowCompareResult): ShadowDiff[] {
  return result.diffs.filter((d) => d.type === 'missing_in_primary');
}

// ============================================================
// 双写失败处置
// ============================================================

export type DualWriteStatus = 'applied' | 'rejected' | 'deferred';

export interface DualWriteOutcome {
  status: DualWriteStatus;
  /** 是否应进入死信队列等待重放 */
  retryable: boolean;
  reason: string;
}

/**
 * 判断影子写失败该不该进死信队列。
 *
 * 关键区分：
 *   - 业务性拒绝（400/404/409：参数非法、单据不存在、状态冲突）→ 重放多少次都一样，
 *     进死信只是噪音，直接标记 rejected 并告警。
 *   - 系统性失败（网络、超时、5xx、DB 不可用）→ 可重试，进死信队列等重放。
 */
export function classifyDualWriteError(error: { status?: number; code?: string; message?: string } | null | undefined): DualWriteOutcome {
  if (!error) return { status: 'applied', retryable: false, reason: '写入成功' };

  const status = Number(error.status);
  const businessRejection = status >= 400 && status < 500 && status !== 408 && status !== 429;

  if (businessRejection) {
    return {
      status: 'rejected',
      retryable: false,
      reason: `业务性拒绝（${status || error.code || 'unknown'}）：${error.message ?? '无需重试'}`,
    };
  }

  return {
    status: 'deferred',
    retryable: true,
    reason: `系统性失败（${status || error.code || 'unknown'}）：${error.message ?? '可重试'}`,
  };
}
