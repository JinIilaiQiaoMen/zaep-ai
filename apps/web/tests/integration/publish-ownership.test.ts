import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const baseAuth = (id: string, platform: string) => ({
  id,
  platform,
  platformName: '平台',
  accountName: id,
  accountId: id,
  authMethod: 'qrcode' as const,
  accessToken: 'token-' + id,
  status: 'active' as const,
  publishCount: 0,
  successCount: 0,
  failCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describePostgres('publish 多租户归属隔离', () => {
  let migrationPool: Pool;

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
  });

  afterEach(async () => {
    const client = await import('../../src/lib/db-client');
    await client.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  it('迁移为四张 publish 表补齐 owner_id 与 tenant_id', async () => {
    const rows = await migrationPool.query<{ table_name: string; column_name: string }>(`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (
          'publish_authorizations', 'publish_tasks',
          'publish_content_queue', 'publish_agent_config'
        )
        AND column_name IN ('owner_id', 'tenant_id')
    `);
    const found = new Set(rows.rows.map((row) => row.table_name + '.' + row.column_name));
    for (const table of [
      'publish_authorizations', 'publish_tasks', 'publish_content_queue', 'publish_agent_config',
    ]) {
      expect(found.has(table + '.owner_id')).toBe(true);
      expect(found.has(table + '.tenant_id')).toBe(true);
    }
  });

  it('保存授权只覆盖当前 owner，不删除其他用户数据', async () => {
    const { saveAuthorizations, getAuthorizations } = await import('../../src/lib/publish/store');

    await saveAuthorizations([baseAuth('auth-a1', 'xiaohongshu')], { ownerId: 'user-a' });
    await saveAuthorizations([baseAuth('auth-b1', 'douyin')], { ownerId: 'user-b' });

    await saveAuthorizations([baseAuth('auth-a2', 'weibo')], { ownerId: 'user-a' });

    const a = await getAuthorizations({ ownerId: 'user-a' });
    const b = await getAuthorizations({ ownerId: 'user-b' });
    expect(a.map((item) => item.id)).toEqual(['auth-a2']);
    expect(b.map((item) => item.id)).toEqual(['auth-b1']);

    const rows = await migrationPool.query<{ owner_id: string; id: string; access_token: string }>(
      'SELECT owner_id, id, access_token FROM publish_authorizations ORDER BY owner_id',
    );
    expect(rows.rows.map((row) => row.owner_id)).toEqual(['user-a', 'user-b']);
    // 凭证仍为密文
    expect(rows.rows[0].access_token).not.toContain('token-auth-a2');
  });

  it('发布任务与内容队列按 owner 隔离', async () => {
    const {
      savePublishTasks, getPublishTasks,
      saveContentQueue, getContentQueue,
    } = await import('../../src/lib/publish/store');

    await savePublishTasks([{
      id: 'task-a', contentId: 'c1', platform: 'xiaohongshu', status: 'pending',
      authorizationId: 'auth-a1', content: { title: 'A', text: 'a' },
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }], { ownerId: 'user-a' });
    await savePublishTasks([{
      id: 'task-b', contentId: 'c2', platform: 'douyin', status: 'pending',
      authorizationId: 'auth-b1', content: { title: 'B', text: 'b' },
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }], { ownerId: 'user-b' });

    expect((await getPublishTasks({ ownerId: 'user-a' })).map((t) => t.id)).toEqual(['task-a']);
    expect((await getPublishTasks({ ownerId: 'user-b' })).map((t) => t.id)).toEqual(['task-b']);

    const content = (id: string) => ({
      id, configId: 'cfg', title: id, content: id, tags: [], style: 'professional',
      length: 'medium', channels: [], status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await saveContentQueue([content('content-a')], { ownerId: 'user-a' });
    await saveContentQueue([content('content-b')], { ownerId: 'user-b' });

    expect((await getContentQueue({ ownerId: 'user-a' })).map((c) => c.id)).toEqual(['content-a']);
    expect((await getContentQueue({ ownerId: 'user-b' })).map((c) => c.id)).toEqual(['content-b']);
  });

  it('内容 Agent 配置按 owner 读写', async () => {
    const { saveConfig, getConfig } = await import('../../src/lib/publish/store');
    const config = {
      id: 'cfg-a', name: 'A 配置', dailyLimit: 3, contentStyle: 'professional',
      contentLength: 'medium', generalization: 'balanced', targetAudience: [],
      keywords: [], publishWindows: [], channels: [], reviewMode: 'hybrid',
      isActive: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    };

    await saveConfig(config, { ownerId: 'user-a' });
    await saveConfig({ ...config, id: 'cfg-b', name: 'B 配置' }, { ownerId: 'user-b' });

    await expect(getConfig({ ownerId: 'user-a' })).resolves.toMatchObject({ id: 'cfg-a', name: 'A 配置' });
    await expect(getConfig({ ownerId: 'user-b' })).resolves.toMatchObject({ id: 'cfg-b', name: 'B 配置' });
    await expect(getConfig({ ownerId: 'user-c' })).resolves.toBeNull();
  });
});
