/**
 * 灰度上线 —— 真实 PostgreSQL 集成测试（回滚预案验证）
 *
 * 走完整链路：版本化迁移建表 → 开关/阶段落库 → 解析门控 → 指标采集与判据 →
 * 阶段动作落库（推进 / 回滚事件）→ 回滚窗口约束 → 双写死信入队 / 重放。
 * 使用独立测试库 TEST_DATABASE_URL（zaep_test_3），每个用例前 DROP SCHEMA 重建。
 *
 * 注意：DATABASE_URL 必须在动态 import 业务模块前设置，故用 vi.resetModules + 动态 import。
 */

import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('灰度发布（PostgreSQL 事务实现）', () => {
  let migrationPool: Pool;
  let grayReleaseDataManager: typeof import('@/storage/database/grayReleaseDataManager')['grayReleaseDataManager'];

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
    grayReleaseDataManager = (
      await import('@/storage/database/grayReleaseDataManager')
    ).grayReleaseDataManager;
  });

  afterEach(async () => {
    const dbClient = await import('../../src/lib/db-client');
    await dbClient.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  const healthy = {
    orderTotal: 1000,
    orderSucceeded: 998,
    inventoryTotalSku: 100,
    inventoryMismatchSku: 0,
    settlementTotalAmount: 100000,
    settlementUnmatchedAmount: 10,
    duplicateDocuments: 0,
    interfaceCalls: 5000,
    interfaceErrors: 20,
    ordersNeedingManual: 10,
    backfillDocuments: 0,
  };

  // ------------------------------------------------------------
  // 功能开关：落库与门控
  // ------------------------------------------------------------

  describe('灰度开关：落库与门控', () => {
    it('迁移后开关表就绪，且未配置时一律关闭（fail-closed）', async () => {
      const flags = await grayReleaseDataManager.listFlags();
      expect(flags.length).toBe(8);
      expect(flags.every((f) => f.enabled === false)).toBe(true);

      // 未配置的行不写库，读取时回落到登记表默认值
      const rows = await migrationPool.query('SELECT COUNT(*)::int AS cnt FROM gray_flags');
      expect(rows.rows[0].cnt).toBe(0);
    });

    it('阶段不足时即便开关全开也不放行（阶段闸门优先于白名单）', async () => {
      await grayReleaseDataManager.upsertFlag({
        key: 'erp.trade.closure',
        enabled: true,
        percent: 100,
        tenantAllowlist: ['t-gate'],
      });
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-gate', stage: 'S1' });

      const resolved = await grayReleaseDataManager.isEnabled('erp.trade.closure', { tenantId: 't-gate' });
      expect(resolved.enabled).toBe(false);
      expect(resolved.source).toBe('stage-gate');
    });

    it('阶段达标后按百分比放行，且同一租户结果稳定', async () => {
      await grayReleaseDataManager.upsertFlag({ key: 'erp.trade.closure', enabled: true, percent: 100, tenantAllowlist: [] });
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-open', stage: 'S3' });

      const first = await grayReleaseDataManager.isEnabled('erp.trade.closure', { tenantId: 't-open' });
      const second = await grayReleaseDataManager.isEnabled('erp.trade.closure', { tenantId: 't-open' });
      expect(first.enabled).toBe(true);
      expect(first.enabled).toBe(second.enabled);
      expect(first.source).toBe(second.source);
    });

    it('紧急拉黑优先级高于百分比放量', async () => {
      await grayReleaseDataManager.upsertFlag({
        key: 'erp.trade.closure',
        enabled: true,
        percent: 100,
        tenantBlocklist: ['t-open'],
      });
      // 黑名单判定在阶段闸门之后，需保证阶段已达标
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-open', stage: 'S3' });

      const resolved = await grayReleaseDataManager.isEnabled('erp.trade.closure', { tenantId: 't-open' });
      expect(resolved.enabled).toBe(false);
      expect(resolved.source).toBe('blocklist');
    });

    it('按仓库维度放量（白名单命中即放行，不受百分比限制）', async () => {
      await grayReleaseDataManager.upsertFlag({
        key: 'erp.shipment',
        enabled: true,
        percent: 0,
        warehouseAllowlist: ['wh_main'],
      });
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-wh', stage: 'S2' });

      const resolved = await grayReleaseDataManager.isEnabled('erp.shipment', {
        tenantId: 't-wh',
        warehouseIds: ['wh_main'],
      });
      expect(resolved.enabled).toBe(true);
      expect(resolved.source).toBe('allowlist');
    });

    it('输入校验：非法百分比 / 未知开关被拒绝，不落库', async () => {
      await expect(
        grayReleaseDataManager.upsertFlag({ key: 'erp.trade.closure', percent: 150 })
      ).rejects.toThrow();

      await expect(
        grayReleaseDataManager.upsertFlag({ key: 'erp.not.exist' as never })
      ).rejects.toThrow();

      await expect(
        grayReleaseDataManager.upsertTenantStage({ tenantId: 't-x', stage: 'S9' as never })
      ).rejects.toThrow();

      await expect(
        grayReleaseDataManager.upsertTenantStage({ tenantId: '  ', stage: 'S1' })
      ).rejects.toThrow();

      const flags = await migrationPool.query('SELECT COUNT(*)::int AS cnt FROM gray_flags');
      expect(flags.rows[0].cnt).toBe(0);
    });
  });

  // ------------------------------------------------------------
  // 指标判据 → 阶段动作（推进 / 回滚）
  // ------------------------------------------------------------

  describe('指标闸门：推进与回滚', () => {
    it('指标全绿时推导「推进」，applyDecision 落推进事件并前进一档', async () => {
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-advance', stage: 'S2' });

      const evaluated = await grayReleaseDataManager.evaluateAndRecord({
        tenantId: 't-advance',
        metrics: healthy,
      });
      expect(evaluated.gate.verdict).toBe('pass');
      expect(evaluated.decision).toMatchObject({ action: 'advance', target: 'S3' });
      expect(evaluated.snapshot?.verdict).toBe('pass');

      const { event, stage } = await grayReleaseDataManager.applyDecision({
        tenantId: 't-advance',
        fromStage: evaluated.stage,
        decision: evaluated.decision,
        metricSnapshotId: evaluated.snapshot?.id ?? null,
        operator: 'ops',
      });

      expect(event?.action).toBe('advance');
      expect(stage.stage).toBe('S3');
    });

    it('库存差异非 0 命中硬闸门 → 回滚一档并留痕（可追溯到快照）', async () => {
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-rollback', stage: 'S3' });

      const evaluated = await grayReleaseDataManager.evaluateAndRecord({
        tenantId: 't-rollback',
        metrics: { ...healthy, inventoryMismatchSku: 1 },
      });
      expect(evaluated.gate.verdict).toBe('rollback');
      expect(evaluated.decision).toMatchObject({ action: 'rollback', target: 'S2' });

      const { event, stage } = await grayReleaseDataManager.applyDecision({
        tenantId: 't-rollback',
        fromStage: evaluated.stage,
        decision: evaluated.decision,
        metricSnapshotId: evaluated.snapshot?.id ?? null,
        operator: 'ops',
      });

      expect(event?.action).toBe('rollback');
      expect(stage.stage).toBe('S2');

      const events = await grayReleaseDataManager.listRollbackEvents('t-rollback');
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ fromStage: 'S3', toStage: 'S2' });
      expect(events[0].metricSnapshotId).toBe(evaluated.snapshot?.id ?? null);
    });

    it('S0 命中回滚判据时无处可退：hold 不落事件、不改阶段（避免空转）', async () => {
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-floor', stage: 'S0' });

      const evaluated = await grayReleaseDataManager.evaluateAndRecord({
        tenantId: 't-floor',
        metrics: { ...healthy, duplicateDocuments: 1 },
      });
      expect(evaluated.decision.action).toBe('hold');
      expect(evaluated.decision.target).toBeNull();

      const before = await grayReleaseDataManager.listRollbackEvents('t-floor');
      const { event, stage } = await grayReleaseDataManager.applyDecision({
        tenantId: 't-floor',
        fromStage: 'S0',
        decision: evaluated.decision,
      });

      expect(event).toBeNull();
      expect(stage.stage).toBe('S0');
      expect(await grayReleaseDataManager.listRollbackEvents('t-floor')).toHaveLength(before.length);
    });
  });

  // ------------------------------------------------------------
  // 回滚窗口：超窗只允许正向修复
  // ------------------------------------------------------------

  describe('回滚窗口', () => {
    it('切线后 72h 内允许回滚；超窗后按超窗处理（需人工确认）', async () => {
      const { isWithinRollbackWindow, DEFAULT_ROLLBACK_WINDOW_HOURS } = await import('@/lib/gray/feature-flags');

      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-window', stage: 'S3' });
      const fresh = await grayReleaseDataManager.getTenantStage('t-window');
      expect(isWithinRollbackWindow(fresh.updatedAt, DEFAULT_ROLLBACK_WINDOW_HOURS)).toBe(true);

      // 模拟「上次阶段变更发生在 10 天前」，直接改库以绕过写入时刷新 updated_at
      const stale = new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString();
      await migrationPool.query('UPDATE gray_tenant_stages SET updated_at = $1 WHERE tenant_id = $2', [
        stale,
        't-window',
      ]);

      const reloaded = await grayReleaseDataManager.getTenantStage('t-window');
      expect(reloaded.updatedAt).toBe(stale);
      expect(isWithinRollbackWindow(reloaded.updatedAt, DEFAULT_ROLLBACK_WINDOW_HOURS)).toBe(false);
    });
  });

  // ------------------------------------------------------------
  // 双写死信：补单工具
  // ------------------------------------------------------------

  describe('双写死信（补单工具）', () => {
    it('系统性失败入队，重复入队只累加 attempts（不产生重复补单）', async () => {
      const first = await grayReleaseDataManager.enqueueDeadLetter({
        idempotencyKey: 'order:SO-1:create',
        dimension: 'order',
        payload: { orderNumber: 'SO-1' },
        error: { status: 503, message: 'DB 不可用' },
      });
      expect(first?.status).toBe('pending');
      expect(first?.attempts).toBe(1);

      const second = await grayReleaseDataManager.enqueueDeadLetter({
        idempotencyKey: 'order:SO-1:create',
        dimension: 'order',
        payload: { orderNumber: 'SO-1' },
        error: { status: 503, message: 'DB 仍不可用' },
      });
      expect(second?.id).toBe(first?.id);
      expect(second?.attempts).toBe(2);

      const pending = await grayReleaseDataManager.listDeadLetters({ status: 'pending' });
      expect(pending.filter((d) => d.idempotencyKey === 'order:SO-1:create')).toHaveLength(1);
    });

    it('业务性拒绝（409）不进死信，避免无意义重放噪音', async () => {
      const result = await grayReleaseDataManager.enqueueDeadLetter({
        idempotencyKey: 'order:SO-2:create',
        dimension: 'order',
        payload: { orderNumber: 'SO-2' },
        error: { status: 409, message: '状态冲突' },
      });
      expect(result).toBeNull();

      const all = await grayReleaseDataManager.listDeadLetters({ limit: 200 });
      expect(all.some((d) => d.idempotencyKey === 'order:SO-2:create')).toBe(false);
    });

    it('重放成功后标记 replayed；不存在的死信报 404', async () => {
      const created = await grayReleaseDataManager.enqueueDeadLetter({
        idempotencyKey: 'inventory:SKU-A:adjust',
        dimension: 'inventory',
        payload: { sku: 'SKU-A' },
        error: { status: 500, message: '超时' },
      });

      const resolved = await grayReleaseDataManager.resolveDeadLetter(created!.id, 'replayed');
      expect(resolved?.status).toBe('replayed');
      expect(resolved?.resolvedAt).toBeTruthy();

      await expect(grayReleaseDataManager.resolveDeadLetter('gdl_not_exist', 'replayed')).rejects.toThrow();
    });

    it('补单数量进入指标口径（backfillDocuments）', async () => {
      await grayReleaseDataManager.enqueueDeadLetter({
        idempotencyKey: 'order:SO-3:create',
        dimension: 'order',
        payload: { orderNumber: 'SO-3' },
        error: { status: 503, message: 'DB 不可用' },
      });

      const metrics = await grayReleaseDataManager.collectMetrics();
      expect(metrics.backfillDocuments).toBeGreaterThanOrEqual(1);
    });
  });

  // ------------------------------------------------------------
  // 影子双跑：落库与差异明细
  // ------------------------------------------------------------

  describe('影子双跑：比对落库', () => {
    it('比对结果与差异明细一并落库，可按 runId 回查', async () => {
      const { run, result } = await grayReleaseDataManager.recordShadowRun({
        dimension: 'inventory',
        primary: [
          { key: 'SKU-A::wh_main', dimension: 'inventory', quantity: 100 },
          { key: 'SKU-B::wh_main', dimension: 'inventory', quantity: 50 },
        ],
        shadow: [
          { key: 'SKU-A::wh_main', dimension: 'inventory', quantity: 100 },
          { key: 'SKU-B::wh_main', dimension: 'inventory', quantity: 45 },
        ],
        note: '灰度期每 15 分钟一轮',
      });

      expect(result.diffCount).toBe(1);
      expect(result.diffRate).toBe(50);

      const diffs = await grayReleaseDataManager.listShadowDiffs(run.id);
      expect(diffs).toHaveLength(1);
      expect(diffs[0]).toMatchObject({ key: 'SKU-B::wh_main', type: 'value_mismatch', quantityDiff: 5 });

      const latest = await grayReleaseDataManager.latestShadowRun('inventory');
      expect(latest?.id).toBe(run.id);
    });

    it('库存指标缺失对账数据时回落到影子双跑口径', async () => {
      await grayReleaseDataManager.recordShadowRun({
        dimension: 'inventory',
        primary: [
          { key: 'SKU-A::wh_main', dimension: 'inventory', quantity: 100 },
          { key: 'SKU-B::wh_main', dimension: 'inventory', quantity: 50 },
        ],
        shadow: [
          { key: 'SKU-A::wh_main', dimension: 'inventory', quantity: 100 },
          { key: 'SKU-B::wh_main', dimension: 'inventory', quantity: 45 },
        ],
      });

      const metrics = await grayReleaseDataManager.collectMetrics();
      expect(metrics.inventoryTotalSku).toBeGreaterThanOrEqual(2);
      expect(metrics.inventoryMismatchSku).toBeGreaterThanOrEqual(1);
    });
  });

  // ------------------------------------------------------------
  // 故障语义
  // ------------------------------------------------------------

  describe('故障语义', () => {
    it('查询失败必须抛 503，不得返回兜底空数据', async () => {
      await migrationPool.query('DROP TABLE gray_flags');
      await expect(grayReleaseDataManager.listFlags()).rejects.toMatchObject({ statusCode: 503 });
    });
  });
});
