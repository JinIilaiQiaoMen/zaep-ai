/**
 * 灰度上线数据服务（PostgreSQL 持久层）
 *
 * 职责边界：本文件只做「落库 / 查询 / 事务」，一切判定规则（稳定分桶、阈值判据、
 * 差异分类）都在 @/lib/gray/* 中，保持可单测。
 *
 * 关键约定：
 *   1. 写失败必须抛 503（AppError.serviceUnavailable），绝不静默成功。
 *   2. 查询失败同样抛错：不再用「兜底空数据」掩盖数据库故障（旧 safeQuery 已删除）。
 *   3. 开关与租户阶段分开存，解析时合成为 FlagResolution。
 *   4. 指标快照与回滚事件只追加，保证「为什么回滚」可追溯。
 *   5. 双写死信按幂等键唯一，重复入队只累加 attempts。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import type { PoolClient } from 'pg';
import { createLogger } from '@/lib/logger';
import { AppError } from '@/lib/api-utils';
import {
  FLAG_REGISTRY,
  FLAG_KEYS,
  crossesWriteBoundary,
  isFlagKey,
  isGrayStage,
  resolveFlag,
  summarizeResolutions,
  type FlagKey,
  type FlagResolution,
  type FlagRule,
  type GrayStage,
} from '@/lib/gray/feature-flags';
import {
  decideStageAction,
  evaluateGate,
  type GrayGateResult,
  type GrayMetricsInput,
  type MetricReading,
  type MetricVerdict,
  type StageDecision,
} from '@/lib/gray/metrics';
import {
  compareShadowRecords,
  classifyDualWriteError,
  type ShadowCompareResult,
  type ShadowDiff,
  type ShadowDimension,
  type ShadowRecord,
} from '@/lib/gray/shadow';
import { inventoryDataManager } from '@/storage/database/inventoryDataManager';
import {
  execute,
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  timestampToIsoOrNull,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('GrayReleaseDataManager');

let idSeq = 0;
function generateId(prefix: string): string {
  idSeq = (idSeq + 1) % 100000;
  return `${prefix}_${String(Date.now()).padStart(13, '0')}_${String(idSeq).padStart(5, '0')}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

async function withStorage<T>(op: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.error(`灰度存储操作失败：${op}`, {
      error: error instanceof Error ? error.message : String(error),
    });
    throw AppError.serviceUnavailable(`灰度存储不可用：${op}`);
  }
}

/** jsonb 列读回来已经是数组/对象；兼容历史文本形式 */
function parseList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

function parseJson<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  if (raw.trim() === '') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ============================================================
// 类型
// ============================================================

export interface FlagState {
  key: FlagKey;
  name: string;
  description: string;
  minStage: GrayStage;
  write: boolean;
  enabled: boolean;
  percent: number | null;
  tenantAllowlist: string[];
  tenantBlocklist: string[];
  shopAllowlist: string[];
  warehouseAllowlist: string[];
  updatedBy: string | null;
  updatedAt: string;
}

export interface UpsertFlagInput {
  key: FlagKey;
  enabled?: boolean;
  percent?: number | null;
  tenantAllowlist?: string[];
  tenantBlocklist?: string[];
  shopAllowlist?: string[];
  warehouseAllowlist?: string[];
  updatedBy?: string;
}

export interface TenantStage {
  tenantId: string;
  stage: GrayStage;
  percent: number | null;
  reason: string;
  updatedBy: string | null;
  updatedAt: string;
}

export interface UpsertTenantStageInput {
  tenantId: string;
  stage: GrayStage;
  percent?: number | null;
  reason?: string;
  updatedBy?: string;
}

export interface ResolvedFlags {
  tenantId: string;
  stage: GrayStage;
  percent: number | null;
  resolutions: FlagResolution[];
  enabled: FlagKey[];
  disabled: FlagKey[];
  writeEnabled: boolean;
}

export interface ShadowRunRecord {
  id: string;
  dimension: ShadowDimension;
  primaryCount: number;
  shadowCount: number;
  matchedCount: number;
  diffCount: number;
  diffRate: number;
  note: string | null;
  comparedAt: string;
}

export interface ShadowRunInput {
  dimension?: ShadowDimension;
  primary: ShadowRecord[];
  shadow: ShadowRecord[];
  note?: string;
  epsilon?: number;
}

export interface MetricSnapshot {
  id: string;
  tenantId: string;
  stage: GrayStage;
  orderSuccessRate: number;
  inventoryDiffRate: number;
  financeDiffRate: number;
  duplicateDocuments: number;
  interfaceErrorRate: number;
  manualRate: number;
  backfillDocuments: number;
  verdict: MetricVerdict;
  breaches: MetricReading[];
  windowStart: string | null;
  windowEnd: string | null;
  takenAt: string;
}

export interface RollbackEvent {
  id: string;
  tenantId: string;
  fromStage: GrayStage;
  toStage: GrayStage;
  action: string;
  reason: string;
  metricSnapshotId: string | null;
  operator: string | null;
  createdAt: string;
}

export interface DeadLetter {
  id: string;
  idempotencyKey: string;
  dimension: ShadowDimension;
  payload: unknown;
  error: string;
  attempts: number;
  status: string;
  lastAttemptAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface EnqueueDeadLetterInput {
  idempotencyKey: string;
  dimension: ShadowDimension;
  payload: unknown;
  error: unknown;
}

/** 切线快照记录：租户进入写阶段前的存量基线 */
export interface CutoverRecord {
  id: string;
  tenantId: string;
  stage: GrayStage;
  inventorySnapshotAt: string | null;
  inventoryItemCount: number;
  ledgerMaxSeq: number;
  note: string;
  operator: string | null;
  createdAt: string;
}

export interface RecordCutoverInput {
  tenantId: string;
  stage: GrayStage;
  note?: string;
  operator?: string;
  takeInventorySnapshot?: boolean;
}

export interface EvaluateAndRecordResult {
  tenantId: string;
  stage: GrayStage;
  metrics: GrayMetricsInput;
  gate: GrayGateResult;
  snapshot: MetricSnapshot | null;
  decision: StageDecision;
}

// ============================================================
// 行映射
// ============================================================

function rowToFlag(row: Record<string, any> | undefined, key: FlagKey): FlagState {
  const def = FLAG_REGISTRY[key];
  return {
    key,
    name: def.name,
    description: def.description,
    minStage: def.minStage,
    write: def.write,
    enabled: Boolean(row?.enabled),
    percent: row?.percent === null || row?.percent === undefined ? null : Number(row.percent),
    tenantAllowlist: parseList(row?.tenant_allowlist),
    tenantBlocklist: parseList(row?.tenant_blocklist),
    shopAllowlist: parseList(row?.shop_allowlist),
    warehouseAllowlist: parseList(row?.warehouse_allowlist),
    updatedBy: row?.updated_by ?? null,
    updatedAt: timestampToIso(row?.updated_at),
  };
}

function flagStateToRule(state: FlagState): FlagRule {
  return {
    enabled: state.enabled,
    percent: state.percent,
    tenantAllowlist: state.tenantAllowlist,
    tenantBlocklist: state.tenantBlocklist,
    shopAllowlist: state.shopAllowlist,
    warehouseAllowlist: state.warehouseAllowlist,
  };
}

function rowToTenantStage(row: Record<string, any> | undefined, tenantId: string): TenantStage {
  return {
    tenantId: row?.tenant_id ?? tenantId,
    stage: isGrayStage(row?.stage) ? row!.stage : 'S0',
    percent: row?.percent === null || row?.percent === undefined ? null : Number(row.percent),
    reason: row?.reason ?? '',
    updatedBy: row?.updated_by ?? null,
    updatedAt: timestampToIso(row?.updated_at),
  };
}

function rowToShadowRun(row: Record<string, any>): ShadowRunRecord {
  return {
    id: row.id,
    dimension: row.dimension as ShadowDimension,
    primaryCount: fromNumeric(row.primary_count),
    shadowCount: fromNumeric(row.shadow_count),
    matchedCount: fromNumeric(row.matched_count),
    diffCount: fromNumeric(row.diff_count),
    diffRate: fromNumeric(row.diff_rate),
    note: row.note ?? null,
    comparedAt: timestampToIso(row.compared_at),
  };
}

function rowToSnapshot(row: Record<string, any>): MetricSnapshot {
  return {
    id: row.id,
    tenantId: row.tenant_id ?? '',
    stage: isGrayStage(row.stage) ? row.stage : 'S0',
    orderSuccessRate: fromNumeric(row.order_success_rate),
    inventoryDiffRate: fromNumeric(row.inventory_diff_rate),
    financeDiffRate: fromNumeric(row.finance_diff_rate),
    duplicateDocuments: fromNumeric(row.duplicate_documents),
    interfaceErrorRate: fromNumeric(row.interface_error_rate),
    manualRate: fromNumeric(row.manual_rate),
    backfillDocuments: fromNumeric(row.backfill_documents),
    verdict: (row.verdict as MetricVerdict) ?? 'pass',
    breaches: parseJson<MetricReading[]>(row.breaches, []),
    windowStart: timestampToIsoOrNull(row.window_start),
    windowEnd: timestampToIsoOrNull(row.window_end),
    takenAt: timestampToIso(row.taken_at),
  };
}

function rowToDeadLetter(row: Record<string, any>): DeadLetter {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    dimension: row.dimension as ShadowDimension,
    payload: parseJson<unknown>(row.payload, null),
    error: row.error,
    attempts: fromNumeric(row.attempts),
    status: row.status,
    lastAttemptAt: timestampToIsoOrNull(row.last_attempt_at),
    resolvedAt: timestampToIsoOrNull(row.resolved_at),
    createdAt: timestampToIso(row.created_at),
  };
}

function rowToCutover(row: Record<string, any>): CutoverRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    stage: isGrayStage(row.stage) ? row.stage : 'S2',
    inventorySnapshotAt: timestampToIsoOrNull(row.inventory_snapshot_at),
    inventoryItemCount: fromNumeric(row.inventory_item_count),
    ledgerMaxSeq: fromNumeric(row.ledger_max_seq),
    note: row.note ?? '',
    operator: row.operator ?? null,
    createdAt: timestampToIso(row.created_at),
  };
}

// ============================================================
// 内部：事务内读写（供 applyDecision 组合）
// ============================================================

async function readTenantStage(client: PoolClient, tenantId: string): Promise<TenantStage> {
  const row = await queryOne<Record<string, any>>(
    client,
    'SELECT * FROM gray_tenant_stages WHERE tenant_id = $1',
    [tenantId],
  );
  return rowToTenantStage(row, tenantId);
}

async function writeTenantStage(
  client: PoolClient,
  input: UpsertTenantStageInput,
): Promise<TenantStage> {
  const tenantId = String(input.tenantId ?? '').trim();
  if (!tenantId) throw AppError.validation('tenantId 不能为空', { field: 'tenantId' });
  if (!isGrayStage(input.stage)) {
    throw AppError.validation(`未知灰度阶段：${String(input.stage)}`, { field: 'stage' });
  }

  const now = new Date();
  const rawPercent =
    input.percent === undefined || input.percent === null ? null : Number(input.percent);
  if (rawPercent !== null && (!Number.isFinite(rawPercent) || rawPercent < 0 || rawPercent > 100)) {
    throw AppError.validation('percent 必须是 0-100 的数字', { field: 'percent' });
  }
  const percent = rawPercent === null ? null : Math.floor(rawPercent);

  const row = await queryOne<Record<string, any>>(
    client,
    `INSERT INTO gray_tenant_stages (tenant_id, stage, percent, reason, updated_by, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     ON CONFLICT (tenant_id) DO UPDATE SET
       stage = $2, percent = $3, reason = $4, updated_by = $5, updated_at = $6
     RETURNING *`,
    [tenantId, input.stage, percent, input.reason ?? '', input.updatedBy ?? null, now],
  );
  if (!row) throw AppError.internal('租户灰度阶段写入后读取失败', { tenantId });
  return rowToTenantStage(row, tenantId);
}

// ============================================================
// GrayReleaseDataManager
// ============================================================

export class GrayReleaseDataManager {
  // ------------------------------------------
  // 功能开关
  // ------------------------------------------

  /** 未落库的开关按登记表默认值（关闭）返回，保证「新增开关不会意外打开」 */
  async listFlags(): Promise<FlagState[]> {
    return withStorage('listFlags', async () => {
      const rows = await queryRows<Record<string, any>>(pool, 'SELECT * FROM gray_flags');
      const byKey = new Map<string, Record<string, any>>();
      for (const row of rows) byKey.set(String(row.key), row);
      return FLAG_KEYS.map((key) => rowToFlag(byKey.get(key), key));
    });
  }

  async getFlag(key: FlagKey): Promise<FlagState> {
    return withStorage('getFlag', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM gray_flags WHERE key = $1',
        [key],
      );
      return rowToFlag(row, key);
    });
  }

  async upsertFlag(input: UpsertFlagInput): Promise<FlagState> {
    return withStorage('upsertFlag', async () => {
      if (!isFlagKey(input.key)) {
        throw AppError.validation(`未知功能开关：${String(input.key)}`, { field: 'key' });
      }
      if (input.percent !== undefined && input.percent !== null) {
        const p = Number(input.percent);
        if (!Number.isFinite(p) || p < 0 || p > 100) {
          throw AppError.validation('percent 必须是 0-100 的数字', { field: 'percent' });
        }
      }

      await withTransaction(async (client) => {
        const existing = await queryOne<Record<string, any>>(
          client,
          'SELECT * FROM gray_flags WHERE key = $1 FOR UPDATE',
          [input.key],
        );
        const current = rowToFlag(existing, input.key);

        const next = {
          enabled: input.enabled === undefined ? current.enabled : Boolean(input.enabled),
          percent: input.percent === undefined ? current.percent : input.percent,
          tenantAllowlist: input.tenantAllowlist ?? current.tenantAllowlist,
          tenantBlocklist: input.tenantBlocklist ?? current.tenantBlocklist,
          shopAllowlist: input.shopAllowlist ?? current.shopAllowlist,
          warehouseAllowlist: input.warehouseAllowlist ?? current.warehouseAllowlist,
        };
        const percent =
          next.percent === null || next.percent === undefined
            ? null
            : Math.floor(Number(next.percent));

        await execute(
          client,
          `INSERT INTO gray_flags
            (key, enabled, percent, tenant_allowlist, tenant_blocklist, shop_allowlist,
             warehouse_allowlist, updated_by, created_at, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8, $9, $10)
           ON CONFLICT (key) DO UPDATE SET
             enabled = $2, percent = $3,
             tenant_allowlist = $4::jsonb, tenant_blocklist = $5::jsonb,
             shop_allowlist = $6::jsonb, warehouse_allowlist = $7::jsonb,
             updated_by = $8, updated_at = $10`,
          [
            input.key,
            next.enabled,
            percent,
            JSON.stringify(next.tenantAllowlist),
            JSON.stringify(next.tenantBlocklist),
            JSON.stringify(next.shopAllowlist),
            JSON.stringify(next.warehouseAllowlist),
            input.updatedBy ?? null,
            new Date(),
            new Date(),
          ],
        );
      });

      logger.info('灰度开关已更新', { key: input.key });
      return this.getFlag(input.key);
    });
  }

  // ------------------------------------------
  // 租户分批
  // ------------------------------------------

  async getTenantStage(tenantId: string): Promise<TenantStage> {
    return withStorage('getTenantStage', async () => {
      return readTenantStage(pool as any, tenantId);
    });
  }

  async upsertTenantStage(input: UpsertTenantStageInput): Promise<TenantStage> {
    return withStorage('upsertTenantStage', async () => {
      const stage = await withTransaction((client) => writeTenantStage(client, input));
      logger.info('租户灰度阶段已更新', { tenantId: input.tenantId, stage: input.stage });
      return stage;
    });
  }

  async listTenantStages(): Promise<TenantStage[]> {
    return withStorage('listTenantStages', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM gray_tenant_stages ORDER BY updated_at DESC, tenant_id ASC',
      );
      return rows.map((r) => rowToTenantStage(r, String(r.tenant_id)));
    });
  }

  // ------------------------------------------
  // 解析（开关 × 阶段 → 是否放行）
  // ------------------------------------------

  async resolveFlags(context: {
    tenantId: string;
    shopIds?: string[];
    warehouseIds?: string[];
    stage?: GrayStage;
    percentOverride?: number | null;
  }): Promise<ResolvedFlags> {
    const tenantId = String(context.tenantId ?? '').trim();
    if (!tenantId) throw AppError.validation('tenantId 不能为空', { field: 'tenantId' });

    const [flags, tenantStage] = await Promise.all([this.listFlags(), this.getTenantStage(tenantId)]);
    const stage = context.stage ?? tenantStage.stage;
    const percent = context.percentOverride === undefined ? tenantStage.percent : context.percentOverride;

    const resolutions = flags.map((state) =>
      resolveFlag(FLAG_REGISTRY[state.key], flagStateToRule(state), {
        tenantId,
        shopIds: context.shopIds,
        warehouseIds: context.warehouseIds,
        stage,
        percentOverride: percent,
      }),
    );

    const summary = summarizeResolutions(resolutions);
    return { tenantId, stage, percent: percent ?? null, resolutions, ...summary };
  }

  /** 单开关判定，供业务代码在写操作前做门控 */
  async isEnabled(
    key: FlagKey,
    context: { tenantId: string; shopIds?: string[]; warehouseIds?: string[] },
  ): Promise<FlagResolution> {
    const resolved = await this.resolveFlags(context);
    return (
      resolved.resolutions.find((r) => r.key === key) ?? {
        key,
        enabled: false,
        reason: '开关未登记',
        source: 'registry-default',
        stage: resolved.stage,
        effectivePercent: 0,
        write: false,
      }
    );
  }

  // ------------------------------------------
  // 影子双跑
  // ------------------------------------------

  async recordShadowRun(input: ShadowRunInput): Promise<{ run: ShadowRunRecord; result: ShadowCompareResult }> {
    return withStorage('recordShadowRun', async () => {
      if (!Array.isArray(input.primary) || !Array.isArray(input.shadow)) {
        throw AppError.validation('primary / shadow 必须是数组', { field: 'primary' });
      }

      const result = compareShadowRecords(input.primary, input.shadow, {
        dimension: input.dimension,
        epsilon: input.epsilon,
      });

      const runId = generateId('gshadow');
      const now = new Date();

      await withTransaction(async (client) => {
        await execute(
          client,
          `INSERT INTO gray_shadow_runs
            (id, dimension, primary_count, shadow_count, matched_count, diff_count, diff_rate, note, compared_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            runId,
            result.dimension,
            result.primaryCount,
            result.shadowCount,
            result.matchedCount,
            result.diffCount,
            toNumeric(result.diffRate),
            input.note ?? null,
            result.comparedAt,
            now,
          ],
        );

        for (const d of result.diffs) {
          await execute(
            client,
            `INSERT INTO gray_shadow_diffs
              (id, run_id, dimension, biz_key, type, primary_quantity, shadow_quantity, quantity_diff,
               primary_amount, shadow_amount, amount_diff, detail, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [
              generateId('gdiff'),
              runId,
              d.dimension,
              d.key,
              d.type,
              d.primaryQuantity === null ? null : toNumeric(d.primaryQuantity),
              d.shadowQuantity === null ? null : toNumeric(d.shadowQuantity),
              toNumeric(d.quantityDiff),
              d.primaryAmount === null ? null : toNumeric(d.primaryAmount),
              d.shadowAmount === null ? null : toNumeric(d.shadowAmount),
              toNumeric(d.amountDiff),
              d.detail,
              now,
            ],
          );
        }
      });

      logger.info('影子双跑比对完成', {
        runId,
        dimension: result.dimension,
        diffCount: result.diffCount,
        diffRate: result.diffRate,
      });

      const run: ShadowRunRecord = {
        id: runId,
        dimension: result.dimension,
        primaryCount: result.primaryCount,
        shadowCount: result.shadowCount,
        matchedCount: result.matchedCount,
        diffCount: result.diffCount,
        diffRate: result.diffRate,
        note: input.note ?? null,
        comparedAt: result.comparedAt,
      };
      return { run, result };
    });
  }

  async listShadowRuns(limit = 50): Promise<ShadowRunRecord[]> {
    return withStorage('listShadowRuns', async () => {
      const capped = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM gray_shadow_runs ORDER BY compared_at DESC, id DESC LIMIT $1',
        [capped],
      );
      return rows.map(rowToShadowRun);
    });
  }

  async listShadowDiffs(runId: string): Promise<ShadowDiff[]> {
    return withStorage('listShadowDiffs', async () => {
      const rows = await queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM gray_shadow_diffs WHERE run_id = $1 ORDER BY type ASC, biz_key ASC',
        [runId],
      );
      return rows.map((r) => ({
        key: r.biz_key,
        dimension: r.dimension as ShadowDimension,
        type: r.type,
        primaryQuantity: r.primary_quantity === null ? null : fromNumeric(r.primary_quantity),
        shadowQuantity: r.shadow_quantity === null ? null : fromNumeric(r.shadow_quantity),
        quantityDiff: fromNumeric(r.quantity_diff),
        primaryAmount: r.primary_amount === null ? null : fromNumeric(r.primary_amount),
        shadowAmount: r.shadow_amount === null ? null : fromNumeric(r.shadow_amount),
        amountDiff: fromNumeric(r.amount_diff),
        detail: r.detail ?? '',
      }));
    });
  }

  async latestShadowRun(dimension: ShadowDimension): Promise<ShadowRunRecord | null> {
    return withStorage('latestShadowRun', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM gray_shadow_runs WHERE dimension = $1 ORDER BY compared_at DESC, id DESC LIMIT 1',
        [dimension],
      );
      return row ? rowToShadowRun(row) : null;
    });
  }

  // ------------------------------------------
  // 指标采集与闸门
  // ------------------------------------------

  /** 从既有业务表采集指标，不额外埋点；查询失败直接抛错 */
  async collectMetrics(): Promise<GrayMetricsInput> {
    return withStorage('collectMetrics', async () => {
      const orderRows = await queryRows<{ status: string; cnt: string }>(
        pool,
        'SELECT status, COUNT(*)::text AS cnt FROM sales_orders GROUP BY status',
      );
      let orderTotal = 0;
      let orderSucceeded = 0;
      let ordersNeedingManual = 0;
      for (const row of orderRows) {
        const cnt = fromNumeric(row.cnt);
        orderTotal += cnt;
        if (row.status === 'shipped' || row.status === 'completed') orderSucceeded += cnt;
        if (row.status === 'exception') ordersNeedingManual += cnt;
      }

      const recon = await queryOne<{ item_count: string; mismatch_count: string }>(
        pool,
        'SELECT item_count, mismatch_count FROM inventory_reconciliation_runs ORDER BY started_at DESC, id DESC LIMIT 1',
      );
      let inventoryTotalSku = fromNumeric(recon?.item_count);
      let inventoryMismatchSku = fromNumeric(recon?.mismatch_count);
      if (inventoryTotalSku === 0) {
        const shadowRun = await queryOne<{
          primary_count: string;
          shadow_count: string;
          diff_count: string;
        }>(
          pool,
          `SELECT primary_count, shadow_count, diff_count FROM gray_shadow_runs
           WHERE dimension = 'inventory' ORDER BY compared_at DESC, id DESC LIMIT 1`,
        );
        inventoryTotalSku = Math.max(
          fromNumeric(shadowRun?.primary_count),
          fromNumeric(shadowRun?.shadow_count),
        );
        inventoryMismatchSku = fromNumeric(shadowRun?.diff_count);
      }

      const settled = await queryOne<{ total: string }>(
        pool,
        'SELECT COALESCE(SUM(total_amount), 0)::text AS total FROM settlements',
      );
      const unmatched = await queryOne<{ unmatched: string }>(
        pool,
        `SELECT COALESCE(SUM(ABS(diff)), 0)::text AS unmatched
         FROM settlement_allocations WHERE status != 'matched'`,
      );

      const dup = await queryOne<{ cnt: string }>(
        pool,
        `SELECT COUNT(*)::text AS cnt FROM (
           SELECT order_number AS n FROM sales_orders GROUP BY order_number HAVING COUNT(*) > 1
           UNION ALL
           SELECT order_number AS n FROM purchase_orders GROUP BY order_number HAVING COUNT(*) > 1
           UNION ALL
           SELECT shipment_number AS n FROM shipments GROUP BY shipment_number HAVING COUNT(*) > 1
           UNION ALL
           SELECT receipt_number AS n FROM purchase_receipts GROUP BY receipt_number HAVING COUNT(*) > 1
         ) dup`,
      );

      const calls = await queryOne<{ calls: string; errors: string }>(
        pool,
        `SELECT COUNT(*)::text AS calls,
                COALESCE(SUM(CASE WHEN success = false THEN 1 ELSE 0 END), 0)::text AS errors
         FROM ai_model_call_logs`,
      );

      const dead = await queryOne<{ cnt: string }>(
        pool,
        "SELECT COUNT(*)::text AS cnt FROM gray_dead_letters WHERE status = 'pending'",
      );

      return {
        orderTotal,
        orderSucceeded,
        inventoryTotalSku,
        inventoryMismatchSku,
        settlementTotalAmount: fromNumeric(settled?.total),
        settlementUnmatchedAmount: fromNumeric(unmatched?.unmatched),
        duplicateDocuments: fromNumeric(dup?.cnt),
        interfaceCalls: fromNumeric(calls?.calls),
        interfaceErrors: fromNumeric(calls?.errors),
        ordersNeedingManual,
        backfillDocuments: fromNumeric(dead?.cnt),
      };
    });
  }

  async recordMetricSnapshot(
    input: Partial<GrayMetricsInput> & {
      tenantId?: string;
      stage?: GrayStage;
      gate: GrayGateResult;
      windowStart?: string;
      windowEnd?: string;
    },
  ): Promise<MetricSnapshot> {
    return withStorage('recordMetricSnapshot', async () => {
      const id = generateId('gmetric');
      const takenAt = input.gate.evaluatedAt || new Date().toISOString();

      const row = await queryOne<Record<string, any>>(
        pool,
        `INSERT INTO gray_metric_snapshots
          (id, tenant_id, stage, order_success_rate, inventory_diff_rate, finance_diff_rate,
           duplicate_documents, interface_error_rate, manual_rate, backfill_documents, verdict,
           breaches, window_start, window_end, taken_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16)
         RETURNING *`,
        [
          id,
          input.tenantId ?? '',
          input.stage ?? 'S0',
          toNumeric(readReading(input.gate, 'orderSuccessRate')),
          toNumeric(readReading(input.gate, 'inventoryDiffRate')),
          toNumeric(readReading(input.gate, 'financeDiffRate')),
          Math.floor(readReading(input.gate, 'duplicateDocuments')),
          toNumeric(readReading(input.gate, 'interfaceErrorRate')),
          toNumeric(readReading(input.gate, 'manualRate')),
          Math.floor(readReading(input.gate, 'backfillDocuments')),
          input.gate.verdict,
          JSON.stringify(input.gate.breaches ?? []),
          input.windowStart ?? null,
          input.windowEnd ?? null,
          takenAt,
          new Date(),
        ],
      );
      if (!row) throw AppError.internal('指标快照写入后读取失败', { id });
      return rowToSnapshot(row);
    });
  }

  async listMetricSnapshots(limit = 50, tenantId?: string): Promise<MetricSnapshot[]> {
    return withStorage('listMetricSnapshots', async () => {
      const capped = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const rows = tenantId
        ? await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_metric_snapshots WHERE tenant_id = $1 ORDER BY taken_at DESC, id DESC LIMIT $2',
            [tenantId, capped],
          )
        : await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_metric_snapshots ORDER BY taken_at DESC, id DESC LIMIT $1',
            [capped],
          );
      return rows.map(rowToSnapshot);
    });
  }

  async latestMetricSnapshot(tenantId?: string): Promise<MetricSnapshot | null> {
    return withStorage('latestMetricSnapshot', async () => {
      const row = tenantId
        ? await queryOne<Record<string, any>>(
            pool,
            'SELECT * FROM gray_metric_snapshots WHERE tenant_id = $1 ORDER BY taken_at DESC, id DESC LIMIT 1',
            [tenantId],
          )
        : await queryOne<Record<string, any>>(
            pool,
            'SELECT * FROM gray_metric_snapshots ORDER BY taken_at DESC, id DESC LIMIT 1',
          );
      return row ? rowToSnapshot(row) : null;
    });
  }

  /**
   * 采集 → 判据 → 落快照 → 推导阶段动作。
   * 不直接改租户阶段：改阶段是显式动作（applyDecision），便于「先看指标再切线」。
   */
  async evaluateAndRecord(options: {
    tenantId?: string;
    stage?: GrayStage;
    metrics?: Partial<GrayMetricsInput>;
    windowStart?: string;
    windowEnd?: string;
    persist?: boolean;
  } = {}): Promise<EvaluateAndRecordResult> {
    const tenantId = options.tenantId ?? '';
    const collected = await this.collectMetrics();
    const metrics: GrayMetricsInput = { ...collected, ...(options.metrics ?? {}) };

    let stage = options.stage;
    if (!stage && tenantId) {
      stage = (await this.getTenantStage(tenantId)).stage;
    }
    stage = stage ?? 'S0';

    const previousSnapshot = await this.latestMetricSnapshot(tenantId || undefined);
    const gate = evaluateGate(metrics, { previousManualRate: previousSnapshot?.manualRate ?? null });
    const decision = decideStageAction(stage, gate);

    const snapshot =
      options.persist === false
        ? null
        : await this.recordMetricSnapshot({
            tenantId,
            stage,
            gate,
            windowStart: options.windowStart,
            windowEnd: options.windowEnd,
          });

    return { tenantId, stage, metrics, gate, snapshot, decision };
  }

  // ------------------------------------------
  // 切线快照（回滚安全基线）
  // ------------------------------------------

  private crossesWriteBoundary(from: GrayStage, to: GrayStage): boolean {
    return crossesWriteBoundary(from, to);
  }

  async recordCutover(input: RecordCutoverInput): Promise<CutoverRecord> {
    return withStorage('recordCutover', async () => {
      const tenantId = String(input.tenantId ?? '').trim();
      if (!tenantId) throw AppError.validation('tenantId 不能为空', { field: 'tenantId' });
      if (!isGrayStage(input.stage)) {
        throw AppError.validation(`未知灰度阶段：${String(input.stage)}`, { field: 'stage' });
      }

      const { takeInventorySnapshot = true } = input;
      let inventorySnapshotAt: string | null = null;
      let inventoryItemCount = 0;
      let ledgerMaxSeq = 0;

      if (takeInventorySnapshot) {
        const snapshot = await inventoryDataManager.takeSnapshot();
        inventorySnapshotAt = snapshot.takenAt;
        inventoryItemCount = snapshot.items.length;
        ledgerMaxSeq = snapshot.ledgerMaxSeq;
      }

      const id = generateId('gcut');
      const now = new Date();
      const row = await queryOne<Record<string, any>>(
        pool,
        `INSERT INTO gray_cutovers
          (id, tenant_id, stage, inventory_snapshot_at, inventory_item_count, ledger_max_seq, note, operator, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          id,
          tenantId,
          input.stage,
          inventorySnapshotAt,
          inventoryItemCount,
          ledgerMaxSeq,
          input.note ?? '',
          input.operator ?? null,
          now,
        ],
      );
      if (!row) throw AppError.internal('切线快照写入后读取失败', { id });

      logger.warn('灰度切线快照已生成', { tenantId, stage: input.stage, inventoryItemCount, ledgerMaxSeq });
      return rowToCutover(row);
    });
  }

  async latestCutover(tenantId: string): Promise<CutoverRecord | null> {
    return withStorage('latestCutover', async () => {
      const row = await queryOne<Record<string, any>>(
        pool,
        'SELECT * FROM gray_cutovers WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
        [tenantId],
      );
      return row ? rowToCutover(row) : null;
    });
  }

  async listCutovers(tenantId?: string, limit = 50): Promise<CutoverRecord[]> {
    return withStorage('listCutovers', async () => {
      const capped = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const rows = tenantId
        ? await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_cutovers WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
            [tenantId, capped],
          )
        : await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_cutovers ORDER BY created_at DESC, id DESC LIMIT $1',
            [capped],
          );
      return rows.map(rowToCutover);
    });
  }

  // ------------------------------------------
  // 阶段变更 / 回滚
  // ------------------------------------------

  /**
   * 落阶段变更事件并更新租户阶段（同一事务）。
   * 只记录增量动作（advance / rollback / hold-at-floor），保证「为什么回滚」可追溯。
   */
  async applyDecision(input: {
    tenantId: string;
    fromStage: GrayStage;
    decision: StageDecision;
    metricSnapshotId?: string | null;
    operator?: string;
  }): Promise<{ event: RollbackEvent | null; stage: TenantStage }> {
    const { tenantId, fromStage, decision } = input;
    const toStage = decision.target ?? fromStage;

    return withStorage('applyDecision', async () => {
      if (!decision.target) {
        const stage = await this.getTenantStage(tenantId);
        return { event: null, stage };
      }

      // 切线前快照：首次跨入写阶段（S2 及以上）必须先留存量基线
      if (decision.action === 'advance' && this.crossesWriteBoundary(fromStage, toStage)) {
        const cutover = await this.latestCutover(tenantId);
        if (!cutover) {
          throw AppError.validation(
            `租户 ${tenantId} 从 ${fromStage} 进入写阶段 ${toStage} 前必须先生成切线快照`,
            { tenantId, fromStage, toStage, hint: 'POST /api/gray/cutover 生成切线快照后再推进' },
          );
        }
      }

      const id = generateId('gevent');
      const createdAt = new Date();

      const stage = await withTransaction(async (client) => {
        const nextStage = await writeTenantStage(client, {
          tenantId,
          stage: toStage,
          reason: decision.reason,
          updatedBy: input.operator,
        });
        await execute(
          client,
          `INSERT INTO gray_rollback_events
            (id, tenant_id, from_stage, to_stage, action, reason, metric_snapshot_id, operator, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            id,
            tenantId,
            fromStage,
            toStage,
            decision.action,
            decision.reason,
            input.metricSnapshotId ?? null,
            input.operator ?? null,
            createdAt,
          ],
        );
        return nextStage;
      });

      logger.warn('灰度阶段已变更', { tenantId, from: fromStage, to: toStage, action: decision.action });

      return {
        event: {
          id,
          tenantId,
          fromStage,
          toStage,
          action: decision.action,
          reason: decision.reason,
          metricSnapshotId: input.metricSnapshotId ?? null,
          operator: input.operator ?? null,
          createdAt: createdAt.toISOString(),
        },
        stage,
      };
    });
  }

  async listRollbackEvents(tenantId?: string, limit = 50): Promise<RollbackEvent[]> {
    return withStorage('listRollbackEvents', async () => {
      const capped = Math.min(Math.max(Number(limit) || 50, 1), 200);
      const rows = tenantId
        ? await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_rollback_events WHERE tenant_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
            [tenantId, capped],
          )
        : await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_rollback_events ORDER BY created_at DESC, id DESC LIMIT $1',
            [capped],
          );
      return rows.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id ?? '',
        fromStage: r.from_stage as GrayStage,
        toStage: r.to_stage as GrayStage,
        action: r.action,
        reason: r.reason,
        metricSnapshotId: r.metric_snapshot_id ?? null,
        operator: r.operator ?? null,
        createdAt: timestampToIso(r.created_at),
      }));
    });
  }

  // ------------------------------------------
  // 双写死信队列
  // ------------------------------------------

  /**
   * 双写失败入队。业务性拒绝（400/404/409）不进死信——重放多少次都一样，只是噪音。
   */
  async enqueueDeadLetter(input: EnqueueDeadLetterInput): Promise<DeadLetter | null> {
    return withStorage('enqueueDeadLetter', async () => {
      const outcome = classifyDualWriteError(
        typeof input.error === 'object' && input.error !== null
          ? (input.error as { status?: number; code?: string; message?: string })
          : { message: String(input.error) },
      );

      if (!outcome.retryable) {
        logger.warn('双写被业务性拒绝，不进入死信队列', {
          idempotencyKey: input.idempotencyKey,
          reason: outcome.reason,
        });
        return null;
      }

      const now = new Date();
      const row = await queryOne<Record<string, any>>(
        pool,
        `INSERT INTO gray_dead_letters
          (id, idempotency_key, dimension, payload, error, attempts, status, last_attempt_at, resolved_at, created_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, 1, 'pending', $6, NULL, $6)
         ON CONFLICT (idempotency_key) DO UPDATE SET
           attempts = gray_dead_letters.attempts + 1,
           error = EXCLUDED.error,
           last_attempt_at = EXCLUDED.last_attempt_at
         RETURNING *`,
        [
          generateId('gdl'),
          input.idempotencyKey,
          input.dimension,
          JSON.stringify(input.payload ?? null),
          outcome.reason,
          now,
        ],
      );
      return row ? rowToDeadLetter(row) : null;
    });
  }

  async listDeadLetters(filter: { status?: string; limit?: number } = {}): Promise<DeadLetter[]> {
    return withStorage('listDeadLetters', async () => {
      const capped = Math.min(Math.max(Number(filter.limit) || 50, 1), 200);
      const rows = filter.status
        ? await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_dead_letters WHERE status = $1 ORDER BY created_at DESC, id DESC LIMIT $2',
            [filter.status, capped],
          )
        : await queryRows<Record<string, any>>(
            pool,
            'SELECT * FROM gray_dead_letters ORDER BY created_at DESC, id DESC LIMIT $1',
            [capped],
          );
      return rows.map(rowToDeadLetter);
    });
  }

  /** 标记死信已处理（重放成功）或放弃（人工确认无需补单） */
  async resolveDeadLetter(id: string, status: 'replayed' | 'discarded'): Promise<DeadLetter | null> {
    return withStorage('resolveDeadLetter', async () => {
      const now = new Date();
      const row = await queryOne<Record<string, any>>(
        pool,
        'UPDATE gray_dead_letters SET status = $1, resolved_at = $2 WHERE id = $3 RETURNING *',
        [status, now, id],
      );
      if (!row) throw AppError.notFound('死信记录不存在', { id });
      return rowToDeadLetter(row);
    });
  }
}

function readReading(gate: GrayGateResult, key: string): number {
  return gate.readings.find((r) => r.key === key)?.value ?? 0;
}

export const grayReleaseDataManager = new GrayReleaseDataManager();
