import { eq, sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agents } from '../../src/storage/database/shared/schema';
import * as schema from '../../src/storage/database/shared/schema';
import {
  POSTGRES_MIGRATIONS,
  runPostgresMigrations,
} from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('PostgreSQL 数据库入口', () => {
  let migrationPool: Pool;

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    process.env.DATABASE_PATH = `/tmp/zaep-entrypoint-${process.pid}-${Date.now()}.db`;
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '500';
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
  });

  afterEach(async () => {
    const client = await import('../../src/lib/db-client');
    await client.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  async function migrate(): Promise<void> {
    await runPostgresMigrations({ pool: migrationPool });
  }

  it('getDbInstance 实际写入并读取 PostgreSQL agents', async () => {
    await migrate();
    const { getDbInstance } = await import('../../src/storage/database/index');
    const db = await getDbInstance();

    const [created] = await db.insert(agents).values({
      id: 'entrypoint-agent',
      name: '入口验证 Agent',
      role: 'integration-test',
      capabilities: { persistence: 'postgresql' },
    }).returning();
    const rows = await db.select().from(agents).where(eq(agents.id, created.id));

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'entrypoint-agent',
      name: '入口验证 Agent',
      capabilities: { persistence: 'postgresql' },
    });
  });

  it('getDb 与 coze-compat.getDb 都返回真实 Drizzle PostgreSQL 实例', async () => {
    await migrate();
    const { getDb } = await import('../../src/lib/db-client');
    const { getDb: compatGetDb } = await import('../../src/lib/coze-compat');
    const directDb = await getDb(schema);
    const compatDb = await compatGetDb(schema);

    await directDb.insert(agents).values({
      id: 'compat-agent',
      name: '兼容入口 Agent',
      role: 'integration-test',
    });
    const result = await compatDb.query.agents.findFirst({
      where: eq(agents.id, 'compat-agent'),
    });

    expect(result).toMatchObject({ id: 'compat-agent', name: '兼容入口 Agent' });
  });

  it('@/lib/db 导出可直接读写 PostgreSQL 的 Drizzle 实例', async () => {
    await migrate();
    const { db } = await import('../../src/lib/db');

    await db.insert(agents).values({
      id: 'direct-agent',
      name: '直接入口 Agent',
      role: 'integration-test',
    });
    const result = await db.query.agents.findFirst({
      where: eq(agents.id, 'direct-agent'),
    });

    expect(result).toMatchObject({ id: 'direct-agent', name: '直接入口 Agent' });
  });

  it('初始化、健康检查和迁移列表均为真实异步 PostgreSQL 结果', async () => {
    await migrate();
    const client = await import('../../src/lib/db-client');

    await expect(client.ensureDbInitialized()).resolves.toBeTruthy();
    const health = await client.checkDbHealth();
    const applied = await client.getAppliedMigrationsList();

    expect(health).toMatchObject({ connected: true });
    expect(health.tables).toContain('agents');
    expect(applied.map((migration) => migration.id)).toEqual(
      POSTGRES_MIGRATIONS.map((migration) => migration.id),
    );
  });

  it('SQL 查询失败时拒绝 Promise，不返回空结果冒充成功', async () => {
    await migrate();
    const { getDbInstance } = await import('../../src/storage/database/index');
    const db = await getDbInstance();

    await expect(
      db.execute(sql`SELECT * FROM relation_that_does_not_exist`),
    ).rejects.toThrow(/relation_that_does_not_exist/);
  });

  it('连接失败时健康检查明确失败且迁移状态不伪装为空成功', async () => {
    process.env.DATABASE_URL = 'postgresql://zaep_test:zaep_test@127.0.0.1:1/zaep_test';
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '200';
    vi.resetModules();
    const client = await import('../../src/lib/db-client');

    const health = await client.checkDbHealth();

    expect(health.connected).toBe(false);
    expect(health.error).toBeTruthy();
    await expect(client.getAppliedMigrationsList()).rejects.toThrow();
    await expect(client.ensureDbInitialized()).rejects.toThrow();
  });

  it('健康与就绪路由等待异步 PostgreSQL 检查结果', async () => {
    await migrate();
    const { NextRequest } = await import('next/server');
    const healthRoute = await import('../../src/app/api/health/route');
    const readyRoute = await import('../../src/app/api/ready/route');

    const healthResponse = await healthRoute.GET(new NextRequest('http://localhost/api/health'));
    const healthBody = await healthResponse.json();
    const readyResponse = await readyRoute.GET(new NextRequest('http://localhost/api/ready'));
    const readyBody = await readyResponse.json();

    expect(healthResponse.status).toBe(200);
    expect(healthBody.data.services.database).toMatchObject({
      status: 'connected',
      migrationsApplied: POSTGRES_MIGRATIONS.length,
      lastMigration: POSTGRES_MIGRATIONS.at(-1)?.id,
    });
    expect(readyResponse.status).toBe(200);
    expect(readyBody).toMatchObject({
      success: true,
      data: {
        ready: true,
        checks: { database: 'ok', migrations: 'ok' },
        migrationsApplied: POSTGRES_MIGRATIONS.length,
      },
    });
  });

  it('业务入口与就绪探针不会在空库上自动执行 DDL', async () => {
    const { getDb } = await import('../../src/lib/db-client');
    const { NextRequest } = await import('next/server');
    const readyRoute = await import('../../src/app/api/ready/route');

    await getDb(schema);
    const response = await readyRoute.GET(new NextRequest('http://localhost/api/ready'));
    const migrationTable = await migrationPool.query(
      "SELECT to_regclass('public._migrations') AS name",
    );

    expect(response.status).toBe(503);
    expect(migrationTable.rows[0].name).toBeNull();
  });

  it('就绪路由在 PostgreSQL 不可用时返回不泄漏连接信息的 503', async () => {
    process.env.DATABASE_URL = 'postgresql://zaep_test:zaep_test@127.0.0.1:1/zaep_test';
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = '200';
    vi.resetModules();
    const { NextRequest } = await import('next/server');
    const readyRoute = await import('../../src/app/api/ready/route');

    const response = await readyRoute.GET(new NextRequest('http://localhost/api/ready'));
    const bodyText = JSON.stringify(await response.json());

    expect(response.status).toBe(503);
    expect(bodyText).toContain('NOT_READY');
    expect(bodyText).not.toContain('127.0.0.1:1');
    expect(bodyText).not.toContain('zaep_test');
  });
});
