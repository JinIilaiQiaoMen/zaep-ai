/**
 * 交易闭环 —— 真实 PostgreSQL 集成测试
 *
 * 走完整链路：版本化迁移建表 → 销售订单（建单/审核锁库存/取消释放）→
 * 采购单（下单在途/到货入库/收口）→ 履约发货（锁定出库/退回入库）→
 * 财务（成本分摊/结算核销/利润快照）。
 *
 * 使用独立测试库 TEST_DATABASE_URL（zaep_test_3），每个用例前 DROP SCHEMA 重建。
 * 注意：DATABASE_URL 必须在动态 import 业务模块前设置，故用 vi.resetModules + 动态 import。
 */

import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const WH = 'wh_main';

describePostgres('交易闭环（PostgreSQL 事务实现）', () => {
  let migrationPool: Pool;
  let salesOrderDataManager: typeof import('@/storage/database/salesOrderDataManager')['salesOrderDataManager'];
  let purchaseOrderDataManager: typeof import('@/storage/database/purchaseOrderDataManager')['purchaseOrderDataManager'];
  let shipmentDataManager: typeof import('@/storage/database/shipmentDataManager')['shipmentDataManager'];
  let financeDataManager: typeof import('@/storage/database/financeDataManager')['financeDataManager'];
  let inventoryDataManager: typeof import('@/storage/database/inventoryDataManager')['inventoryDataManager'];

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });

    salesOrderDataManager = (await import('@/storage/database/salesOrderDataManager')).salesOrderDataManager;
    purchaseOrderDataManager = (await import('@/storage/database/purchaseOrderDataManager')).purchaseOrderDataManager;
    shipmentDataManager = (await import('@/storage/database/shipmentDataManager')).shipmentDataManager;
    financeDataManager = (await import('@/storage/database/financeDataManager')).financeDataManager;
    inventoryDataManager = (await import('@/storage/database/inventoryDataManager')).inventoryDataManager;

    // 保证默认仓库存在
    await inventoryDataManager.listWarehouses();
  });

  afterEach(async () => {
    const dbClient = await import('../../src/lib/db-client');
    await dbClient.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  // ------------------------------------------------------------
  // 销售订单
  // ------------------------------------------------------------

  describe('销售订单：建单与幂等', () => {
    it('建单成功，金额由行汇总得出', async () => {
      const { created, order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-001',
        customerName: '测试客户',
        lines: [
          { sku: 'SKU-A', quantity: 10, unitPrice: 20 },
          { sku: 'SKU-B', quantity: 5, unitPrice: 10 },
        ],
      });
      expect(created).toBe(true);
      expect(order.status).toBe('pending_review');
      expect(order.totalAmount).toBe(250);
      expect(order.lines).toHaveLength(2);

      // 主表 + 行 + 状态日志真实落 PostgreSQL，金额为 numeric 字符串
      const rows = await migrationPool.query(
        'SELECT total_amount::text AS total, status FROM sales_orders WHERE id = $1',
        [order.id],
      );
      expect(rows.rows).toEqual([{ total: '250.000000', status: 'pending_review' }]);
    });

    it('同平台订单重复归集只建一次', async () => {
      const payload = {
        channel: 'shopify',
        shopId: 'shop-1',
        channelOrderNo: 'PLAT-1001',
        lines: [{ sku: 'SKU-A', quantity: 1, unitPrice: 100 }],
      };
      const first = await salesOrderDataManager.createOrder(payload);
      const second = await salesOrderDataManager.createOrder(payload);
      expect(first.created).toBe(true);
      expect(second.created).toBe(false);
      expect(second.order.id).toBe(first.order.id);

      const count = await migrationPool.query(
        "SELECT COUNT(*)::int AS cnt FROM sales_orders WHERE channel = 'shopify' AND channel_order_no = 'PLAT-1001'",
      );
      expect(count.rows[0].cnt).toBe(1);
    });

    it('缺少明细行被拒绝', async () => {
      await expect(salesOrderDataManager.createOrder({ lines: [] })).rejects.toThrow();
    });
  });

  describe('销售订单：状态机与库存联动', () => {
    it('审核通过锁定库存，取消释放锁定', async () => {
      await inventoryDataManager.recordMovement({
        movementType: 'opening',
        sku: 'SKU-LOCK',
        warehouseId: WH,
        quantity: 100,
      });

      const { order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-LOCK',
        lines: [{ sku: 'SKU-LOCK', quantity: 30, unitPrice: 10 }],
      });

      const approved = await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_process' });
      expect(approved.inventoryEffects).toEqual(['sale_reserve']);
      let balance = await inventoryDataManager.getBalance('SKU-LOCK', WH);
      expect(balance).toMatchObject({ onHand: 100, reserved: 30, available: 70 });

      const cancelled = await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'cancelled' });
      expect(cancelled.inventoryEffects).toEqual(['sale_release']);
      balance = await inventoryDataManager.getBalance('SKU-LOCK', WH);
      expect(balance).toMatchObject({ onHand: 100, reserved: 0, available: 100 });
    });

    it('非法迁移被拒绝且不改变状态', async () => {
      const { order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-BAD',
        lines: [{ sku: 'SKU-X', quantity: 1, unitPrice: 1 }],
      });
      await expect(
        salesOrderDataManager.transitionOrder(order.id, { toStatus: 'shipped' })
      ).rejects.toThrow();

      const after = await salesOrderDataManager.getOrder(order.id);
      expect(after!.status).toBe('pending_review');
    });

    it('状态流转日志只追加，可完整回溯', async () => {
      const { order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-LOG',
        lines: [{ sku: 'SKU-LOG', quantity: 1, unitPrice: 1 }],
      });
      await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_process' });
      await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'picking' });

      const log = await salesOrderDataManager.getStatusLog(order.id);
      expect(log.map((l) => l.toStatus)).toEqual(['pending_review', 'pending_process', 'picking']);
    });
  });

  // ------------------------------------------------------------
  // 采购订单
  // ------------------------------------------------------------

  describe('采购订单：下单 / 到货 / 收口', () => {
    it('确认下单记在途，到货后在途转在库并自动收口', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-001',
        supplierName: '供应商A',
        lines: [{ sku: 'SKU-P1', quantity: 100, unitPrice: 8 }],
      });
      expect(order.status).toBe('draft');

      // 草稿不能直接确认
      await expect(
        purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' })
      ).rejects.toThrow();

      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_approval' });
      const confirmed = await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' });
      expect(confirmed.inventoryEffects).toEqual(['purchase_in_transit']);

      let balance = await inventoryDataManager.getBalance('SKU-P1', WH);
      expect(balance).toMatchObject({ onHand: 0, inTransit: 100 });

      // 部分到货
      const partial = await purchaseOrderDataManager.receive(order.id, {
        lines: [{ sku: 'SKU-P1', quantity: 40 }],
      });
      expect(partial.applied).toBe(true);
      expect(partial.completed).toBe(false);
      expect(partial.order.status).toBe('partially_received');

      balance = await inventoryDataManager.getBalance('SKU-P1', WH);
      expect(balance).toMatchObject({ onHand: 40, inTransit: 60 });

      // 剩余到货 → 收口
      const rest = await purchaseOrderDataManager.receive(order.id, {
        lines: [{ sku: 'SKU-P1', quantity: 60 }],
      });
      expect(rest.completed).toBe(true);
      expect(rest.order.status).toBe('received');

      balance = await inventoryDataManager.getBalance('SKU-P1', WH);
      expect(balance).toMatchObject({ onHand: 100, inTransit: 0 });
    });

    it('到货量超出来单量被拒绝', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-OVER',
        lines: [{ sku: 'SKU-P2', quantity: 10, unitPrice: 5 }],
      });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_approval' });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' });

      await expect(
        purchaseOrderDataManager.receive(order.id, { lines: [{ sku: 'SKU-P2', quantity: 11 }] })
      ).rejects.toThrow();
    });

    it('未确认的采购单不允许收货', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-DRAFT',
        lines: [{ sku: 'SKU-P3', quantity: 5, unitPrice: 5 }],
      });
      await expect(
        purchaseOrderDataManager.receive(order.id, { lines: [{ sku: 'SKU-P3', quantity: 1 }] })
      ).rejects.toThrow();
    });

    it('到货登记幂等：同一收货单号重复提交不重复入库', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-IDEM',
        lines: [{ sku: 'SKU-P4', quantity: 20, unitPrice: 3 }],
      });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_approval' });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' });

      const first = await purchaseOrderDataManager.receive(order.id, {
        receiptNumber: 'RCV-IDEM-1',
        lines: [{ sku: 'SKU-P4', quantity: 20 }],
      });
      const second = await purchaseOrderDataManager.receive(order.id, {
        receiptNumber: 'RCV-IDEM-1',
        lines: [{ sku: 'SKU-P4', quantity: 20 }],
      });
      expect(first.applied).toBe(true);
      expect(second.applied).toBe(false);

      const balance = await inventoryDataManager.getBalance('SKU-P4', WH);
      expect(balance.onHand).toBe(20);
    });

    it('已确认采购单取消：冲回未到货的在途量', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-CANCEL',
        lines: [{ sku: 'SKU-P5', quantity: 50, unitPrice: 4 }],
      });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_approval' });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' });

      let balance = await inventoryDataManager.getBalance('SKU-P5', WH);
      expect(balance.inTransit).toBe(50);

      const cancelled = await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'cancelled' });
      expect(cancelled.inventoryEffects).toEqual(['purchase_cancel']);

      balance = await inventoryDataManager.getBalance('SKU-P5', WH);
      expect(balance.inTransit).toBe(0);
    });
  });

  // ------------------------------------------------------------
  // 履约发货
  // ------------------------------------------------------------

  describe('履约发货：出库与退回', () => {
    it('发货执行锁定出库并联动订单，退回执行退货入库', async () => {
      // 备货
      await inventoryDataManager.recordMovement({
        movementType: 'opening',
        sku: 'SKU-SHIP',
        warehouseId: WH,
        quantity: 50,
      });

      const { order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-SHIP',
        lines: [{ sku: 'SKU-SHIP', quantity: 20, unitPrice: 15 }],
      });
      await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_process' });
      await salesOrderDataManager.transitionOrder(order.id, { toStatus: 'picking' });

      const { shipment } = await shipmentDataManager.createShipment({ orderId: order.id });
      expect(shipment.status).toBe('pending');

      // 禁止跨状态直改：待拣货不能直接跳到已发货
      await expect(
        shipmentDataManager.transitionShipment(shipment.id, {
          toStatus: 'shipped',
          carrier: 'SF',
          trackingNo: 'SF123456',
        })
      ).rejects.toThrow();

      // 走合法链路：待拣货 → 拣货中 → 已打包
      await shipmentDataManager.transitionShipment(shipment.id, { toStatus: 'picking' });
      await shipmentDataManager.transitionShipment(shipment.id, { toStatus: 'packed' });

      // 缺少承运商/单号不允许发货
      await expect(
        shipmentDataManager.transitionShipment(shipment.id, { toStatus: 'shipped' })
      ).rejects.toThrow();

      const shipped = await shipmentDataManager.transitionShipment(shipment.id, {
        toStatus: 'shipped',
        carrier: 'SF',
        trackingNo: 'SF123456',
      });
      expect(shipped.inventoryEffects).toEqual(['ship_reserved']);
      expect(shipped.orderStatusSynced).toBe('shipped');

      let balance = await inventoryDataManager.getBalance('SKU-SHIP', WH);
      expect(balance).toMatchObject({ onHand: 30, reserved: 0, available: 30 });

      const orderAfter = await salesOrderDataManager.getOrder(order.id);
      expect(orderAfter!.status).toBe('shipped');

      // 退回
      await shipmentDataManager.transitionShipment(shipment.id, { toStatus: 'delivered' });
      const returned = await shipmentDataManager.transitionShipment(shipment.id, { toStatus: 'returned' });
      expect(returned.inventoryEffects).toEqual(['return_in']);

      balance = await inventoryDataManager.getBalance('SKU-SHIP', WH);
      expect(balance.onHand).toBe(50);
    });

    it('同一订单重复建发货单会复用未终结单据', async () => {
      const { order } = await salesOrderDataManager.createOrder({
        orderNumber: 'SO-IT-SHIP2',
        lines: [{ sku: 'SKU-SHIP2', quantity: 1, unitPrice: 1 }],
      });
      const first = await shipmentDataManager.createShipment({ orderId: order.id });
      const second = await shipmentDataManager.createShipment({ orderId: order.id });
      expect(first.created).toBe(true);
      expect(second.created).toBe(false);
      expect(second.shipment.id).toBe(first.shipment.id);
    });
  });

  // ------------------------------------------------------------
  // 财务域
  // ------------------------------------------------------------

  describe('财务：成本分摊', () => {
    it('分摊明细之和严格等于总额，重复提交为覆盖写', async () => {
      const out = await financeDataManager.saveCostAllocation({
        batchId: 'BATCH-IT-1',
        refType: 'purchase_order',
        refId: 'PO-IT-001',
        total: 100,
        basis: 'weight',
        lines: [
          { sku: 'A', weight: 1 },
          { sku: 'B', weight: 1 },
          { sku: 'C', weight: 1 },
        ],
      });
      expect(out.allocatedSum).toBe(100);

      const again = await financeDataManager.saveCostAllocation({
        batchId: 'BATCH-IT-1',
        refType: 'purchase_order',
        refId: 'PO-IT-001',
        total: 100,
        basis: 'weight',
        lines: [
          { sku: 'A', weight: 1 },
          { sku: 'B', weight: 1 },
          { sku: 'C', weight: 1 },
        ],
      });
      expect(again.items).toHaveLength(3);

      // 覆盖写：同批次只保留一套明细
      const count = await migrationPool.query(
        "SELECT COUNT(*)::int AS cnt FROM cost_allocations WHERE batch_id = 'BATCH-IT-1'",
      );
      expect(count.rows[0].cnt).toBe(3);
    });
  });

  describe('财务：结算核销', () => {
    it('核销落库并区分差异类型，重复核销为覆盖写', async () => {
      const settlement = await financeDataManager.createSettlement({
        settlementNumber: 'STL-IT-1',
        channel: 'shopify',
        totalAmount: 190,
      });

      const receivables = [
        { orderNumber: 'SO-1', amount: 100, occurredAt: '2026-09-01T00:00:00Z' },
        { orderNumber: 'SO-2', amount: 100, occurredAt: '2026-09-02T00:00:00Z' },
      ];
      const allocations = [
        { orderNumber: 'SO-1', amount: 100, settledAt: '2026-09-20T00:00:00Z' },
        { orderNumber: 'SO-2', amount: 90, settledAt: '2026-09-20T00:00:00Z' },
      ];

      const result = await financeDataManager.reconcileSettlement(settlement.id, allocations, receivables);
      expect(result.stats.total).toBe(2);
      expect(result.stats.diffCount).toBe(1);
      expect(result.settlement.status).toBe('reconciled_with_diff');

      const diff = result.allocations.find((a) => a.orderNumber === 'SO-2')!;
      expect(diff.diffType).toBe('amount_diff');
      expect(diff.diff).toBe(10);

      const again = await financeDataManager.reconcileSettlement(settlement.id, allocations, receivables);
      expect(again.allocations).toHaveLength(2);

      const count = await migrationPool.query(
        'SELECT COUNT(*)::int AS cnt FROM settlement_allocations WHERE settlement_id = $1',
        [settlement.id],
      );
      expect(count.rows[0].cnt).toBe(2);
    });
  });

  describe('财务：利润快照', () => {
    it('按周期物化，同 period+sku 覆盖写，汇总等于明细之和', async () => {
      const first = await financeDataManager.saveProfitSnapshots('2026-09', [
        { sku: 'A', revenue: 1000, productCost: 400, firstLegFreight: 100, platformFee: 80 },
        { sku: 'B', revenue: 500, productCost: 500, firstLegFreight: 0 },
      ]);
      expect(first).toHaveLength(2);

      // 覆盖写：同周期同 SKU 只保留一份
      const second = await financeDataManager.saveProfitSnapshots('2026-09', [
        { sku: 'A', revenue: 1200, productCost: 400, firstLegFreight: 100, platformFee: 80 },
        { sku: 'B', revenue: 500, productCost: 500, firstLegFreight: 0 },
      ]);
      expect(second).toHaveLength(2);

      const a = second.find((s) => s.sku === 'A')!;
      expect(a.revenue).toBe(1200);
      expect(a.grossProfit).toBe(700);
      expect(a.netProfit).toBe(620);

      const summary = await financeDataManager.summarizeProfit('2026-09');
      expect(summary.revenue).toBe(1700);
      expect(summary.netProfit).toBe(620);
    });
  });

  // ------------------------------------------------------------
  // 并发幂等
  // ------------------------------------------------------------

  describe('并发幂等（PostgreSQL）', () => {
    it('同一收货单号并发提交只入库一次', async () => {
      const { order } = await purchaseOrderDataManager.createOrder({
        orderNumber: 'PO-IT-CONC',
        lines: [{ sku: 'SKU-PC', quantity: 10, unitPrice: 2 }],
      });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'pending_approval' });
      await purchaseOrderDataManager.transitionOrder(order.id, { toStatus: 'confirmed' });

      const payload = {
        receiptNumber: 'RCV-CONC-1',
        lines: [{ sku: 'SKU-PC', quantity: 5 }],
      };
      const [a, b] = await Promise.all([
        purchaseOrderDataManager.receive(order.id, payload),
        purchaseOrderDataManager.receive(order.id, payload),
      ]);

      expect([a.applied, b.applied].filter(Boolean)).toHaveLength(1);
      const balance = await inventoryDataManager.getBalance('SKU-PC', WH);
      expect(balance).toMatchObject({ onHand: 5, inTransit: 5 });

      const receipts = await migrationPool.query(
        'SELECT COUNT(*)::int AS cnt FROM purchase_receipts WHERE receipt_number = $1',
        ['RCV-CONC-1'],
      );
      expect(receipts.rows[0].cnt).toBe(1);

      // transit_received 会同时写「在途 -」「在库 +」两条流水，但必须同属一个 group
      const ledger = await migrationPool.query(
        "SELECT COUNT(DISTINCT group_id)::int AS groups, COUNT(*)::int AS entries FROM inventory_ledger WHERE ref_type = 'purchase_receipt' AND ref_id = $1",
        ['RCV-CONC-1'],
      );
      expect(ledger.rows[0]).toEqual({ groups: 1, entries: 2 });
    });

    it('同平台订单并发归集只建一次且库存不重复锁定', async () => {
      await inventoryDataManager.recordMovement({
        movementType: 'opening',
        sku: 'SKU-CONC-ORDER',
        warehouseId: WH,
        quantity: 100,
      });
      const payload = {
        channel: 'shopify',
        shopId: 'shop-conc',
        channelOrderNo: 'PLAT-CONC-1',
        lines: [{ sku: 'SKU-CONC-ORDER', quantity: 10, unitPrice: 5 }],
      };

      const [first, second] = await Promise.all([
        salesOrderDataManager.createOrder(payload),
        salesOrderDataManager.createOrder(payload),
      ]);

      expect([first.created, second.created].filter(Boolean)).toHaveLength(1);
      const count = await migrationPool.query(
        "SELECT COUNT(*)::int AS cnt FROM sales_orders WHERE channel_order_no = 'PLAT-CONC-1'",
      );
      expect(count.rows[0].cnt).toBe(1);
    });
  });
});
