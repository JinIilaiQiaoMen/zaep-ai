// @vitest-environment node
/**
 * p3 收尾：MCP 审批/幂等 PG 化、workflowManager 去 SQLite schema、
 * organizations/tenants/admin 路由去本地 JSON（RED → GREEN）。
 *
 * 验收重点：
 * 1. 0002 迁移建出 mcp_approvals / mcp_idempotency 专用表（timestamptz / jsonb / 唯一约束）；
 * 2. 幂等键并发只生效一次；成功后重放命中缓存；失败后允许重试；
 * 3. 审批状态机 pending→approved/rejected→executed/failed 全程落库，非法迁移被拒；
 * 4. 查询/写入失败必须抛错，不返回空集或假成功；
 * 5. workflowManager 不再 import 旧 SQLite schema，读写真实 PG 表；
 * 6. organizations/tenants/admin 路由以 PostgreSQL 为权威存储且不写 data/*.json。
 */
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import {
  POSTGRES_MIGRATIONS,
  runPostgresMigrations,
} from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;
const SOURCE_BASE = path.resolve(process.cwd(), 'src');
const DRIZZLE_DIR = path.resolve(process.cwd(), 'drizzle');

function codeOnly(src: string): string {
  return src
    .split('\n')
    .filter(
      (line) =>
        !line.trim().startsWith('*') &&
        !line.trim().startsWith('//') &&
        !line.trim().startsWith('/*'),
    )
    .join('\n');
}

function readSource(relativePath: string): string {
  return fs.readFileSync(path.resolve(SOURCE_BASE, relativePath), 'utf8');
}

function requestJson(
  url: string,
  body?: unknown,
  method: string = 'POST',
  extraHeaders: Record<string, string> = {},
): NextRequest {
  const init: ConstructorParameters<typeof NextRequest>[1] = {
    method,
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '10.20.0.' + Math.floor(Math.random() * 250 + 1),
      ...extraHeaders,
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  return new NextRequest(url, init);
}

async function readJson(response: Response): Promise<any> {
  return await response.json();
}

function iso(value: unknown): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

describe('p3 收尾源码断言：本地 JSON/SQLite 权威写已移除', () => {
  it('MCP 审批/幂等 store 不再读写 data/*.json', () => {
    for (const file of ['lib/mcp/approval-store.ts', 'lib/mcp/idempotency.ts']) {
      const code = codeOnly(readSource(file));
      expect(code, file).not.toContain('mcp-approvals.json');
      expect(code, file).not.toContain('mcp-idempotency.json');
      expect(code, file).not.toContain('readJsonArray');
      expect(code, file).not.toContain('writeJsonArray');
      expect(code, file).not.toContain('from "fs"');
      expect(code, file).not.toContain('resolveDataFile');
      expect(code, file).toMatch(/getMcpPool|@\/lib\/db/);
    }
  });

  it('workflowManager 不再 import 旧 SQLite schema，也不再用同步 SQLite API', () => {
    const code = codeOnly(readSource('storage/database/workflowManager.ts'));
    expect(code).not.toContain('@/storage/database/schema');
    expect(code).not.toContain('workflowDbInit');
    expect(code).not.toContain('initWorkflowTables');
    expect(code).not.toContain('better-sqlite3');
    expect(code).not.toMatch(/\.run\(\)/);
    expect(code).not.toMatch(/\.all\(\)/);
    expect(code).not.toMatch(/\.get\(\)/);
    expect(code).toContain('@/storage/database/shared/schema');
    expect(code).toContain('@/lib/db');
  });

  it('organizations/tenants/admin 路由不再用 fs 读写本地 JSON', () => {
    for (const file of [
      'app/api/organizations/route.ts',
      'app/api/tenants/route.ts',
      'app/api/admin/route.ts',
    ]) {
      const code = codeOnly(readSource(file));
      expect(code, file).not.toContain('from "fs"');
      expect(code, file).not.toContain('readFileSync');
      expect(code, file).not.toContain('writeFileSync');
      expect(code, file).not.toContain('organizations.json');
      expect(code, file).not.toContain('users.json');
      expect(code, file).not.toContain('tenants.json');
      expect(code, file).toMatch(/@\/lib\/db/);
    }
    // admin 的用户/审计写必须走 users / audit_logs 表
    const adminCode = codeOnly(readSource('app/api/admin/route.ts'));
    expect(adminCode).toContain('users');
    expect(adminCode).toMatch(/auditLogs|audit_logs/);
  });

  it('0002 MCP 迁移文件存在并已注册到 POSTGRES_MIGRATIONS', () => {
    const fileName = '0002_mcp_persistence.sql';
    const filePath = path.join(DRIZZLE_DIR, fileName);
    expect(fs.existsSync(filePath), `缺少迁移文件 ${fileName}`).toBe(true);
    const sql = fs.readFileSync(filePath, 'utf8');
    expect(sql).toContain('CREATE TABLE "mcp_approvals"');
    expect(sql).toContain('CREATE TABLE "mcp_idempotency"');
    expect(sql).toContain('jsonb');
    expect(sql).toContain('timestamp with time zone');

    const entry = POSTGRES_MIGRATIONS.find((migration) => migration.id.includes('mcp'));
    expect(entry, '迁移清单缺少 MCP 专用表迁移').toBeTruthy();
    expect(entry!.sql).toBe(sql);
  });
});

describePostgres('p3 收尾 PostgreSQL 行为', () => {
  let migrationPool: Pool;
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    vi.resetModules();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaep-mcp-persist-'));
    originalCwd = fs.realpathSync(process.cwd());

    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    process.env.ZAEP_MCP_WRITE_ENABLED = 'true';
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '300';

    migrationPool = new Pool({ connectionString, max: 4 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
    // 迁移文件从 process.cwd() 读取，迁移完成后切换 cwd，用于捕获旧实现的本地 JSON 写
    process.chdir(tmpDir);
  });

  afterEach(async () => {
    try {
      const client = await import('../../src/lib/db-client');
      await client.closeDb();
    } catch {
      // 忽略：部分 RED 用例尚未触发数据库连接
    }
    await migrationPool.end();
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    delete process.env.ZAEP_MCP_WRITE_ENABLED;
    vi.resetModules();
  });

  it('迁移后 mcp_approvals / mcp_idempotency 专用表存在且约束生效', async () => {
    const tables = await migrationPool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('mcp_approvals', 'mcp_idempotency') ORDER BY table_name",
    );
    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'mcp_approvals',
      'mcp_idempotency',
    ]);

    const columns = await migrationPool.query(
      "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('mcp_approvals', 'mcp_idempotency')",
    );
    const byColumn = new Map(columns.rows.map((row) => [row.table_name + '.' + row.column_name, row.data_type]));
    expect(byColumn.get('mcp_approvals.args')).toBe('jsonb');
    expect(byColumn.get('mcp_approvals.policy')).toBe('jsonb');
    expect(byColumn.get('mcp_approvals.requested_at')).toBe('timestamp with time zone');
    expect(byColumn.get('mcp_idempotency.result')).toBe('jsonb');
    expect(byColumn.get('mcp_idempotency.created_at')).toBe('timestamp with time zone');

    // 幂等键唯一约束：同 key 重复插入必须失败
    await migrationPool.query(
      "INSERT INTO mcp_idempotency (id, key, server, tool, status) VALUES ('idem-1', 'dup-key', 'erp', 'create', 'pending')",
    );
    await expect(
      migrationPool.query(
        "INSERT INTO mcp_idempotency (id, key, server, tool, status) VALUES ('idem-2', 'dup-key', 'erp', 'create', 'pending')",
      ),
    ).rejects.toThrow();

    // 审批状态只能取状态机内枚举值
    await expect(
      migrationPool.query(
        "INSERT INTO mcp_approvals (id, server, tool, namespaced_tool, policy, status) VALUES ('appr-bad', 'erp', 'create', 'mcp_erp_create', '{}'::jsonb, 'unknown')",
      ),
    ).rejects.toThrow();
  });

  it('幂等键并发占用只生效一次，数据库仅一条记录', async () => {
    const store = await import('../../src/lib/mcp/idempotency');
    const key = store.buildIdempotencyKey('erp', 'inventory_adjust', { sku: 'SKU-1' });

    const results = await Promise.all(
      Array.from({ length: 8 }, () => store.reserveIdempotencyKey(key, { server: 'erp', tool: 'inventory_adjust' })),
    );

    expect(results.filter((result) => result.reserved)).toHaveLength(1);
    expect(results.filter((result) => !result.reserved)).toHaveLength(7);

    const rows = await migrationPool.query('SELECT key, status FROM mcp_idempotency WHERE key = $1', [key]);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].status).toBe('pending');
  });

  it('幂等成功缓存结果，重复占用命中缓存且不再执行', async () => {
    const store = await import('../../src/lib/mcp/idempotency');
    const key = store.buildIdempotencyKey('erp', 'purchase_create', { orderNo: 'PO-1' });

    expect((await store.reserveIdempotencyKey(key, { server: 'erp', tool: 'purchase_create' })).reserved).toBe(true);
    await store.completeIdempotencyKey(key, { success: true, content: 'created' });

    const replay = await store.reserveIdempotencyKey(key, { server: 'erp', tool: 'purchase_create' });
    expect(replay.reserved).toBe(false);
    expect(replay.existing?.status).toBe('succeeded');
    expect(replay.existing?.result).toEqual({ success: true, content: 'created' });

    const record = await store.findIdempotencyRecord(key);
    expect(record?.status).toBe('succeeded');

    const rows = await migrationPool.query(
      "SELECT status, result FROM mcp_idempotency WHERE key = $1",
      [key],
    );
    expect(rows.rows[0].status).toBe('succeeded');
    expect(rows.rows[0].result).toEqual({ success: true, content: 'created' });
  });

  it('幂等失败后释放占用并允许重试', async () => {
    const store = await import('../../src/lib/mcp/idempotency');
    const key = store.buildIdempotencyKey('erp', 'shipment_confirm', { shipmentId: 'S-1' });

    expect((await store.reserveIdempotencyKey(key, { server: 'erp', tool: 'shipment_confirm' })).reserved).toBe(true);
    await store.failIdempotencyKey(key, '网络错误');

    const failed = await store.findIdempotencyRecord(key);
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('网络错误');

    const retry = await store.reserveIdempotencyKey(key, { server: 'erp', tool: 'shipment_confirm' });
    expect(retry.reserved).toBe(true);

    const rows = await migrationPool.query('SELECT count(*)::int AS cnt FROM mcp_idempotency WHERE key = $1', [key]);
    expect(rows.rows[0].cnt).toBe(1);
  });

  it('审批状态机 pending→approved→executed 全程落库', async () => {
    const store = await import('../../src/lib/mcp/approval-store');

    const created = await store.createApproval({
      server: 'erp',
      tool: 'inventory_adjust',
      namespacedTool: 'mcp_erp_inventory_adjust',
      args: { sku: 'SKU-9', quantity: 5 },
      idempotencyKey: 'idem-approved',
      policy: { access: 'write', risk: 'high', reason: 'destructive' },
      requestedBy: 'user-1',
      organizationId: 'org-1',
    });
    expect(created.status).toBe('pending');
    expect(created.requestedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const pendingRow = await migrationPool.query(
      'SELECT status, args, policy, organization_id FROM mcp_approvals WHERE id = $1',
      [created.id],
    );
    expect(pendingRow.rows).toHaveLength(1);
    expect(pendingRow.rows[0].status).toBe('pending');
    expect(pendingRow.rows[0].args).toEqual({ sku: 'SKU-9', quantity: 5 });
    expect(pendingRow.rows[0].organization_id).toBe('org-1');

    const approved = await store.approveApproval(created.id, 'admin-1', '同意执行');
    expect(approved?.status).toBe('approved');
    expect(approved?.decidedBy).toBe('admin-1');
    expect(approved?.decisionNote).toBe('同意执行');

    const executed = await store.markApprovalExecuted(created.id, { success: true, content: 'adjusted' });
    expect(executed?.status).toBe('executed');
    expect(executed?.result).toEqual({ success: true, content: 'adjusted' });

    const finalRow = await migrationPool.query(
      'SELECT status, decided_by, decision_note, result, executed_at FROM mcp_approvals WHERE id = $1',
      [created.id],
    );
    expect(finalRow.rows[0].status).toBe('executed');
    expect(finalRow.rows[0].decided_by).toBe('admin-1');
    expect(finalRow.rows[0].result).toEqual({ success: true, content: 'adjusted' });
    expect(finalRow.rows[0].executed_at).toBeTruthy();

    // 状态单向流转：已执行的单据不能再批准/执行
    expect(await store.approveApproval(created.id, 'admin-2')).toBeUndefined();
    expect(await store.markApprovalExecuted(created.id, {})).toBeUndefined();
    const again = await store.getApproval(created.id);
    expect(again?.status).toBe('executed');
  });

  it('审批驳回与执行失败状态流转，且非法迁移被拒绝', async () => {
    const store = await import('../../src/lib/mcp/approval-store');

    const rejectedSource = await store.createApproval({
      server: 'erp',
      tool: 'order_tag',
      namespacedTool: 'mcp_erp_order_tag',
      args: {},
      idempotencyKey: 'idem-rejected',
      policy: { access: 'write', risk: 'medium', reason: 'write' },
    });
    const rejected = await store.rejectApproval(rejectedSource.id, 'admin-1', '理由不足');
    expect(rejected?.status).toBe('rejected');
    expect(await store.markApprovalExecuted(rejectedSource.id, {})).toBeUndefined();

    const failedSource = await store.createApproval({
      server: 'erp',
      tool: 'order_tag',
      namespacedTool: 'mcp_erp_order_tag',
      args: { orderId: 'O-1' },
      idempotencyKey: 'idem-failed',
      policy: { access: 'write', risk: 'medium', reason: 'write' },
    });
    await store.approveApproval(failedSource.id, 'admin-1');
    const failed = await store.markApprovalFailed(failedSource.id, 'ERP 超时');
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('ERP 超时');

    const rows = await migrationPool.query(
      'SELECT id, status, error FROM mcp_approvals WHERE id = ANY($1::text[]) ORDER BY id',
      [[rejectedSource.id, failedSource.id]],
    );
    const byId = new Map(rows.rows.map((row) => [row.id, row]));
    expect(byId.get(rejectedSource.id)?.status).toBe('rejected');
    expect(byId.get(failedSource.id)?.status).toBe('failed');
    expect(byId.get(failedSource.id)?.error).toBe('ERP 超时');
  });

  it('审批列表按请求时间倒序并支持状态/服务/组织过滤', async () => {
    const store = await import('../../src/lib/mcp/approval-store');

    async function create(server: string, tool: string, organizationId: string): Promise<string> {
      const record = await store.createApproval({
        server,
        tool,
        namespacedTool: `mcp_${server}_${tool}`,
        args: {},
        idempotencyKey: `idem-${server}-${tool}-${Math.random()}`,
        policy: { access: 'write', risk: 'low', reason: 'write' },
        organizationId,
      });
      return record.id;
    }

    const oldest = await create('erp-a', 'tool_a', 'org-1');
    const middle = await create('erp-b', 'tool_b', 'org-2');
    const newest = await create('erp-a', 'tool_c', 'org-1');

    await migrationPool.query("UPDATE mcp_approvals SET requested_at = '2026-01-01T00:00:00Z' WHERE id = $1", [oldest]);
    await migrationPool.query("UPDATE mcp_approvals SET requested_at = '2026-02-01T00:00:00Z' WHERE id = $1", [middle]);
    await migrationPool.query("UPDATE mcp_approvals SET requested_at = '2026-03-01T00:00:00Z' WHERE id = $1", [newest]);

    const all = await store.listApprovals();
    expect(all.map((row) => row.id)).toEqual([newest, middle, oldest]);

    await store.approveApproval(middle, 'admin-1');
    const pending = await store.listApprovals({ status: 'pending' });
    expect(pending.map((row) => row.id).sort()).toEqual([newest, oldest].sort());

    const byServer = await store.listApprovals({ server: 'erp-a' });
    expect(byServer.map((row) => row.id).sort()).toEqual([newest, oldest].sort());

    const byOrg = await store.listApprovals({ organizationId: 'org-2', limit: 1 });
    expect(byOrg).toHaveLength(1);
    expect(byOrg[0].id).toBe(middle);
  });

  it('数据库不可用时审批/幂等查询与写入必须抛错，不得返回空集或假成功', async () => {
    vi.resetModules();
    process.env.DATABASE_URL = 'postgresql://zaep_bad:zaep_bad@127.0.0.1:1/zaep_missing';
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '300';

    const approvals = await import('../../src/lib/mcp/approval-store');
    const idempotency = await import('../../src/lib/mcp/idempotency');

    await expect(approvals.listApprovals()).rejects.toThrow();
    await expect(approvals.getApproval('missing')).rejects.toThrow();
    await expect(
      approvals.createApproval({
        server: 'erp',
        tool: 'create',
        namespacedTool: 'mcp_erp_create',
        args: {},
        idempotencyKey: 'idem-down',
        policy: { access: 'write', risk: 'high', reason: 'write' },
      }),
    ).rejects.toThrow();
    await expect(
      idempotency.reserveIdempotencyKey('idem-down', { server: 'erp', tool: 'create' }),
    ).rejects.toThrow();
    await expect(idempotency.findIdempotencyRecord('idem-down')).rejects.toThrow();

    // 恢复 cwd/env，避免 afterEach 在临时 cwd 下加载迁移清单
    process.chdir(originalCwd);
    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
  });

  it('organizations 路由以 PG 为权威存储且不写 data/organizations.json', async () => {
    const route = await import('../../src/app/api/organizations/route');

    const created = await route.POST(requestJson('http://localhost/api/organizations', {
      name: '测试组织 A',
      plan: 'pro',
    }));
    const createdBody = await readJson(created);
    expect(created.status).toBe(201);
    expect(createdBody.success).toBe(true);
    expect(createdBody.message).toBe('创建组织成功');
    expect(createdBody.data).toMatchObject({
      name: '测试组织 A',
      slug: '测试组织-a'.replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 128),
      plan: 'pro',
      maxUsers: 50,
      maxAgents: 20,
      isActive: true,
    });
    expect(typeof createdBody.data.id).toBe('string');
    expect(typeof createdBody.data.createdAt).toBe('string');

    const rows = await migrationPool.query(
      'SELECT id, name, slug, plan, max_users, max_agents, is_active FROM organizations WHERE id = $1',
      [createdBody.data.id],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ name: '测试组织 A', plan: 'pro', max_users: 50, is_active: true });

    const duplicated = await route.POST(requestJson('http://localhost/api/organizations', {
      name: '测试组织 A',
    }));
    expect(duplicated.status).toBe(409);

    const missingName = await route.POST(requestJson('http://localhost/api/organizations', {}));
    expect(missingName.status).toBe(400);

    const list = await route.GET();
    const listBody = await readJson(list);
    expect(listBody.success).toBe(true);
    expect(listBody.data.organizations.some((org: any) => org.id === createdBody.data.id)).toBe(true);

    // 旧实现会写 data/organizations.json；新实现不得创建任何本地 JSON
    expect(fs.existsSync(path.join(tmpDir, 'data'))).toBe(false);
  });

  it('tenants 路由读写 organizations/users PG 并写 audit_logs', async () => {
    const route = await import('../../src/app/api/tenants/route');

    const orgId = 'org-tenant-1';
    await migrationPool.query(
      "INSERT INTO organizations (id, name, slug, plan, max_users, max_agents, features, is_active) VALUES ($1, '租户一', 'tenant-one', 'free', 10, 5, '[\"knowledge\"]'::jsonb, true)",
      [orgId],
    );
    await migrationPool.query(
      "INSERT INTO users (id, email, name, role, organization_id, is_active) VALUES ('user-t1', 't1@example.com', '租户用户', 'user', $1, true)",
      [orgId],
    );

    const list = await route.GET(requestJson('http://localhost/api/tenants', undefined, 'GET'));
    const listBody = await readJson(list);
    expect(listBody.success).toBe(true);
    const listed = listBody.data.organizations.find((org: any) => org.id === orgId);
    expect(listed).toMatchObject({ name: '租户一', userCount: 1 });

    const detail = await route.GET(requestJson('http://localhost/api/tenants?id=' + orgId, undefined, 'GET'));
    const detailBody = await readJson(detail);
    expect(detailBody.success).toBe(true);
    expect(detailBody.data.organization).toMatchObject({ id: orgId, name: '租户一', plan: 'free' });
    expect(detailBody.data.stats).toMatchObject({ userCount: 1, agentCount: 0 });
    expect(detailBody.data.stats.quota).toEqual({ allowed: true });
    expect(detailBody.data.stats.features).toEqual({
      knowledge: true,
      marketing: false,
      enterprise: false,
    });
    expect(detailBody.data.users).toHaveLength(1);
    expect(detailBody.data.users[0]).toMatchObject({ id: 'user-t1', email: 't1@example.com', role: 'user' });

    const missingDetail = await route.GET(requestJson('http://localhost/api/tenants?id=not-exists', undefined, 'GET'));
    expect(missingDetail.status).toBe(404);

    const patched = await route.PATCH(requestJson('http://localhost/api/tenants', {
      id: orgId,
      name: '租户一（改名）',
      plan: 'pro',
      maxUsers: 50,
      features: ['knowledge', 'marketing'],
    }, 'PATCH', { 'x-user-id': 'admin-tenant' }));
    const patchedBody = await readJson(patched);
    expect(patched.status).toBe(200);
    expect(patchedBody.data).toMatchObject({ name: '租户一（改名）', plan: 'pro', maxUsers: 50 });

    const orgRow = await migrationPool.query(
      'SELECT name, plan, max_users, features, is_active, updated_at FROM organizations WHERE id = $1',
      [orgId],
    );
    expect(orgRow.rows[0]).toMatchObject({ name: '租户一（改名）', plan: 'pro', max_users: 50 });
    expect(orgRow.rows[0].features).toEqual(['knowledge', 'marketing']);
    expect(orgRow.rows[0].updated_at).toBeTruthy();

    const deleted = await route.DELETE(requestJson('http://localhost/api/tenants?id=' + orgId, undefined, 'DELETE', { 'x-user-id': 'admin-tenant' }));
    expect(deleted.status).toBe(200);
    const deactivated = await migrationPool.query('SELECT is_active FROM organizations WHERE id = $1', [orgId]);
    expect(deactivated.rows[0].is_active).toBe(false);

    const auditRows = await migrationPool.query(
      "SELECT action, resource, resource_id FROM audit_logs WHERE resource = 'organizations' AND resource_id = $1 ORDER BY action",
      [orgId],
    );
    expect(auditRows.rows.map((row) => row.action).sort()).toEqual(['deactivate_tenant', 'update_tenant']);

    expect(fs.existsSync(path.join(tmpDir, 'data'))).toBe(false);
  });

  it('admin 路由用户列表/统计/增删改以 PG 为权威存储并写 audit_logs', async () => {
    const route = await import('../../src/app/api/admin/route');

    await migrationPool.query(
      "INSERT INTO organizations (id, name, slug) VALUES ('org-admin-1', '管理组织', 'admin-org')",
    );
    await migrationPool.query(
      "INSERT INTO users (id, email, name, role, organization_id, is_active, last_login_at) VALUES " +
        "('user-a', 'alice@example.com', '爱丽丝', 'admin', 'org-admin-1', true, now()), " +
        "('user-b', 'bob@example.com', '鲍勃', 'user', 'org-admin-1', false, NULL), " +
        "('user-c', 'carol@example.com', '卡罗尔', 'user', NULL, true, NULL)",
    );

    const list = await route.GET(requestJson('http://localhost/api/admin?action=users&page=1&limit=2', undefined, 'GET'));
    const listBody = await readJson(list);
    expect(listBody.success).toBe(true);
    expect(listBody.data.total).toBe(3);
    expect(listBody.data.page).toBe(1);
    expect(listBody.data.limit).toBe(2);
    expect(listBody.data.users).toHaveLength(2);
    const firstUser = listBody.data.users[0];
    expect(firstUser).toHaveProperty('status');
    expect(firstUser.password).toBeUndefined();
    expect(typeof firstUser.createdAt).toBe('string');

    const search = await route.GET(requestJson('http://localhost/api/admin?action=users&search=alice', undefined, 'GET'));
    const searchBody = await readJson(search);
    expect(searchBody.data.users.map((user: any) => user.id)).toEqual(['user-a']);

    const roleFilter = await route.GET(requestJson('http://localhost/api/admin?action=users&role=user', undefined, 'GET'));
    const roleBody = await readJson(roleFilter);
    expect(roleBody.data.users.map((user: any) => user.id).sort()).toEqual(['user-b', 'user-c']);

    const statusFilter = await route.GET(requestJson('http://localhost/api/admin?action=users&status=disabled', undefined, 'GET'));
    const statusBody = await readJson(statusFilter);
    expect(statusBody.data.users.map((user: any) => user.id)).toEqual(['user-b']);
    expect(statusBody.data.users[0].status).toBe('disabled');

    const stats = await route.GET(requestJson('http://localhost/api/admin?action=stats', undefined, 'GET'));
    const statsBody = await readJson(stats);
    expect(statsBody.success).toBe(true);
    expect(statsBody.data).toMatchObject({
      totalUsers: 3,
      activeUsers: 2,
      disabledUsers: 1,
      totalOrganizations: 1,
    });
    expect(statsBody.data.usersByRole).toEqual({ admin: 1, user: 2 });
    expect(Array.isArray(statsBody.data.recentRegistrations)).toBe(true);

    const organizations = await route.GET(requestJson('http://localhost/api/admin?action=organizations', undefined, 'GET'));
    const organizationsBody = await readJson(organizations);
    expect(organizationsBody.data.organizations.map((org: any) => org.id)).toContain('org-admin-1');

    const updated = await route.POST(requestJson('http://localhost/api/admin', {
      action: 'update-user',
      userId: 'user-c',
      updates: { role: 'manager', name: '卡罗尔（新）', status: 'disabled' },
    }));
    const updatedBody = await readJson(updated);
    expect(updated.status).toBe(200);
    expect(updatedBody.data).toMatchObject({ id: 'user-c', role: 'manager', name: '卡罗尔（新）', status: 'disabled' });
    const updatedRow = await migrationPool.query('SELECT role, name, is_active FROM users WHERE id = $1', ['user-c']);
    expect(updatedRow.rows[0]).toMatchObject({ role: 'manager', name: '卡罗尔（新）', is_active: false });

    const missingUser = await route.POST(requestJson('http://localhost/api/admin', {
      action: 'update-user',
      userId: 'user-missing',
      updates: { role: 'user' },
    }));
    expect(missingUser.status).toBe(404);

    const disabled = await route.POST(requestJson('http://localhost/api/admin', {
      action: 'disable-user',
      userId: 'user-a',
    }));
    expect(disabled.status).toBe(200);
    const enabled = await route.POST(requestJson('http://localhost/api/admin', {
      action: 'enable-user',
      userId: 'user-b',
    }));
    expect(enabled.status).toBe(200);
    const toggled = await migrationPool.query('SELECT id, is_active FROM users WHERE id IN ($1, $2) ORDER BY id', ['user-a', 'user-b']);
    expect(toggled.rows).toEqual([
      { id: 'user-a', is_active: false },
      { id: 'user-b', is_active: true },
    ]);

    const removed = await route.POST(requestJson('http://localhost/api/admin', {
      action: 'delete-user',
      userId: 'user-c',
    }));
    expect(removed.status).toBe(200);
    const remaining = await migrationPool.query('SELECT count(*)::int AS cnt FROM users WHERE id = $1', ['user-c']);
    expect(remaining.rows[0].cnt).toBe(0);

    const auditRows = await migrationPool.query(
      "SELECT action FROM audit_logs WHERE resource = 'users' ORDER BY action",
    );
    const actions = auditRows.rows.map((row) => row.action);
    expect(actions).toContain('update_user');
    expect(actions).toContain('disable_user');
    expect(actions).toContain('enable_user');
    expect(actions).toContain('delete_user');

    const unknown = await route.GET(requestJson('http://localhost/api/admin?action=unknown', undefined, 'GET'));
    expect(unknown.status).toBe(400);

    expect(fs.existsSync(path.join(tmpDir, 'data'))).toBe(false);
  });

  it('workflowManager 读写 workflows/workflow_executions 真实 PG 表', async () => {
    const manager = await import('../../src/storage/database/workflowManager');

    const created = await manager.createWorkflow({
      name: '集成测试工作流',
      description: 'PG 化验证',
      type: 'manual',
      status: 'active',
      isTemplate: false,
      createdBy: 'tester',
      metadata: { nodes: [{ id: 'n1', type: 'start', name: '开始' }], edges: [] },
    });
    expect(created.id).toBeTruthy();

    const workflowRow = await migrationPool.query(
      'SELECT id, name, type, status, created_by, metadata FROM workflows WHERE id = $1',
      [created.id],
    );
    expect(workflowRow.rows).toHaveLength(1);
    expect(workflowRow.rows[0]).toMatchObject({ name: '集成测试工作流', type: 'manual', status: 'active', created_by: 'tester' });
    expect(workflowRow.rows[0].metadata.nodes).toHaveLength(1);

    const fetched = await manager.getWorkflowById(created.id);
    expect(fetched).toMatchObject({ id: created.id, name: '集成测试工作流' });
    expect(fetched.nodes).toHaveLength(1);

    const listed = await manager.getWorkflows({ status: 'active' });
    expect(listed.map((row: any) => row.id)).toContain(created.id);

    const updated = await manager.updateWorkflow(created.id, { name: '集成测试工作流（改）', status: 'paused' });
    expect(updated?.name).toBe('集成测试工作流（改）');
    expect(updated?.status).toBe('paused');
    expect(await manager.updateWorkflow('wf-missing', { name: 'x' })).toBeNull();

    const stats = await manager.getWorkflowStats();
    expect(stats.total).toBe(1);

    const execution = await manager.createWorkflowExecution({
      id: 'wfe_test_1',
      workflowId: created.id,
      status: 'running',
      triggerType: 'manual',
      triggerBy: 'tester',
      input: { hello: 'world' },
    });
    expect(execution.id).toBe('wfe_test_1');
    const executionRow = await migrationPool.query(
      'SELECT workflow_id, status, trigger_type, input FROM workflow_executions WHERE id = $1',
      ['wfe_test_1'],
    );
    expect(executionRow.rows[0]).toMatchObject({ workflow_id: created.id, status: 'running', trigger_type: 'manual' });
    expect(executionRow.rows[0].input).toEqual({ hello: 'world' });

    const running = await manager.getRunningExecutions(created.id);
    expect(running.map((row: any) => row.id)).toEqual(['wfe_test_1']);

    await manager.updateWorkflowExecution('wfe_test_1', { status: 'completed', output: { ok: true } });
    const completedRow = await migrationPool.query(
      'SELECT status, output FROM workflow_executions WHERE id = $1',
      ['wfe_test_1'],
    );
    expect(completedRow.rows[0].status).toBe('completed');
    expect(completedRow.rows[0].output).toEqual({ ok: true });

    const step = await manager.createWorkflowStepExecution({
      id: 'wfse_test_1',
      executionId: 'wfe_test_1',
      workflowId: created.id,
      nodeId: 'n1',
      nodeName: '开始',
      nodeType: 'start',
      status: 'completed',
    });
    expect(step.id).toBe('wfse_test_1');
    const steps = await manager.getWorkflowStepExecutions('wfe_test_1');
    expect(steps.map((row: any) => row.id)).toEqual(['wfse_test_1']);

    const deleted = await manager.deleteWorkflow(created.id);
    expect(deleted).toBe(true);
    expect(await manager.getWorkflowById(created.id)).toBeNull();

    expect(fs.existsSync(path.join(tmpDir, 'data'))).toBe(false);
  });
});