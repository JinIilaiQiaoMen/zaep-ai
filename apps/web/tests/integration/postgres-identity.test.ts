// @vitest-environment node
/**
 * 身份与账号迁移 PG 集成测试（RED → GREEN）
 *
 * 验收重点：
 * 1. 登录/注册/刷新/登出全部以 PostgreSQL users/organizations 为权威存储；
 * 2. 两个不同用户可分别登录并拿到各自令牌（多账号）；
 * 3. 用户创建/删除后 users 表可查；
 * 4. 不再写入本地 data/users.json（用临时 cwd 捕获旧实现写文件的行为）；
 * 5. 错误密码返回 401 且响应结构不变；
 * 6. NextAuth 适配器与凭据登录使用 PostgreSQL；
 * 7. account-service / accounts 路由不再使用 better-sqlite3 与 accounts.json。
 */
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;
const ADMIN_PASSWORD = 'AdminPassw0rd!123';

function requestJson(url: string, body: unknown, extraHeaders: Record<string, string> = {}): NextRequest {
  const ip = '10.10.0.' + Math.floor(Math.random() * 250 + 1);
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...extraHeaders },
    body: JSON.stringify(body),
  });
}

async function readJson(response: Response): Promise<any> {
  return await response.json();
}

/** 去掉注释行，只看真实可执行代码（避免迁移说明注释里的关键词触发误报） */
function codeOnly(src: string): string {
  return src
    .split('\n')
    .filter((line) => !line.trim().startsWith('*') && !line.trim().startsWith('//') && !line.trim().startsWith('/*'))
    .join('\n');
}

function fakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return header + '.' + body + '.signature';
}

const SOURCE_BASE = path.resolve(process.cwd(), 'src');

describePostgres('p3 身份/账号 PostgreSQL 迁移', () => {
  let migrationPool: Pool;
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    vi.resetModules();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaep-identity-'));
    originalCwd = fs.realpathSync(process.cwd());

    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    process.env.DEFAULT_ADMIN_PASSWORD = ADMIN_PASSWORD;
    process.env.JWT_SECRET = 'identity-integration-test-secret-key-32chars';
    process.env.REFRESH_JWT_SECRET = 'identity-refresh-integration-test-secret-32ch';
    process.env.NEXTAUTH_SECRET = 'identity-nextauth-integration-test-secret';

    migrationPool = new Pool({ connectionString, max: 2 });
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
    vi.resetModules();
  });

  it('注册会把用户写入 PostgreSQL users 表，并保持注册响应结构与 JWT 载荷不变', async () => {
    const authRoute = await import('../../src/app/api/auth/route');
    const { verifyToken } = await import('../../src/lib/auth');

    const response = await authRoute.POST(requestJson('http://localhost/api/auth', {
      action: 'register',
      email: 'register-a@example.com',
      password: 'StrongPass1',
      name: '注册用户A',
    }));
    const body = await readJson(response);

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.message).toBe('注册成功');
    expect(typeof body.data.accessToken).toBe('string');
    expect(typeof body.data.refreshToken).toBe('string');
    expect(body.data.expiresIn).toBe(24 * 60 * 60 * 1000);
    expect(body.data.user).toMatchObject({ email: 'register-a@example.com', name: '注册用户A', role: 'user', isActive: true });
    expect(body.data.user.password).toBeUndefined();
    expect(Array.isArray(body.data.user.permissions)).toBe(true);
    expect(body.data.user.permissions).toContain('agents:read');

    const rows = await migrationPool.query(
      'SELECT id, email, name, role, is_active, organization_id FROM users WHERE email = $1',
      ['register-a@example.com'],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({
      email: 'register-a@example.com',
      name: '注册用户A',
      role: 'user',
      is_active: true,
      organization_id: null,
    });

    const payload = await verifyToken(body.data.accessToken);
    expect(payload).toMatchObject({ id: rows.rows[0].id, email: 'register-a@example.com', role: 'user' });
  });

  it('两个不同用户可分别登录并拿到各自令牌，users.last_login_at 落库', async () => {
    const authRoute = await import('../../src/app/api/auth/route');
    const { verifyToken } = await import('../../src/lib/auth');

    const regA = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'multi-a@example.com', password: 'StrongPass1', name: '多账号A' })));
    const regB = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'multi-b@example.com', password: 'StrongPass2', name: '多账号B' })));
    expect(regA.success).toBe(true);
    expect(regB.success).toBe(true);
    expect(regA.data.user.id).not.toBe(regB.data.user.id);

    const loginA = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'multi-a@example.com', password: 'StrongPass1' })));
    const loginB = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'multi-b@example.com', password: 'StrongPass2' })));

    expect(loginA.success).toBe(true);
    expect(loginB.success).toBe(true);
    expect(loginA.message).toBe('登录成功');
    expect(loginA.data.user.email).toBe('multi-a@example.com');
    expect(loginB.data.user.email).toBe('multi-b@example.com');

    const payloadA = await verifyToken(loginA.data.accessToken);
    const payloadB = await verifyToken(loginB.data.accessToken);
    expect(payloadA?.id).toBe(regA.data.user.id);
    expect(payloadB?.id).toBe(regB.data.user.id);
    expect(payloadA?.id).not.toBe(payloadB?.id);

    const rows = await migrationPool.query(
      'SELECT email, last_login_at FROM users WHERE email = ANY($1) ORDER BY email',
      [['multi-a@example.com', 'multi-b@example.com']],
    );
    expect(rows.rows).toHaveLength(2);
    for (const row of rows.rows) {
      expect(row.last_login_at).not.toBeNull();
    }
  });

  it('错误密码返回 401 且响应结构不变', async () => {
    const authRoute = await import('../../src/app/api/auth/route');
    await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'wrong-pass@example.com', password: 'StrongPass1', name: '错误密码用户' }));

    const response = await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'wrong-pass@example.com', password: 'WrongPass9' }));
    const body = await readJson(response);
    expect(response.status).toBe(401);
    expect(body).toEqual({ success: false, error: '邮箱或密码错误', code: 'UNAUTHORIZED' });

    const unknown = await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'not-exists@example.com', password: 'StrongPass1' }));
    expect(unknown.status).toBe(401);
    expect((await readJson(unknown)).error).toBe('邮箱或密码错误');
  });

  it('注册携带 organizationName 时在同一事务写入 organizations 与 users，组织 slug 冲突返回 409', async () => {
    const authRoute = await import('../../src/app/api/auth/route');
    const first = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', {
      action: 'register',
      email: 'org-owner@example.com',
      password: 'StrongPass1',
      name: '组织管理员',
      organizationName: 'Acme Org',
    })));
    expect(first.success).toBe(true);
    expect(first.data.user.role).toBe('admin');
    expect(first.data.user.organizationId).toBeTruthy();
    expect(first.data.user.permissions).toContain('*');

    const orgRows = await migrationPool.query('SELECT id, name, slug FROM organizations WHERE slug = $1', ['acme-org']);
    expect(orgRows.rows).toHaveLength(1);
    expect(orgRows.rows[0].id).toBe(first.data.user.organizationId);
    const userRows = await migrationPool.query('SELECT organization_id FROM users WHERE email = $1', ['org-owner@example.com']);
    expect(userRows.rows[0].organization_id).toBe(first.data.user.organizationId);

    const duplicate = await authRoute.POST(requestJson('http://localhost/api/auth', {
      action: 'register',
      email: 'org-owner2@example.com',
      password: 'StrongPass1',
      name: '重复组织',
      organizationName: 'Acme Org',
    }));
    expect(duplicate.status).toBe(409);
    expect((await readJson(duplicate)).code).toBe('DUPLICATE_RESOURCE');
    const userCount = await migrationPool.query('SELECT count(*)::int AS cnt FROM users');
    expect(userCount.rows[0].cnt).toBe(1);
  });

  it('GET 当前用户信息与 refresh 均以 PostgreSQL 状态为准', async () => {
    const authRoute = await import('../../src/app/api/auth/route');
    const registered = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'profile@example.com', password: 'StrongPass1', name: '资料用户' })));

    const getRequest = new NextRequest('http://localhost/api/auth', { method: 'GET', headers: { authorization: 'Bearer ' + registered.data.accessToken } });
    const profileResponse = await authRoute.GET(getRequest);
    const profile = await readJson(profileResponse);
    expect(profileResponse.status).toBe(200);
    expect(profile.success).toBe(true);
    expect(profile.data.email).toBe('profile@example.com');
    expect(profile.data.password).toBeUndefined();

    const refreshed = await readJson(await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'refresh', refreshToken: registered.data.refreshToken })));
    expect(refreshed.success).toBe(true);
    expect(refreshed.message).toBe('Token刷新成功');
    expect(typeof refreshed.data.accessToken).toBe('string');

    await migrationPool.query('UPDATE users SET is_active = false WHERE email = $1', ['profile@example.com']);
    const bannedLogin = await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'profile@example.com', password: 'StrongPass1' }));
    expect(bannedLogin.status).toBe(401);
    expect((await readJson(bannedLogin)).error).toBe('账户已被禁用，请联系管理员');

    const bannedRefresh = await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'refresh', refreshToken: refreshed.data.refreshToken }));
    expect(bannedRefresh.status).toBe(401);
    expect((await readJson(bannedRefresh)).error).toBe('账户已被禁用');
  });

  it('userManager 在 PostgreSQL 中创建/查询/删除用户', async () => {
    const { userManager } = await import('../../src/storage/database/userManager');
    const { hashPassword } = await import('../../src/lib/crypto');

    const created = await userManager.createUser({
      id: 'user_manager_case',
      email: 'manager@example.com',
      password: hashPassword('StrongPass1'),
      name: '管理器用户',
    });
    expect(created.email).toBe('manager@example.com');

    const rows = await migrationPool.query('SELECT email, name, role FROM users WHERE id = $1', ['user_manager_case']);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].role).toBe('user');

    const found = await userManager.getUserById('user_manager_case');
    expect(found?.email).toBe('manager@example.com');
    expect(found?.permissions).toContain('agents:read');

    const deleted = await userManager.deleteUser('user_manager_case');
    expect(deleted).toBe(true);
    const afterDelete = await migrationPool.query('SELECT count(*)::int AS cnt FROM users WHERE id = $1', ['user_manager_case']);
    expect(afterDelete.rows[0].cnt).toBe(0);
  });

  it('NextAuth 适配器使用 PostgreSQL 表，凭据登录复用项目密码哈希', async () => {
    const nextauthModule = await import('../../src/app/api/auth/[...nextauth]/route');
    const authOptions = nextauthModule.authOptions;
    expect(authOptions.adapter).toBeTruthy();

    const adapter = authOptions.adapter as any;
    const adapterUser = await adapter.createUser({ email: 'oauth@example.com', name: 'OAuth 用户', emailVerified: null, image: null });
    expect(adapterUser.id).toBeTruthy();
    const adapterRows = await migrationPool.query('SELECT email, name FROM users WHERE email = $1', ['oauth@example.com']);
    expect(adapterRows.rows).toHaveLength(1);

    const authRoute = await import('../../src/app/api/auth/route');
    await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'credentials@example.com', password: 'StrongPass1', name: '凭据用户' }));

    const credentialsProvider = authOptions.providers.find((provider: any) => provider.id === 'credentials') as any;
    const authorize = credentialsProvider.options?.authorize ?? credentialsProvider.authorize;
    expect(typeof authorize).toBe('function');

    const authorizedUser = await authorize({ email: 'credentials@example.com', password: 'StrongPass1' }, {});
    expect(authorizedUser).toMatchObject({ email: 'credentials@example.com', name: '凭据用户' });
    await expect(authorize({ email: 'credentials@example.com', password: 'WrongPass9' }, {})).rejects.toThrow();
  });

  it('认证实现不再读取/写入 data/users.json，也不含 better-sqlite3', async () => {
    const routeSource = fs.readFileSync(path.join(SOURCE_BASE, 'app/api/auth/route.ts'), 'utf-8');
    expect(routeSource).not.toContain('from "fs"');
    expect(routeSource).not.toContain('readFileSync');
    const routeCode = codeOnly(routeSource);
    expect(routeCode).not.toContain('users.json');
    expect(routeCode).not.toContain('writeFileSync');
    expect(routeCode).not.toContain('better-sqlite3');

    const authRoute = await import('../../src/app/api/auth/route');
    await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'register', email: 'no-json@example.com', password: 'StrongPass1', name: '无 JSON 用户' }));
    await authRoute.POST(requestJson('http://localhost/api/auth', { action: 'login', email: 'no-json@example.com', password: 'StrongPass1' }));

    const legacyUsersFile = path.join(tmpDir, 'data', 'users.json');
    expect(fs.existsSync(legacyUsersFile)).toBe(false);
  });

  it('account-service 直接读取 PostgreSQL，不再 import better-sqlite3', async () => {
    const serviceSource = fs.readFileSync(path.join(SOURCE_BASE, 'lib/account-service.ts'), 'utf-8');
    expect(serviceSource).not.toContain('from "fs"');
    const serviceCode = codeOnly(serviceSource);
    expect(serviceCode).not.toContain('better-sqlite3');
    expect(serviceCode).not.toContain('getSqliteDb');

    await migrationPool.query(
      "INSERT INTO platform_accounts (id, platform, account_name, status, cookies, created_by) VALUES ($1, 'xiaohongshu', '红书账号', 'active', 'web_session=abc; webId=123', 'user-1')",
      ['acct-service-1'],
    );

    const { getPlatformAccounts, getFirstPlatformAccount } = await import('../../src/lib/account-service');
    const accounts = await getPlatformAccounts('xiaohongshu');
    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ id: 'acct-service-1', accountName: '红书账号', platform: 'xiaohongshu' });
    expect(accounts[0].cookies).toBe('web_session=abc; webId=123');

    const first = await getFirstPlatformAccount('xiaohongshu');
    expect(first?.id).toBe('acct-service-1');
  });

  it('accounts 路由把平台账号写入 platform_accounts，不再写本地 accounts.json', async () => {
    const routeSource = fs.readFileSync(path.join(SOURCE_BASE, 'app/api/accounts/route.ts'), 'utf-8');
    expect(routeSource).not.toContain('from "fs"');
    const routeCode = codeOnly(routeSource);
    expect(routeCode).not.toContain('better-sqlite3');
    expect(routeCode).not.toContain('writeFileSync');

    const accountsRoute = await import('../../src/app/api/accounts/route');
    const createResponse = await accountsRoute.POST(requestJson('http://localhost/api/accounts', {
      platform: 'douyin',
      accountName: '抖音新账号',
      cookies: 'sessionid=xyz',
    }, { authorization: 'Bearer ' + fakeJwt({ userId: 'tester' }) }));
    const createBody = await readJson(createResponse);
    expect(createResponse.status).toBe(201);
    expect(createBody.success).toBe(true);
    expect(createBody.message).toBe('账号创建成功');
    expect(createBody.data.id).toBeTruthy();
    // 响应结构与历史实现保持一致：创建接口原样返回新建账号（含刚提交的 cookies）
    expect(createBody.data.cookies).toBe('sessionid=xyz');

    const rows = await migrationPool.query('SELECT id, platform, account_name, status FROM platform_accounts WHERE id = $1', [createBody.data.id]);
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ platform: 'douyin', account_name: '抖音新账号' });

    const listResponse = await accountsRoute.GET(new NextRequest('http://localhost/api/accounts', {
      headers: { authorization: 'Bearer ' + fakeJwt({ userId: 'tester' }) },
    }));
    const listBody = await readJson(listResponse);
    expect(listResponse.status).toBe(200);
    expect(listBody.success).toBe(true);
    expect(listBody.data.accounts).toHaveLength(1);
    expect(listBody.data.accounts[0].id).toBe(createBody.data.id);

    const deleteResponse = await accountsRoute.DELETE(new NextRequest(
      'http://localhost/api/accounts?id=' + encodeURIComponent(createBody.data.id),
      { method: 'DELETE', headers: { authorization: 'Bearer ' + fakeJwt({ userId: 'tester' }) } },
    ));
    expect(deleteResponse.status).toBe(200);
    const afterDelete = await migrationPool.query('SELECT count(*)::int AS cnt FROM platform_accounts WHERE id = $1', [createBody.data.id]);
    expect(afterDelete.rows[0].cnt).toBe(0);

    expect(fs.existsSync(path.join(tmpDir, 'data', 'accounts.json'))).toBe(false);
  });
});
