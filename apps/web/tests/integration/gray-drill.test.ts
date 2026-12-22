// @vitest-environment node
/**
 * 灰度上线 —— 演练验证（真实 PostgreSQL + 真实路由 handler）
 *
 * 覆盖评审收尾项：
 *   5. 鉴权收敛：/api/gray/* 写操作无凭据 401、角色不足 403、运维/服务令牌放行。
 *   6. 演练验证：
 *      - S3→S2 回滚：把 updated_at 置为 4 天前 → 409；force=true 可越过。
 *      - 造 5 条死信 → PATCH 销账后 backfillDocuments 归零。
 *   3. 回滚安全：进入写阶段前必须有切线快照，否则推进被拦截。
 *
 * 注意：DATABASE_URL / GRAY_OPS_TOKEN 必须在导入相关模块前设置，故用动态 import。
 */

import { Pool } from 'pg';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';
import { createToken } from '@/lib/auth';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const OPS_TOKEN = 'drill-ops-token';
const OPS_HEADERS = { 'x-gray-ops-token': OPS_TOKEN };

describePostgres('灰度演练（PostgreSQL + 真实路由）', () => {
  let migrationPool: Pool;
  let grayReleaseDataManager: typeof import('@/storage/database/grayReleaseDataManager')['grayReleaseDataManager'];

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    process.env.GRAY_OPS_TOKEN = OPS_TOKEN;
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

  function jsonReq(
    method: string,
    url: string,
    body: unknown,
    headers: Record<string, string> = {},
  ): NextRequest {
    return new NextRequest(`http://localhost${url}`, {
      method,
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...headers },
    });
  }

  // ------------------------------------------------------------
  // 5. 鉴权收敛
  // ------------------------------------------------------------

  describe('鉴权收敛：/api/gray/* 写操作需运维凭据', () => {
    it('无凭据 → 401', async () => {
      const { POST } = await import('@/app/api/gray/rollback/route');
      const res = await POST(jsonReq('POST', '/api/gray/rollback', { tenantId: 't-auth', reason: 'x' }));
      expect(res.status).toBe(401);
    });

    it('普通角色 → 403', async () => {
      const viewerToken = await createToken({ id: 'u-viewer', email: 'v@x.com', role: 'viewer' });
      const { POST } = await import('@/app/api/gray/rollback/route');
      const res = await POST(
        jsonReq('POST', '/api/gray/rollback', { tenantId: 't-auth', reason: 'x' }, { authorization: `Bearer ${viewerToken}` }),
      );
      expect(res.status).toBe(403);
    });

    it('admin 角色 → 放行（不再是 401/403）', async () => {
      const adminToken = await createToken({ id: 'u-admin', email: 'a@x.com', role: 'admin' });
      const { POST } = await import('@/app/api/gray/rollback/route');
      const res = await POST(
        jsonReq('POST', '/api/gray/rollback', { tenantId: 't-auth', reason: '演练' }, { authorization: `Bearer ${adminToken}` }),
      );
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('服务令牌 → 放行（供定时调度机器调用）', async () => {
      const { POST } = await import('@/app/api/gray/rollback/route');
      const res = await POST(jsonReq('POST', '/api/gray/rollback', { tenantId: 't-auth', reason: '演练' }, OPS_HEADERS));
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  // ------------------------------------------------------------
  // 6a. S3→S2 回滚：超窗 409 / force 越过
  // ------------------------------------------------------------

  describe('演练：S3→S2 回滚窗口', () => {
    it('updated_at 置为 4 天前 → 无 force 返回 409；force=true 可越过', async () => {
      const { POST } = await import('@/app/api/gray/rollback/route');

      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-drill', stage: 'S3' });
      const stale = new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString();
      await migrationPool.query('UPDATE gray_tenant_stages SET updated_at = $1 WHERE tenant_id = $2', [
        stale,
        't-drill',
      ]);

      // 超窗 + 无 force → 409
      const blocked = await POST(
        jsonReq('POST', '/api/gray/rollback', { tenantId: 't-drill', reason: '演练：超窗回滚' }, OPS_HEADERS),
      );
      expect(blocked.status).toBe(409);
      const blockedBody = await blocked.json();
      expect(blockedBody.error.code).toBe('ROLLBACK_WINDOW_EXPIRED');

      // 超窗 + force=true → 越过，回退到 S2
      const forced = await POST(
        jsonReq('POST', '/api/gray/rollback', { tenantId: 't-drill', reason: '演练：强制回滚', force: true }, OPS_HEADERS),
      );
      expect(forced.status).toBe(200);
      const forcedBody = await forced.json();
      expect(forcedBody.data.stage.stage).toBe('S2');
      expect(forcedBody.data.withinWindow).toBe(false);

      const events = await grayReleaseDataManager.listRollbackEvents('t-drill');
      expect(events[0]).toMatchObject({ fromStage: 'S3', toStage: 'S2', action: 'rollback' });
    });
  });

  // ------------------------------------------------------------
  // 6b. 5 条死信 → PATCH 销账 → backfillDocuments 归零
  // ------------------------------------------------------------

  describe('演练：死信销账后补单数量归零', () => {
    it('造 5 条死信，PATCH 全部销账后 collectMetrics.backfillDocuments 为 0', async () => {
      const { PATCH } = await import('@/app/api/gray/rollback/route');

      const created: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const dl = await grayReleaseDataManager.enqueueDeadLetter({
          idempotencyKey: `drill:SO-${i}:create`,
          dimension: 'order',
          payload: { orderNumber: `SO-${i}` },
          error: { status: 503, message: '演练：系统性失败' },
        });
        expect(dl?.status).toBe('pending');
        created.push(dl!.id);
      }

      const before = await grayReleaseDataManager.collectMetrics();
      expect(before.backfillDocuments).toBe(5);

      for (const id of created) {
        const res = await PATCH(jsonReq('PATCH', '/api/gray/rollback', { deadLetterId: id, status: 'replayed' }, OPS_HEADERS));
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.data.deadLetter.status).toBe('replayed');
      }

      const after = await grayReleaseDataManager.collectMetrics();
      expect(after.backfillDocuments).toBe(0);
    });
  });

  // ------------------------------------------------------------
  // 3. 切线快照：跨入写阶段前必须先留基线
  // ------------------------------------------------------------

  describe('回滚安全：进入写阶段前必须有切线快照', () => {
    it('阶段接口 S1→S2 无快照 → 400；生成快照后放行', async () => {
      const { PUT } = await import('@/app/api/gray/stages/route');
      const { POST } = await import('@/app/api/gray/cutover/route');

      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-cut', stage: 'S1' });

      const blocked = await PUT(jsonReq('PUT', '/api/gray/stages', { tenantId: 't-cut', stage: 'S2', reason: '演练' }, OPS_HEADERS));
      expect(blocked.status).toBe(400);

      const cutover = await POST(
        jsonReq('POST', '/api/gray/cutover', { tenantId: 't-cut', stage: 'S2', note: '演练基线' }, OPS_HEADERS),
      );
      expect(cutover.status).toBe(201);

      const allowed = await PUT(jsonReq('PUT', '/api/gray/stages', { tenantId: 't-cut', stage: 'S2', reason: '演练' }, OPS_HEADERS));
      expect(allowed.status).toBe(200);
      const allowedBody = await allowed.json();
      expect(allowedBody.data.stage.stage).toBe('S2');
    });

    it('applyDecision 跨写边界推进时，无快照直接拒绝；留快照后落推进事件', async () => {
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-cut2', stage: 'S1' });

      await expect(
        grayReleaseDataManager.applyDecision({
          tenantId: 't-cut2',
          fromStage: 'S1',
          decision: { action: 'advance', target: 'S2', reason: '演练推进' },
        }),
      ).rejects.toThrow();

      await grayReleaseDataManager.recordCutover({ tenantId: 't-cut2', stage: 'S2', note: '演练基线' });

      const { event, stage } = await grayReleaseDataManager.applyDecision({
        tenantId: 't-cut2',
        fromStage: 'S1',
        decision: { action: 'advance', target: 'S2', reason: '演练推进' },
      });
      expect(event?.action).toBe('advance');
      expect(stage.stage).toBe('S2');
    });

    it('同写阶段内继续放量（S2→S3）不重复要求快照', async () => {
      await grayReleaseDataManager.upsertTenantStage({ tenantId: 't-cut3', stage: 'S2' });
      const { event, stage } = await grayReleaseDataManager.applyDecision({
        tenantId: 't-cut3',
        fromStage: 'S2',
        decision: { action: 'advance', target: 'S3', reason: '演练继续放量' },
      });
      expect(event?.action).toBe('advance');
      expect(stage.stage).toBe('S3');
    });
  });
});
