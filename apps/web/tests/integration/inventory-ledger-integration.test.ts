/**
 * 库存流水与快照 —— 真实 PostgreSQL 集成测试
 *
 * 走完整链路：版本化迁移建表 → 记账（事务 + 幂等）→ 余额派生 → 快照 → 对账。
 * 使用独立测试库 TEST_DATABASE_URL（zaep_test_3），每个用例前 DROP SCHEMA 重建，
 * 不复用开发库，也不依赖本地 JSON/SQLite。
 *
 * 注意：DATABASE_URL 必须在动态 import 业务模块前设置，故用 vi.resetModules + 动态 import。
 */

import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const WH = 'wh_main';

describePostgres('库存流水与快照（PostgreSQL 事务实现）', () => {
  let migrationPool: Pool;
  let inventoryDataManager: typeof import('@/storage/database/inventoryDataManager')['inventoryDataManager'];

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
    inventoryDataManager = (
      await import('@/storage/database/inventoryDataManager')
    ).inventoryDataManager;
  });

  afterEach(async () => {
    const dbClient = await import('../../src/lib/db-client');
    await dbClient.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  describe('迁移与默认仓库', () => {
    it('首次访问自动创建默认主仓（幂等）', async () => {
      const first = await inventoryDataManager.listWarehouses();
      expect(first.map((w) => w.id)).toContain(WH);

      const second = await inventoryDataManager.listWarehouses();
      expect(second.filter((w) => w.id === WH)).toHaveLength(1);

      // 默认仓库真实落在 inventory_warehouses 表中
      const rows = await migrationPool.query(
        'SELECT id, code, is_active FROM inventory_warehouses WHERE id = $1',
        [WH],
      );
      expect(rows.rows).toEqual([{ id: WH, code: 'WH-MAIN', is_active: true }]);
    });
  });

  describe('记账与余额派生', () => {
    it('期初建账 → 在库等于期初量，可用量随之', async () => {
      const result = await inventoryDataManager.recordMovement({
        movementType: 'opening',
        sku: 'SKU-OPEN',
        warehouseId: WH,
        quantity: 100,
        unitCost: 12,
      });

      expect(result.applied).toBe(true);
      expect(result.entries).toHaveLength(1);
      expect(result.balance).toMatchObject({ onHand: 100, reserved: 0, available: 100, inTransit: 0 });

      const fetched = await inventoryDataManager.getBalance('SKU-OPEN', WH);
      expect(fetched.onHand).toBe(100);

      // 数量以 numeric(20,6) 字符串守恒落库，而不是 JS 浮点
      const rows = await migrationPool.query(
        'SELECT quantity::text AS q, unit_cost::text AS c FROM inventory_ledger WHERE sku = $1',
        ['SKU-OPEN'],
      );
      expect(rows.rows).toEqual([{ q: '100.000000', c: '12.000000' }]);
    });

    it('采购入库 / 在途 / 到货 串起来：在途转在库', async () => {
      await inventoryDataManager.recordMovement({ movementType: 'purchase_in_transit', sku: 'SKU-TR', warehouseId: WH, quantity: 50 });
      let b = await inventoryDataManager.getBalance('SKU-TR', WH);
      expect(b).toMatchObject({ onHand: 0, inTransit: 50 });

      await inventoryDataManager.recordMovement({ movementType: 'transit_received', sku: 'SKU-TR', warehouseId: WH, quantity: 50 });
      b = await inventoryDataManager.getBalance('SKU-TR', WH);
      expect(b).toMatchObject({ onHand: 50, inTransit: 0 });
    });

    it('锁定不减少在库但减少可用；锁定出库同时扣减在库与锁定', async () => {
      await inventoryDataManager.recordMovement({ movementType: 'opening', sku: 'SKU-RES', warehouseId: WH, quantity: 30 });

      await inventoryDataManager.recordMovement({ movementType: 'sale_reserve', sku: 'SKU-RES', warehouseId: WH, quantity: 10 });
      let b = await inventoryDataManager.getBalance('SKU-RES', WH);
      expect(b).toMatchObject({ onHand: 30, reserved: 10, available: 20 });

      await inventoryDataManager.recordMovement({ movementType: 'ship_reserved', sku: 'SKU-RES', warehouseId: WH, quantity: 10 });
      b = await inventoryDataManager.getBalance('SKU-RES', WH);
      expect(b).toMatchObject({ onHand: 20, reserved: 0, available: 20 });
    });

    it('一次动作的多条流水共享同一 groupId，且可整组查回', async () => {
      const result = await inventoryDataManager.recordMovement({
        movementType: 'ship_reserved',
        sku: 'SKU-RES',
        warehouseId: WH,
        quantity: 1,
      });
      expect(result.entries).toHaveLength(2);
      expect(new Set(result.entries.map((e) => e.groupId))).toEqual(new Set([result.groupId]));
      expect(new Set(result.entries.map((e) => e.bucket))).toEqual(new Set(['reserved', 'on_hand']));
    });

    it('六位小数守恒：0.1 + 0.2 精确等于 0.3，落库为 numeric 字符串', async () => {
      await inventoryDataManager.recordMovement({ movementType: 'opening', sku: 'SKU-DEC', warehouseId: WH, quantity: 0.1 });
      await inventoryDataManager.recordMovement({ movementType: 'purchase_in', sku: 'SKU-DEC', warehouseId: WH, quantity: 0.2 });

      const b = await inventoryDataManager.getBalance('SKU-DEC', WH);
      expect(b.onHand).toBe(0.3);

      const rows = await migrationPool.query(
        'SELECT quantity::text AS q FROM inventory_ledger WHERE sku = $1 ORDER BY quantity DESC',
        ['SKU-DEC'],
      );
      expect(rows.rows.map((r) => r.q)).toEqual(['0.200000', '0.100000']);
    });
  });

  describe('幂等', () => {
    it('同一 idempotencyKey 重复提交只记一次账', async () => {
      const key = 'idem-sequential-1';
      const payload = {
        movementType: 'purchase_in' as const,
        sku: 'SKU-IDEM',
        warehouseId: WH,
        quantity: 7,
        idempotencyKey: key,
      };

      const first = await inventoryDataManager.recordMovement(payload);
      expect(first.applied).toBe(true);
      expect(first.balance.onHand).toBe(7);

      const second = await inventoryDataManager.recordMovement(payload);
      expect(second.applied).toBe(false);
      expect(second.balance.onHand).toBe(7);
      expect(second.entries).toHaveLength(first.entries.length);

      // 库里只应有一组流水
      const movements = await inventoryDataManager.listMovements({ sku: 'SKU-IDEM' });
      expect(movements).toHaveLength(1);

      const idem = await migrationPool.query(
        'SELECT key, entry_count FROM inventory_idempotency WHERE key = $1',
        [key],
      );
      expect(idem.rows).toEqual([{ key, entry_count: 1 }]);
    });
  });

  describe('并发幂等', () => {
    it('同一幂等键并发提交只产生一次效果', async () => {
      const key = 'idem-concurrent-1';
      const payload = {
        movementType: 'purchase_in' as const,
        sku: 'SKU-CONC',
        warehouseId: WH,
        quantity: 9,
        idempotencyKey: key,
      };

      const [a, b] = await Promise.all([
        inventoryDataManager.recordMovement(payload),
        inventoryDataManager.recordMovement(payload),
      ]);

      expect([a.applied, b.applied].filter(Boolean)).toHaveLength(1);
      const movements = await inventoryDataManager.listMovements({ sku: 'SKU-CONC' });
      expect(movements).toHaveLength(1);
      const balance = await inventoryDataManager.getBalance('SKU-CONC', WH);
      expect(balance.onHand).toBe(9);
    });

    it('同一幂等键不同请求体返回 409 冲突，不重复记账', async () => {
      await inventoryDataManager.recordMovement({
        movementType: 'purchase_in',
        sku: 'SKU-CONFLICT-A',
        warehouseId: WH,
        quantity: 1,
        idempotencyKey: 'idem-conflict-1',
      });

      await expect(
        inventoryDataManager.recordMovement({
          movementType: 'purchase_in',
          sku: 'SKU-CONFLICT-B',
          warehouseId: WH,
          quantity: 1,
          idempotencyKey: 'idem-conflict-1',
        }),
      ).rejects.toMatchObject({ statusCode: 409 });

      const rows = await migrationPool.query(
        'SELECT sku FROM inventory_ledger WHERE sku LIKE $1',
        ['SKU-CONFLICT-%'],
      );
      expect(rows.rows).toEqual([{ sku: 'SKU-CONFLICT-A' }]);
    });
  });

  describe('业务约束', () => {
    it('超卖不阻断写入，但会返回负可用告警', async () => {
      const result = await inventoryDataManager.recordMovement({
        movementType: 'sale_out',
        sku: 'SKU-SHORT',
        warehouseId: WH,
        quantity: 5,
      });
      expect(result.balance.available).toBe(-5);
      expect(result.violations.map((v) => v.bucket)).toContain('available');
    });

    it('未知仓库 → 400', async () => {
      await expect(
        inventoryDataManager.recordMovement({ movementType: 'purchase_in', sku: 'X', warehouseId: 'no_such_wh', quantity: 1 })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('数量为负 / 类型非法 → 400', async () => {
      await expect(
        inventoryDataManager.recordMovement({ movementType: 'purchase_in', sku: 'X', warehouseId: WH, quantity: -3 })
      ).rejects.toMatchObject({ statusCode: 400 });

      await expect(
        inventoryDataManager.recordMovement({ movementType: 'bogus' as never, sku: 'X', warehouseId: WH, quantity: 1 })
      ).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('快照与对账', () => {
    it('快照物化当前余额，且立即对账应全部 ok', async () => {
      // 先造一些流水，保证快照有可比对的内容
      await inventoryDataManager.recordMovement({ movementType: 'opening', sku: 'SKU-SNAP-A', warehouseId: WH, quantity: 12 });
      await inventoryDataManager.recordMovement({ movementType: 'purchase_in', sku: 'SKU-SNAP-B', warehouseId: WH, quantity: 3 });

      const snapshot = await inventoryDataManager.takeSnapshot();
      expect(snapshot.items.length).toBeGreaterThan(0);
      expect(snapshot.ledgerMaxSeq).toBeGreaterThan(0);

      const latest = await inventoryDataManager.getLatestSnapshot();
      expect(latest).not.toBeNull();
      expect(latest!.takenAt).toBe(snapshot.takenAt);

      const recon = await inventoryDataManager.reconcile({ note: 'snapshot 后立即对账' });
      expect(recon.run.mismatchCount).toBe(0);
      expect(recon.items.every((i) => i.status === 'ok')).toBe(true);
    });

    it('快照之后新增流水 → 对账报出差异，并落库可查', async () => {
      // 先在 SKU-OPEN 上建账并留快照，再新增流水，制造可解释的 25 差额
      await inventoryDataManager.recordMovement({
        movementType: 'opening',
        sku: 'SKU-OPEN',
        warehouseId: WH,
        quantity: 100,
      });
      await inventoryDataManager.takeSnapshot();

      await inventoryDataManager.recordMovement({
        movementType: 'purchase_in',
        sku: 'SKU-OPEN',
        warehouseId: WH,
        quantity: 25,
      });

      const recon = await inventoryDataManager.reconcile({ note: '新增流水后对账' });
      const drift = recon.items.find((i) => i.sku === 'SKU-OPEN' && i.warehouseId === WH);
      expect(drift).toBeDefined();
      expect(drift!.status).toBe('mismatch');
      expect(drift!.diff).toBe(25);
      expect(recon.run.mismatchCount).toBeGreaterThan(0);

      const runs = await inventoryDataManager.listReconciliationRuns(5);
      expect(runs[0].id).toBe(recon.run.id);
      expect(runs[0].mismatchCount).toBe(recon.run.mismatchCount);
    });
  });

  describe('故障语义', () => {
    it('查询失败必须抛 503，不得返回空结果冒充成功', async () => {
      await migrationPool.query('DROP TABLE inventory_ledger');
      await expect(inventoryDataManager.getBalance('X', WH)).rejects.toMatchObject({ statusCode: 503 });
      await expect(inventoryDataManager.listBalances()).rejects.toMatchObject({ statusCode: 503 });
    });
  });
});
