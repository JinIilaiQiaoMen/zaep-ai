/**
 * 库存流水内核（纯领域逻辑，零 IO、零依赖）
 *
 * 设计铁律：
 *   1. 库存数量只是**派生缓存**，唯一真相是「只追加（append-only）的库存流水」。
 *   2. 每条流水只记录**一个桶（bucket）**上的**有符号变动量**。
 *   3. 一次业务动作（如"锁定出库"同时扣锁定与在库）产生多条流水，
 *      它们共享同一个 groupId —— 保证「同一动作要么全成功要么全回滚」。
 *   4. 余额永远由流水实时聚合得出，快照只是某一时刻的物化视图，用于对账。
 *
 * 本文件不含任何数据库/网络调用，便于单测穷举边界。
 */

// ============================================================
// 桶（Bucket）：库存的三个独立维度
// ============================================================

export const BUCKETS = ['on_hand', 'reserved', 'in_transit'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const BUCKET_LABELS: Record<Bucket, string> = {
  on_hand: '在库',
  reserved: '锁定',
  in_transit: '在途',
};

/**
 * 可用量不是独立桶，而是派生量：available = on_hand - reserved。
 * 因此它不出现在 BUCKETS 中，也不允许作为流水的 bucket 写入。
 */
export const DERIVED_BUCKETS = ['available'] as const;
export type DerivedBucket = (typeof DERIVED_BUCKETS)[number];

// ============================================================
// 变动类型与变动规则
// ============================================================

export const MOVEMENT_TYPES = [
  'opening', // 期初建账
  'purchase_in', // 采购入库
  'purchase_in_transit', // 采购在途（下单未到货）
  'purchase_cancel', // 采购取消（冲回在途）
  'transit_received', // 在途到货（在途 → 在库）
  'sale_out', // 销售出库（直接扣在库）
  'sale_reserve', // 销售锁定（占用可用量）
  'sale_release', // 释放锁定（取消订单/超时）
  'ship_reserved', // 锁定出库（锁定与在库同时扣减）
  'transfer_out', // 调拨出库
  'transfer_in', // 调拨入库
  'adjust_in', // 盘盈
  'adjust_out', // 盘亏
  'return_in', // 退货入库
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  opening: '期初建账',
  purchase_in: '采购入库',
  purchase_in_transit: '采购在途',
  purchase_cancel: '采购取消',
  transit_received: '在途到货',
  sale_out: '销售出库',
  sale_reserve: '销售锁定',
  sale_release: '释放锁定',
  ship_reserved: '锁定出库',
  transfer_out: '调拨出库',
  transfer_in: '调拨入库',
  adjust_in: '盘盈',
  adjust_out: '盘亏',
  return_in: '退货入库',
};

/**
 * 变动规则：每种业务动作对各个桶的**符号**影响。
 * 实际变动量 = quantity（正数幅度） × 符号。
 *
 * 例：ship_reserved 表示"把已锁定的货发出去"，
 *     锁定 -q、在库 -q，可用量不变（因为它在锁定时就已被占用）。
 */
export const MOVEMENT_RULES: Record<MovementType, Partial<Record<Bucket, 1 | -1>>> = {
  opening: { on_hand: 1 },
  purchase_in: { on_hand: 1 },
  purchase_in_transit: { in_transit: 1 },
  purchase_cancel: { in_transit: -1 },
  transit_received: { in_transit: -1, on_hand: 1 },
  sale_out: { on_hand: -1 },
  sale_reserve: { reserved: 1 },
  sale_release: { reserved: -1 },
  ship_reserved: { reserved: -1, on_hand: -1 },
  transfer_out: { on_hand: -1 },
  transfer_in: { on_hand: 1 },
  adjust_in: { on_hand: 1 },
  adjust_out: { on_hand: -1 },
  return_in: { on_hand: 1 },
};

export function isMovementType(value: unknown): value is MovementType {
  return typeof value === 'string' && (MOVEMENT_TYPES as readonly string[]).includes(value);
}

export function isBucket(value: unknown): value is Bucket {
  return typeof value === 'string' && (BUCKETS as readonly string[]).includes(value);
}

/** 该变动类型是否会把某个桶扣成负数（用于出库类校验提示） */
export function isOutbound(movementType: MovementType): boolean {
  const rule = MOVEMENT_RULES[movementType];
  return Object.values(rule).some((sign) => sign === -1);
}

// ============================================================
// 数量精度
// ============================================================

/**
 * 数量统一保留 6 位小数。
 * SQLite 的 REAL 是 IEEE-754 双精度，0.1+0.2 之类的累加误差会让
 * 余额与快照出现 1e-16 级"假差异"，对账时必须先归一到统一刻度。
 */
export const QTY_SCALE = 1_000_000;
export const QTY_EPSILON = 1e-6;

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * QTY_SCALE) / QTY_SCALE;
}

// ============================================================
// 输入 / 计划
// ============================================================

export interface MovementInput {
  movementType: MovementType;
  sku: string;
  warehouseId: string;
  /** 变动幅度，必须为正数；方向由 MOVEMENT_RULES 决定 */
  quantity: number;
  unitCost?: number;
  batchNo?: string;
  refType?: string;
  refId?: string;
  operator?: string;
  note?: string;
  occurredAt?: string;
}

/** 由业务动作展开出的一条待落库流水 */
export interface LedgerEntryDraft {
  bucket: Bucket;
  /** 带符号的数量（正入负出） */
  quantity: number;
  unitCost: number;
  totalCost: number;
}

/** 待落库的完整流水行（含定位信息，供持久层直接 INSERT） */
export interface PlannedEntry extends LedgerEntryDraft {
  sku: string;
  warehouseId: string;
  movementType: MovementType;
  batchNo: string | null;
  refType: string | null;
  refId: string | null;
  operator: string | null;
  note: string | null;
  occurredAt: string;
}

export class InventoryError extends Error {
  constructor(
    message: string,
    public readonly code: string = 'INVENTORY_INVALID'
  ) {
    super(message);
    this.name = 'InventoryError';
  }
}

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new InventoryError(`库存变动缺少必填字段：${field}`, 'INVENTORY_VALIDATION');
  }
}

/**
 * 校验一次库存变动的输入。
 * 只做领域约束，不做 DB 存在性检查（那属于持久层）。
 */
export function assertMovementInput(input: MovementInput): void {
  if (!isMovementType(input?.movementType)) {
    throw new InventoryError(`未知的库存变动类型：${String(input?.movementType)}`, 'INVENTORY_VALIDATION');
  }
  assertNonEmptyString(input.sku, 'sku');
  assertNonEmptyString(input.warehouseId, 'warehouseId');

  if (typeof input.quantity !== 'number' || !Number.isFinite(input.quantity)) {
    throw new InventoryError('库存变动数量必须是有限数字', 'INVENTORY_VALIDATION');
  }
  if (input.quantity <= 0) {
    throw new InventoryError('库存变动数量必须为正数，方向由变动类型决定', 'INVENTORY_VALIDATION');
  }
  if (input.unitCost !== undefined && (!Number.isFinite(input.unitCost) || input.unitCost < 0)) {
    throw new InventoryError('单位成本必须为非负数字', 'INVENTORY_VALIDATION');
  }
}

/**
 * 把一次业务动作展开为若干条流水行。
 * 这是"变动规则"的唯一落地点，持久层只负责写入。
 */
export function planEntries(input: MovementInput): PlannedEntry[] {
  assertMovementInput(input);

  const rule = MOVEMENT_RULES[input.movementType];
  const buckets = Object.keys(rule) as Bucket[];
  if (buckets.length === 0) {
    throw new InventoryError(`变动类型 ${input.movementType} 未定义桶规则`, 'INVENTORY_RULE_MISSING');
  }

  const quantity = roundQty(input.quantity);
  const unitCost = roundQty(input.unitCost ?? 0);
  const occurredAt = input.occurredAt || new Date().toISOString();

  return buckets.map((bucket) => {
    const signed = roundQty(quantity * rule[bucket]!);
    return {
      bucket,
      quantity: signed,
      unitCost,
      // 成本只挂在正数方向的行上：负数行是"结转"而非新增成本，
      // 避免同一动作的成本被重复计入。
      totalCost: signed > 0 ? roundQty(signed * unitCost) : 0,
      sku: input.sku,
      warehouseId: input.warehouseId,
      movementType: input.movementType,
      batchNo: input.batchNo ?? null,
      refType: input.refType ?? null,
      refId: input.refId ?? null,
      operator: input.operator ?? null,
      note: input.note ?? null,
      occurredAt,
    };
  });
}

// ============================================================
// 余额聚合
// ============================================================

export interface InventoryBalance {
  sku: string;
  warehouseId: string;
  /** 在库实物量 */
  onHand: number;
  /** 已被订单锁定、尚不可用的量 */
  reserved: number;
  /** 派生量：onHand - reserved */
  available: number;
  /** 在途量（采购/调拨未到货） */
  inTransit: number;
}

/** 聚合入参：任意带 sku/warehouseId/bucket/quantity 的行（流水或快照） */
export interface BalanceSourceRow {
  sku: string;
  warehouseId: string;
  bucket: Bucket;
  quantity: number;
}

export function emptyBalance(sku: string, warehouseId: string): InventoryBalance {
  return { sku, warehouseId, onHand: 0, reserved: 0, available: 0, inTransit: 0 };
}

/** 由各桶合计装配余额，available 在此统一派生 */
export function assembleBalance(
  sku: string,
  warehouseId: string,
  bucketTotals: Partial<Record<Bucket, number>>
): InventoryBalance {
  const onHand = roundQty(bucketTotals.on_hand ?? 0);
  const reserved = roundQty(bucketTotals.reserved ?? 0);
  const inTransit = roundQty(bucketTotals.in_transit ?? 0);
  return {
    sku,
    warehouseId,
    onHand,
    reserved,
    available: roundQty(onHand - reserved),
    inTransit,
  };
}

const KEY_SEP = '\u0000';

function balanceKey(sku: string, warehouseId: string): string {
  return `${sku}${KEY_SEP}${warehouseId}`;
}

/**
 * 把流水行聚合为「按 SKU × 仓库」的余额列表。
 * 输出顺序按 sku、warehouseId 升序，保证结果稳定可断言。
 */
export function computeBalances(rows: readonly BalanceSourceRow[]): InventoryBalance[] {
  const totals = new Map<string, { sku: string; warehouseId: string; buckets: Partial<Record<Bucket, number>> }>();

  for (const row of rows) {
    if (!isBucket(row.bucket)) continue;
    const key = balanceKey(row.sku, row.warehouseId);
    let acc = totals.get(key);
    if (!acc) {
      acc = { sku: row.sku, warehouseId: row.warehouseId, buckets: {} };
      totals.set(key, acc);
    }
    acc.buckets[row.bucket] = (acc.buckets[row.bucket] ?? 0) + (Number(row.quantity) || 0);
  }

  return [...totals.values()]
    .map((acc) => assembleBalance(acc.sku, acc.warehouseId, acc.buckets))
    .sort((a, b) => (a.sku === b.sku ? a.warehouseId.localeCompare(b.warehouseId) : a.sku.localeCompare(b.sku)));
}

/** 单点余额：无任何流水时返回全 0，而不是 undefined */
export function computeBalance(
  rows: readonly BalanceSourceRow[],
  sku: string,
  warehouseId: string
): InventoryBalance {
  const matched = rows.filter((r) => r.sku === sku && r.warehouseId === warehouseId);
  if (matched.length === 0) return emptyBalance(sku, warehouseId);
  return computeBalances(matched)[0] ?? emptyBalance(sku, warehouseId);
}

// ============================================================
// 业务约束校验
// ============================================================

export interface BalanceViolation {
  bucket: Bucket | DerivedBucket;
  value: number;
  message: string;
}

/**
 * 负库存检查。
 * - 在库 / 锁定 不允许为负（实物与占用不可能为负）
 * - 可用量不允许为负（超卖）
 * - 在途**默认允许为负**（先到货、后补在途单据的历史场景很常见），
 *   需要严格口径时传 { allowNegativeInTransit: false }。
 */
export function validateNonNegative(
  balance: InventoryBalance,
  options: { allowNegativeInTransit?: boolean } = {}
): BalanceViolation[] {
  const violations: BalanceViolation[] = [];
  const eps = QTY_EPSILON;
  const allowNegativeInTransit = options.allowNegativeInTransit ?? true;

  if (balance.onHand < -eps) {
    violations.push({
      bucket: 'on_hand',
      value: balance.onHand,
      message: `${balance.sku}@${balance.warehouseId} 在库为负（${balance.onHand}）`,
    });
  }
  if (balance.reserved < -eps) {
    violations.push({
      bucket: 'reserved',
      value: balance.reserved,
      message: `${balance.sku}@${balance.warehouseId} 锁定为负（${balance.reserved}）`,
    });
  }
  if (balance.available < -eps) {
    violations.push({
      bucket: 'available',
      value: balance.available,
      message: `${balance.sku}@${balance.warehouseId} 可用量为负，存在超卖（${balance.available}）`,
    });
  }
  if (!allowNegativeInTransit && balance.inTransit < -eps) {
    violations.push({
      bucket: 'in_transit',
      value: balance.inTransit,
      message: `${balance.sku}@${balance.warehouseId} 在途为负（${balance.inTransit}）`,
    });
  }

  return violations;
}

// ============================================================
// 对账
// ============================================================

export type ReconStatus = 'ok' | 'mismatch';

export interface ReconItem {
  sku: string;
  warehouseId: string;
  /** 数据来源标识，如 snapshot / external / erp */
  source: string;
  /** 以流水为准的应有值（onHand） */
  expected: number;
  /** 对账对象的实际值（onHand） */
  actual: number;
  /** expected - actual */
  diff: number;
  status: ReconStatus;
  /** 各桶明细 JSON，便于定位差异发生在哪个维度 */
  detail: string;
}

export interface ReconOptions {
  source?: string;
  epsilon?: number;
  /** 是否把只在一侧出现的记录也报为 mismatch（默认 true，避免漏账） */
  includeMissing?: boolean;
}

interface BucketDiff {
  expected: number;
  actual: number;
  diff: number;
}

function compareBalance(expected: InventoryBalance, actual: InventoryBalance): Record<string, BucketDiff> {
  const fields: Array<[string, number, number]> = [
    ['onHand', expected.onHand, actual.onHand],
    ['reserved', expected.reserved, actual.reserved],
    ['available', expected.available, actual.available],
    ['inTransit', expected.inTransit, actual.inTransit],
  ];
  const out: Record<string, BucketDiff> = {};
  for (const [name, e, a] of fields) {
    out[name] = { expected: e, actual: a, diff: roundQty(e - a) };
  }
  return out;
}

/**
 * 对账：以「流水聚合余额」为基准，逐 SKU×仓库 比对另一来源的余额。
 *
 * - 双侧都有：逐桶比对，任一桶超出 epsilon 即 mismatch（主指标取 onHand）
 * - 仅流水有：视为对方漏记（expected>0, actual=0）
 * - 仅对方有：视为流水漏记（expected=0, actual>0）
 */
export function reconcileBalances(
  ledgerBalances: readonly InventoryBalance[],
  actualBalances: readonly InventoryBalance[],
  options: ReconOptions = {}
): ReconItem[] {
  const source = options.source ?? 'snapshot';
  const epsilon = options.epsilon ?? QTY_EPSILON;
  const includeMissing = options.includeMissing ?? true;

  const actualMap = new Map<string, InventoryBalance>();
  for (const b of actualBalances) actualMap.set(balanceKey(b.sku, b.warehouseId), b);

  const seen = new Set<string>();
  const items: ReconItem[] = [];

  for (const expected of ledgerBalances) {
    const key = balanceKey(expected.sku, expected.warehouseId);
    seen.add(key);
    const actual = actualMap.get(key) ?? emptyBalance(expected.sku, expected.warehouseId);
    items.push(buildReconItem(expected, actual, source, epsilon));
  }

  if (includeMissing) {
    for (const actual of actualBalances) {
      const key = balanceKey(actual.sku, actual.warehouseId);
      if (seen.has(key)) continue;
      items.push(buildReconItem(emptyBalance(actual.sku, actual.warehouseId), actual, source, epsilon));
    }
  }

  return items.sort((a, b) =>
    a.sku === b.sku ? a.warehouseId.localeCompare(b.warehouseId) : a.sku.localeCompare(b.sku)
  );
}

function buildReconItem(
  expected: InventoryBalance,
  actual: InventoryBalance,
  source: string,
  epsilon: number
): ReconItem {
  const detail = compareBalance(expected, actual);
  const mismatch = Object.values(detail).some((d) => Math.abs(d.diff) > epsilon);
  return {
    sku: expected.sku,
    warehouseId: expected.warehouseId,
    source,
    expected: expected.onHand,
    actual: actual.onHand,
    diff: roundQty(expected.onHand - actual.onHand),
    status: mismatch ? 'mismatch' : 'ok',
    detail: JSON.stringify(detail),
  };
}
