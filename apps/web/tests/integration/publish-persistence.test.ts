// @vitest-environment node
/**
 * publish 凭证/任务/内容/配置 从弱 base64 本地 JSON 迁移到 PostgreSQL（AES 加密）。
 *
 * 验收重点：
 * 1. 0003 迁移建出 publish_authorizations / publish_tasks / publish_content_queue / publish_agent_config
 *    （timestamptz / jsonb）；
 * 2. authorizations POST 落库且 access_token 非明文（非原值、非 base64），AES 解密一致性；
 * 3. authorizations GET 读回解密后凭证与写入一致；
 * 4. login callback 的 cookies 以 AES 加密入库；
 * 5. tasks / content / config 通过仓库落库并可读回；
 * 6. 查询/写入失败必须抛错（写失败 503），不得假成功；
 * 7. 7 个 publish 路由源码不再含 fs 写入与弱 base64。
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
import { decryptIfNeeded, encryptIfNeeded } from '../../src/lib/crypto';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;
const SOURCE_BASE = path.resolve(process.cwd(), 'src');
const DRIZZLE_DIR = path.resolve(process.cwd(), 'drizzle');

const PUBLISH_ROUTES = [
  'app/api/publish/authorizations/route.ts',
  'app/api/publish/rpa/publish/route.ts',
  'app/api/publish/rpa/publish/callback/route.ts',
  'app/api/publish/rpa/login/callback/route.ts',
  'app/api/publish/content/route.ts',
  'app/api/publish/config/route.ts',
  'app/api/publish/generate/route.ts',
];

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

describe('publish 迁移源码断言：本地 JSON / 弱 base64 已移除', () => {
  it('0003 publish 迁移文件存在并已注册到 POSTGRES_MIGRATIONS', () => {
    const fileName = '0003_publish_persistence.sql';
    const filePath = path.join(DRIZZLE_DIR, fileName);
    expect(fs.existsSync(filePath), `缺少迁移文件 ${fileName}`).toBe(true);
    const sql = fs.readFileSync(filePath, 'utf8');
    for (const table of [
      'publish_authorizations',
      'publish_tasks',
      'publish_content_queue',
      'publish_agent_config',
    ]) {
      expect(sql, `迁移缺少表 ${table}`).toContain(`CREATE TABLE "${table}"`);
    }
    expect(sql).toContain('jsonb');
    expect(sql).toContain('timestamp with time zone');

    const entry = POSTGRES_MIGRATIONS.find((migration) => migration.id === '0004_publish_persistence');
    expect(entry, '迁移清单缺少 publish 专用表迁移').toBeTruthy();
    expect(entry!.sql).toBe(sql);
  });

  it('7 个 publish 路由不再含 fs 写入（本地 JSON 权威写已移除），改用发布仓库', () => {
    for (const file of PUBLISH_ROUTES) {
      const code = codeOnly(readSource(file));
      expect(code, file).not.toContain('writeFileSync');
      expect(code, file).not.toContain('appendFileSync');
      expect(code, file).not.toContain('mkdirSync');
      expect(code, file).not.toContain('publish_authorizations.json');
      expect(code, file).not.toContain('publish_tasks.json');
      expect(code, file).not.toContain('publish_content_queue.json');
      expect(code, file).not.toContain('publish_agent_config.json');
      expect(code, file).toContain('@/lib/publish/store');
    }
  });

  it('publish 路由不再使用弱 base64 encrypt/decrypt', () => {
    for (const file of [
      'app/api/publish/authorizations/route.ts',
      'app/api/publish/rpa/publish/route.ts',
      'app/api/publish/rpa/login/callback/route.ts',
    ]) {
      const code = codeOnly(readSource(file));
      expect(code, file).not.toContain('base64');
      expect(code, file).not.toContain('Buffer.from');
    }
  });
});

describePostgres('publish 迁移 PostgreSQL 行为', () => {
  let migrationPool: Pool;
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    vi.resetModules();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaep-publish-persist-'));
    originalCwd = fs.realpathSync(process.cwd());

    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '300';
    process.env.ENCRYPTION_KEY = 'zaep-test-encryption-key-0123456789abcdef';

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
    delete process.env.ENCRYPTION_KEY;
    vi.resetModules();
  });

  it('迁移后 4 张 publish 表存在且类型正确（timestamptz / jsonb）', async () => {
    const tables = await migrationPool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('publish_authorizations', 'publish_tasks', 'publish_content_queue', 'publish_agent_config') ORDER BY table_name",
    );
    expect(tables.rows.map((row) => row.table_name)).toEqual([
      'publish_agent_config',
      'publish_authorizations',
      'publish_content_queue',
      'publish_tasks',
    ]);

    const columns = await migrationPool.query(
      "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN ('publish_authorizations', 'publish_tasks', 'publish_content_queue', 'publish_agent_config')",
    );
    const byColumn = new Map(columns.rows.map((row) => [row.table_name + '.' + row.column_name, row.data_type]));
    expect(byColumn.get('publish_authorizations.platform_data')).toBe('jsonb');
    expect(byColumn.get('publish_authorizations.created_at')).toBe('timestamp with time zone');
    expect(byColumn.get('publish_tasks.content')).toBe('jsonb');
    expect(byColumn.get('publish_tasks.completed_at')).toBe('timestamp with time zone');
    expect(byColumn.get('publish_content_queue.tags')).toBe('jsonb');
    expect(byColumn.get('publish_content_queue.channels')).toBe('jsonb');
    expect(byColumn.get('publish_agent_config.channels')).toBe('jsonb');
    expect(byColumn.get('publish_agent_config.is_active')).toBe('boolean');
  });

  it('authorizations POST 落库且 access_token 非明文，AES 解密一致；GET 读回解密一致', async () => {
    const route = await import('../../src/app/api/publish/authorizations/route');

    const created = await route.POST(requestJson('http://localhost/api/publish/authorizations', {
      platform: 'xiaohongshu',
      authMethod: 'password',
      username: 'tester-xhs',
      password: 'secret-password-123',
    }));
    const createdBody = await readJson(created);
    expect(created.status).toBe(200);
    expect(createdBody.success).toBe(true);
    expect(createdBody.authorization.id).toBeTruthy();
    expect(createdBody.authorization.accessToken).toBe('secret-password-123');

    const rows = await migrationPool.query(
      'SELECT id, access_token, refresh_token, platform_data FROM publish_authorizations',
    );
    expect(rows.rows).toHaveLength(1);
    const stored = rows.rows[0].access_token as string;
    expect(stored).toBeTruthy();
    // 非原值、非 base64
    expect(stored).not.toBe('secret-password-123');
    expect(stored).not.toBe(Buffer.from('secret-password-123').toString('base64'));
    // AES-GCM 格式 iv:authTag:encrypted
    expect(stored.split(':')).toHaveLength(3);
    expect(decryptIfNeeded(stored)).toBe('secret-password-123');
    // 加密往返一致性
    expect(decryptIfNeeded(encryptIfNeeded('secret-password-123'))).toBe('secret-password-123');

    const got = await route.GET(requestJson('http://localhost/api/publish/authorizations', undefined, 'GET'));
    const gotBody = await readJson(got);
    expect(got.status).toBe(200);
    expect(gotBody.success).toBe(true);
    expect(gotBody.authorizations).toHaveLength(1);
    expect(gotBody.authorizations[0].accessToken).toBe('secret-password-123');
    expect(gotBody.authorizations[0].accountName).toBe('tester-xhs');
  });

  it('login callback 的 cookies 加密入库', async () => {
    const { getLoginSessions } = await import('../../src/lib/login-sessions');
    const sid = 'sess-test-0001';
    getLoginSessions().set(sid, {
      id: sid,
      platform: 'xiaohongshu',
      status: 'scanning',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const route = await import('../../src/app/api/publish/rpa/login/callback/route');
    const resp = await route.POST(requestJson('http://localhost/api/publish/rpa/login/callback', {
      sessionId: sid,
      success: true,
      cookies: [{ name: 'web_session', value: 'super-secret-cookie', domain: '.xiaohongshu.com' }],
      accountInfo: { id: 'xhs-100', name: '测试用户' },
    }));
    const body = await readJson(resp);
    expect(resp.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.authorization.id).toBeTruthy();

    const rows = await migrationPool.query(
      "SELECT id, access_token, platform_data FROM publish_authorizations WHERE account_id = 'xhs-100'",
    );
    expect(rows.rows).toHaveLength(1);
    const platformData = rows.rows[0].platform_data as Record<string, any>;
    expect(platformData).toBeTruthy();
    // cookies 已加密，不是明文、不含明文 cookie 值
    expect(platformData.cookies).toBeTruthy();
    expect(typeof platformData.cookies).toBe('string');
    expect(JSON.stringify(platformData)).not.toContain('super-secret-cookie');
    expect(platformData.cookies).not.toBe(Buffer.from(JSON.stringify([{ name: 'web_session', value: 'super-secret-cookie', domain: '.xiaohongshu.com' }])).toString('base64'));

    const decrypted = decryptIfNeeded(platformData.cookies);
    expect(JSON.parse(decrypted)).toEqual([
      { name: 'web_session', value: 'super-secret-cookie', domain: '.xiaohongshu.com' },
    ]);
  });

  it('tasks / content / config 通过仓库落库并可读回', async () => {
    const store = await import('../../src/lib/publish/store');

    await store.savePublishTasks([
      {
        id: 'task-t1',
        contentId: 'content-c1',
        platform: 'xiaohongshu',
        status: 'pending',
        authorizationId: 'auth-a1',
        content: { title: '标题', text: '正文', images: [] },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    const tasks = await store.getPublishTasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ id: 'task-t1', platform: 'xiaohongshu', status: 'pending' });
    const taskRow = await migrationPool.query('SELECT content, result FROM publish_tasks WHERE id = $1', ['task-t1']);
    expect(taskRow.rows[0].content).toEqual({ title: '标题', text: '正文', images: [] });

    await store.saveContentQueue([
      {
        id: 'content-c1',
        configId: 'cfg-1',
        title: '内容标题',
        content: '内容正文',
        tags: ['标签1'],
        style: 'professional',
        length: 'medium',
        channels: ['xiaohongshu'],
        status: 'pending',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    const contents = await store.getContentQueue();
    expect(contents).toHaveLength(1);
    expect(contents[0]).toMatchObject({ id: 'content-c1', title: '内容标题', tags: ['标签1'], channels: ['xiaohongshu'] });

    const config: any = {
      id: 'default',
      name: '默认内容Agent',
      dailyLimit: 10,
      contentStyle: 'professional',
      contentLength: 'medium',
      generalization: 'balanced',
      targetAudience: ['大众'],
      keywords: ['出海'],
      publishWindows: [{ start: '09:00', end: '11:00', weight: 8 }],
      channels: [{ platform: 'xiaohongshu', enabled: true, authorized: false, dailyLimit: 3 }],
      reviewMode: 'hybrid',
      isActive: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    await store.saveConfig(config);
    const gotConfig = await store.getConfig();
    expect(gotConfig).toMatchObject({ id: 'default', name: '默认内容Agent', dailyLimit: 10, isActive: false });
    expect(gotConfig!.channels).toHaveLength(1);
    expect(gotConfig!.targetAudience).toEqual(['大众']);

    // 更新配置（upsert）
    await store.saveConfig({ ...config, name: '默认内容Agent（改）', isActive: true });
    const updatedConfig = await store.getConfig();
    expect(updatedConfig!.name).toBe('默认内容Agent（改）');
    expect(updatedConfig!.isActive).toBe(true);
  });

  it('数据库不可用时仓库写入必须抛 503（AppError.serviceUnavailable），路由返回 503', async () => {
    vi.resetModules();
    process.env.DATABASE_URL = 'postgresql://zaep_bad:zaep_bad@127.0.0.1:1/zaep_missing';
    process.env.TEST_DATABASE_URL = 'postgresql://zaep_bad:zaep_bad@127.0.0.1:1/zaep_missing';
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '300';

    const store = await import('../../src/lib/publish/store');
    await expect(store.getAuthorizations()).rejects.toThrow();
    await expect(
      store.saveAuthorizations([
        {
          id: 'auth-down',
          platform: 'xiaohongshu',
          platformName: '小红书',
          accountName: 'x',
          accountId: 'u1',
          authMethod: 'password',
          accessToken: 'secret',
          status: 'active',
          publishCount: 0,
          successCount: 0,
          failCount: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as any,
      ]),
    ).rejects.toMatchObject({ statusCode: 503 });

    const route = await import('../../src/app/api/publish/authorizations/route');
    const resp = await route.POST(requestJson('http://localhost/api/publish/authorizations', {
      platform: 'xiaohongshu',
      authMethod: 'password',
      username: 'x',
      password: 'y',
    }));
    expect(resp.status).toBe(503);

    // 恢复 env/cwd，避免 afterEach 在临时 cwd 下加载迁移清单
    process.chdir(originalCwd);
    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
  });
});
