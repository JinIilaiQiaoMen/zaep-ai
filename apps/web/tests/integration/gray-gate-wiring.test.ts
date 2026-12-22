// @vitest-environment node
/**
 * 灰度门控接线 —— 负向集成测试（真实 PostgreSQL + 真实路由 handler）
 *
 * 目的：证明「开关未开放时写接口显式拒绝（403 FEATURE_DISABLED），而不是静默降级成
 * 写成功但没落库」。走真实路由 handler + 真实 PostgreSQL，覆盖订单 / 采购 / 发货 / 财务四域。
 *
 * 注意：DATABASE_URL 必须在导入 db-client 之前设置，故路由与数据服务均用动态 import。
 */

import { Pool } from 'pg';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const TENANT = 't-gate-off';

describePostgres('灰度门控接线（PostgreSQL）', () => {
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

  function post(url: string, body: unknown, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest(`http://localhost${url}`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-tenant-id': TENANT, ...headers },
    });
  }

  describe('灰度门控接线：开关关闭时写接口显式拒绝', () => {
    it('销售订单创建：交易闭环未开放 → 403 FEATURE_DISABLED', async () => {
      const { POST } = await import('@/app/api/trade/sales-orders/route');
      const res = await POST(post('/api/trade/sales-orders', { orderNumber: 'SO-GATE-1', lines: [] }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.code).toBe('FEATURE_DISABLED');
      expect(body.details?.flag).toBe('erp.trade.closure');
    });

    it('采购单创建：采购开关未开放 → 403 FEATURE_DISABLED', async () => {
      const { POST } = await import('@/app/api/trade/purchase-orders/route');
      const res = await POST(post('/api/trade/purchase-orders', { supplierId: 'sup-1', lines: [] }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.code).toBe('FEATURE_DISABLED');
      expect(body.details?.flag).toBe('erp.purchase.order');
    });

    it('发货单创建：履约开关未开放 → 403 FEATURE_DISABLED', async () => {
      const { POST } = await import('@/app/api/trade/shipments/route');
      const res = await POST(post('/api/trade/shipments', { orderNumber: 'SO-GATE-1', lines: [] }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.code).toBe('FEATURE_DISABLED');
      expect(body.details?.flag).toBe('erp.shipment');
    });

    it('结算单创建：财务开关未开放 → 403 FEATURE_DISABLED', async () => {
      const { POST } = await import('@/app/api/trade/finance/settlements/route');
      const res = await POST(post('/api/trade/finance/settlements', { settlementNumber: 'ST-GATE-1', lines: [] }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.code).toBe('FEATURE_DISABLED');
      expect(body.details?.flag).toBe('erp.finance.settlement');
    });

    it('库存流水写入：库存记账开关未开放 → 403 FEATURE_DISABLED', async () => {
      const { POST } = await import('@/app/api/inventory/movements/route');
      const res = await POST(post('/api/inventory/movements', { sku: 'SKU-GATE', warehouseId: 'wh_main', type: 'inbound', quantity: 1 }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.code).toBe('FEATURE_DISABLED');
      expect(body.details?.flag).toBe('erp.inventory.ledger');
    });
  });

  describe('灰度门控接线：放量后同一写接口不再被门控拦截', () => {
    it('开关 + 阶段就绪后，销售订单创建不再是 403（证明门控真的接了线）', async () => {
      await grayReleaseDataManager.upsertFlag({
        key: 'erp.trade.closure',
        enabled: true,
        percent: 100,
        tenantAllowlist: [TENANT],
      });
      await grayReleaseDataManager.upsertTenantStage({ tenantId: TENANT, stage: 'S2' });

      const resolved = await grayReleaseDataManager.isEnabled('erp.trade.closure', { tenantId: TENANT });
      expect(resolved.enabled).toBe(true);

      const { POST } = await import('@/app/api/trade/sales-orders/route');
      const res = await POST(
        post('/api/trade/sales-orders', {
          orderNumber: 'SO-GATE-OK',
          channel: 'manual',
          lines: [{ sku: 'SKU-GATE', quantity: 1, unitPrice: 10 }],
        }),
      );

      // 关键断言：门控已放行，不再返回 403；后续业务校验结果（400/201 等）不在本用例范围
      expect(res.status).not.toBe(403);
    });
  });
});
