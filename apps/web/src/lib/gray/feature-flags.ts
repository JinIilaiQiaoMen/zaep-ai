/**
 * 灰度功能开关内核（纯领域逻辑，零 IO）
 *
 * 交易内核的灰度不能只靠「流量百分比」——它涉及数据一致性，写错账很难回滚。
 * 因此这里把三重控制收敛到一处：
 *   功能开关（能力可见性） + 租户分批（业务范围） + 阶段闸门（放量节奏）。
 *
 * 设计要点：
 *   1. fail-closed —— 未登记的开关、解析异常、未命中任何规则，一律返回「关闭」。
 *   2. 分流稳定 —— 百分比放量用「租户 id 的稳定 hash」取模，同一租户多次解析结果一致，
 *      不会出现「刷新一次开、再刷新一次关」。
 *   3. 多维放量 —— 支持租户白/黑名单、百分比、店铺白名单、仓库白名单，
 *      对应方案「按租户 / 店铺 / 仓库维度逐步放量」。
 *   4. 阶段闸门 —— 开关声明 minStage，低于该阶段即使命中白名单也不放开，
 *      避免绕过阶段评审直接开高危写能力。
 */

export const GRAY_STAGES = ['S0', 'S1', 'S2', 'S3', 'S4'] as const;
export type GrayStage = (typeof GRAY_STAGES)[number];

export const STAGE_LABELS: Record<GrayStage, string> = {
  S0: '内部验证',
  S1: '影子双跑',
  S2: '小比例放量',
  S3: '扩大放量',
  S4: '全量',
};

/** 阶段默认放量百分比（0-100）。S0/S1 不对外，故为 0 */
export const STAGE_DEFAULT_PERCENT: Record<GrayStage, number> = {
  S0: 0,
  S1: 0,
  S2: 5,
  S3: 50,
  S4: 100,
};

export function isGrayStage(value: unknown): value is GrayStage {
  return typeof value === 'string' && (GRAY_STAGES as readonly string[]).includes(value);
}

export function stageRank(stage: GrayStage): number {
  return GRAY_STAGES.indexOf(stage);
}

/** 写阶段起点：S2 及以上才会写新系统数据，回滚安全基线（切线快照）以此为界 */
export const WRITE_STAGE_FLOOR: GrayStage = 'S2';

/**
 * 是否跨越写阶段边界：S1 及以下 → S2 及以上。
 * 只有「首次跨入写阶段」才强制要求先留切线快照——S2 内部继续放量
 * （S2→S3、S3→S4）不改变存量/增量的界定，故不重复要求。
 */
export function crossesWriteBoundary(from: GrayStage, to: GrayStage): boolean {
  return stageRank(from) < stageRank(WRITE_STAGE_FLOOR) && stageRank(to) >= stageRank(WRITE_STAGE_FLOOR);
}

// ============================================================
// 开关登记表
// ============================================================

export const FLAG_KEYS = [
  'erp.inventory.ledger',
  'erp.shadow.dual_write',
  'erp.shadow.read',
  'erp.trade.closure',
  'erp.purchase.order',
  'erp.shipment',
  'erp.finance.settlement',
  'erp.mcp.write',
] as const;

export type FlagKey = (typeof FLAG_KEYS)[number];

export interface FlagDefinition {
  key: FlagKey;
  name: string;
  description: string;
  /** 允许启用的最低阶段：低于该阶段即使命中白名单也不放开 */
  minStage: GrayStage;
  /** 是否为写操作开关（写开关需叠加审批门控与幂等） */
  write: boolean;
}

export const FLAG_REGISTRY: Record<FlagKey, FlagDefinition> = {
  'erp.inventory.ledger': {
    key: 'erp.inventory.ledger',
    name: '库存流水记账',
    description: '以「只追加流水」为唯一真相驱动库存余额与快照',
    minStage: 'S1',
    write: true,
  },
  'erp.shadow.dual_write': {
    key: 'erp.shadow.dual_write',
    name: '影子双写',
    description: '主路径写老系统，异步写新系统，失败进死信队列',
    minStage: 'S1',
    write: true,
  },
  'erp.shadow.read': {
    key: 'erp.shadow.read',
    name: '影子读比对',
    description: '新系统读结果只用于比对，不服务用户',
    minStage: 'S1',
    write: false,
  },
  'erp.trade.closure': {
    key: 'erp.trade.closure',
    name: '交易闭环',
    description: '订单 / 采购 / 履约 / 财务四域单据打通',
    minStage: 'S2',
    write: true,
  },
  'erp.purchase.order': {
    key: 'erp.purchase.order',
    name: '采购单',
    description: '采购建单、状态迁移、到货入库与在途结转',
    minStage: 'S2',
    write: true,
  },
  'erp.shipment': {
    key: 'erp.shipment',
    name: '履约发货',
    description: '发货单拣货 / 打包 / 发货 / 签收 / 退回与库存联动',
    minStage: 'S2',
    write: true,
  },
  'erp.finance.settlement': {
    key: 'erp.finance.settlement',
    name: '结算核销',
    description: '平台结算单与订单应收逐笔匹配、差异挂账',
    minStage: 'S2',
    write: true,
  },
  'erp.mcp.write': {
    key: 'erp.mcp.write',
    name: 'MCP 写工具',
    description: '允许智能体经审批门控调用 ERP 写工具',
    minStage: 'S2',
    write: true,
  },
};

export function isFlagKey(value: unknown): value is FlagKey {
  return typeof value === 'string' && (FLAG_KEYS as readonly string[]).includes(value);
}

// ============================================================
// 解析
// ============================================================

export interface FlagRule {
  enabled: boolean;
  /** 放量百分比 0-100；null/undefined 表示回落到阶段默认 */
  percent?: number | null;
  tenantAllowlist?: string[];
  tenantBlocklist?: string[];
  shopAllowlist?: string[];
  warehouseAllowlist?: string[];
}

export interface FlagContext {
  tenantId?: string;
  shopIds?: readonly string[];
  warehouseIds?: readonly string[];
  stage?: GrayStage;
  /** 覆盖百分比：某租户单独调档时使用 */
  percentOverride?: number | null;
}

export type FlagResolutionSource =
  | 'registry-default'
  | 'blocklist'
  | 'allowlist'
  | 'stage-gate'
  | 'no-context'
  | 'percent';

export interface FlagResolution {
  key: FlagKey;
  enabled: boolean;
  reason: string;
  source: FlagResolutionSource;
  stage: GrayStage;
  effectivePercent: number;
  write: boolean;
}

/**
 * FNV-1a 稳定分桶，返回 0-99。
 * 用稳定 hash 而非随机数，保证同一租户在放量过程中只会「由关到开」，不会来回抖动。
 */
export function stableBucket(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % 100;
}

function normalizeList(list: readonly string[] | undefined): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((v) => String(v).trim()).filter((v) => v !== '');
}

function intersects(list: readonly string[], values: readonly string[] | undefined): boolean {
  if (list.length === 0 || !values || values.length === 0) return false;
  const set = new Set(values.map((v) => String(v).trim()));
  return list.some((item) => set.has(item));
}

/**
 * 解析单个开关。
 * 判定顺序刻意如此：阶段闸门 → 黑名单 → 白名单 → 百分比。
 * 黑名单优先级高于白名单，保证「紧急拉黑」一定生效。
 */
export function resolveFlag(
  definition: FlagDefinition,
  rule: FlagRule | undefined,
  context: FlagContext = {}
): FlagResolution {
  const stage = isGrayStage(context.stage) ? context.stage : 'S0';
  const base = { key: definition.key, stage, write: definition.write };

  if (!rule || rule.enabled !== true) {
    return { ...base, enabled: false, reason: '开关未启用', source: 'registry-default', effectivePercent: 0 };
  }

  if (stageRank(stage) < stageRank(definition.minStage)) {
    return {
      ...base,
      enabled: false,
      reason: `当前阶段 ${stage} 低于该能力的最低阶段 ${definition.minStage}`,
      source: 'stage-gate',
      effectivePercent: 0,
    };
  }

  const blocklist = normalizeList(rule.tenantBlocklist);
  if (context.tenantId && blocklist.includes(context.tenantId)) {
    return { ...base, enabled: false, reason: '租户命中黑名单', source: 'blocklist', effectivePercent: 0 };
  }

  const tenantAllowlist = normalizeList(rule.tenantAllowlist);
  if (context.tenantId && tenantAllowlist.includes(context.tenantId)) {
    return {
      ...base,
      enabled: true,
      reason: '租户命中白名单',
      source: 'allowlist',
      effectivePercent: 100,
    };
  }

  const shopAllowlist = normalizeList(rule.shopAllowlist);
  if (intersects(shopAllowlist, context.shopIds)) {
    return { ...base, enabled: true, reason: '店铺命中白名单', source: 'allowlist', effectivePercent: 100 };
  }

  const warehouseAllowlist = normalizeList(rule.warehouseAllowlist);
  if (intersects(warehouseAllowlist, context.warehouseIds)) {
    return { ...base, enabled: true, reason: '仓库命中白名单', source: 'allowlist', effectivePercent: 100 };
  }

  if (!context.tenantId) {
    return { ...base, enabled: false, reason: '缺少租户上下文，按关闭处理', source: 'no-context', effectivePercent: 0 };
  }

  const rawPercent = context.percentOverride ?? rule.percent ?? STAGE_DEFAULT_PERCENT[stage];
  const percent = clampPercent(rawPercent);

  if (percent >= 100) {
    return { ...base, enabled: true, reason: '放量 100%', source: 'percent', effectivePercent: 100 };
  }
  if (percent <= 0) {
    return { ...base, enabled: false, reason: '放量 0%', source: 'percent', effectivePercent: 0 };
  }

  const bucket = stableBucket(context.tenantId);
  const enabled = bucket < percent;
  return {
    ...base,
    enabled,
    reason: `按租户稳定分桶放量 ${percent}%（bucket=${bucket}）`,
    source: 'percent',
    effectivePercent: percent,
  };
}

/** 非法百分比一律归 0（fail-closed），避免 NaN/负数把开关意外打开 */
export function clampPercent(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return Math.floor(n);
}

export class GrayFlagError extends Error {
  constructor(
    message: string,
    public readonly code = 'GRAY_FLAG_DISABLED',
    public readonly detail?: FlagResolution
  ) {
    super(message);
    this.name = 'GrayFlagError';
  }
}

/** 把「开关未开」变成显式错误，避免调用方把降级路径当成成功 */
export function requireFlag(resolution: FlagResolution): void {
  if (!resolution.enabled) {
    throw new GrayFlagError(`功能开关未启用：${resolution.key}（${resolution.reason}）`, 'GRAY_FLAG_DISABLED', resolution);
  }
}

/** 汇总解析结果，便于一次性判断「写能力是否全开」 */
export function summarizeResolutions(resolutions: readonly FlagResolution[]): {
  enabled: FlagKey[];
  disabled: FlagKey[];
  writeEnabled: boolean;
} {
  const enabled: FlagKey[] = [];
  const disabled: FlagKey[] = [];
  for (const r of resolutions) {
    if (r.enabled) enabled.push(r.key);
    else disabled.push(r.key);
  }
  // 「写能力全开」= 至少登记了一个写开关，且所有写开关都已开启。
  // 注意不能用 some：只要有一个写开关打开就返回 true，会让运维误以为写链路已就绪。
  const writeFlags = resolutions.filter((r) => r.write);
  return {
    enabled,
    disabled,
    writeEnabled: writeFlags.length > 0 && writeFlags.every((r) => r.enabled),
  };
}

// ============================================================
// 回滚窗口
// ============================================================

/** 默认回滚窗口（小时）。切线超过该时长只允许正向修复，避免二次污染存量数据 */
export const DEFAULT_ROLLBACK_WINDOW_HOURS = 72;

/**
 * 是否仍在回滚窗口内。
 * 时间戳缺失视为「不在窗口内」——宁可要求人工确认，也不默认放开回滚。
 */
export function isWithinRollbackWindow(
  changedAt: string | null | undefined,
  windowHours: number = DEFAULT_ROLLBACK_WINDOW_HOURS,
  now: number = Date.now()
): boolean {
  if (!changedAt) return false;
  const ts = Date.parse(changedAt);
  if (!Number.isFinite(ts)) return false;
  const hours = Number.isFinite(windowHours) && windowHours > 0 ? windowHours : DEFAULT_ROLLBACK_WINDOW_HOURS;
  return now - ts <= hours * 3600 * 1000;
}
