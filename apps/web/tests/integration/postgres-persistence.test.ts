import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTransaction } from '../../src/lib/db/connection';
import {
  getAppliedPostgresMigrations,
  POSTGRES_MIGRATIONS,
  runPostgresMigrations,
  type PostgresMigration,
} from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;
const migrations: PostgresMigration[] = [
  {
    id: '0001_test_table',
    description: '创建测试表',
    sql: 'CREATE TABLE migration_probe (id integer PRIMARY KEY, value text NOT NULL);',
  },
];

const REQUIRED_PERSISTENCE_TABLES = [
  'accounts', 'sessions', 'verification_tokens', 'workflow_subscriptions',
  'agent_api_configs', 'auto_saves', 'diligence_reports', 'seed_status',
  'trade_customers', 'trade_products', 'trade_orders', 'trade_suppliers',
  'inventory_warehouses', 'inventory_ledger', 'inventory_idempotency',
  'inventory_snapshots', 'inventory_reconciliation_runs', 'inventory_reconciliation_items',
  'sales_orders', 'sales_order_lines', 'sales_order_status_log',
  'purchase_orders', 'purchase_order_lines', 'purchase_order_status_log',
  'purchase_receipts', 'purchase_receipt_lines',
  'shipments', 'shipment_lines', 'tracking_events',
  'finance_documents', 'cost_allocations', 'settlements', 'settlement_allocations',
  'profit_snapshots', 'trade_idempotency',
  'gray_flags', 'gray_tenant_stages', 'gray_shadow_runs', 'gray_shadow_diffs',
  'gray_metric_snapshots', 'gray_rollback_events', 'gray_dead_letters', 'gray_cutovers',
  'app_state_records', 'storage_objects', 'rag_vectors', 'rag_keyword_index',
] as const;

describePostgres('PostgreSQL 持久层', () => {
  let pool: Pool;

  beforeEach(async () => {
    pool = new Pool({ connectionString, max: 4 });
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
  });

  afterEach(async () => {
    await pool.end();
  });

  it('事务中的所有查询复用同一连接并在成功后提交', async () => {
    await runPostgresMigrations({ pool, migrations });

    const backendPid = await withTransaction(async (client) => {
      await client.query("INSERT INTO migration_probe VALUES (1, 'committed')");
      const first = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      const second = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      expect(second.rows[0].pid).toBe(first.rows[0].pid);
      return first.rows[0].pid;
    }, pool);

    const result = await pool.query('SELECT value FROM migration_probe WHERE id = 1');
    expect(result.rows).toEqual([{ value: 'committed' }]);
    expect(backendPid).toEqual(expect.any(Number));
  });

  it('事务失败时回滚全部写入并释放连接', async () => {
    await runPostgresMigrations({ pool, migrations });

    await expect(withTransaction(async (client) => {
      await client.query("INSERT INTO migration_probe VALUES (1, 'rolled back')");
      throw new Error('force rollback');
    }, pool)).rejects.toThrow('force rollback');

    const result = await pool.query('SELECT COUNT(*)::integer AS count FROM migration_probe');
    expect(result.rows[0].count).toBe(0);
    expect(pool.idleCount).toBe(pool.totalCount);
  });

  it('重复迁移不会重复执行或写入迁移记录', async () => {
    await runPostgresMigrations({ pool, migrations });
    await runPostgresMigrations({ pool, migrations });

    const applied = await getAppliedPostgresMigrations(pool);
    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatchObject({ id: '0001_test_table', checksum: expect.stringMatching(/^[a-f0-9]{64}$/) });
  });

  it('迁移失败时回滚表结构和迁移记录', async () => {
    const failing: PostgresMigration[] = [{
      id: '0001_failing_migration',
      description: '验证失败回滚',
      sql: 'CREATE TABLE must_rollback (id integer PRIMARY KEY); INSERT INTO missing_table VALUES (1);',
    }];

    await expect(runPostgresMigrations({ pool, migrations: failing })).rejects.toThrow();

    const table = await pool.query("SELECT to_regclass('public.must_rollback') AS name");
    expect(table.rows[0].name).toBeNull();
    await expect(getAppliedPostgresMigrations(pool)).resolves.toEqual([]);
  });

  it('同一版本内容发生变化时因校验和不匹配而失败', async () => {
    await runPostgresMigrations({ pool, migrations });

    await expect(runPostgresMigrations({
      pool,
      migrations: [{ ...migrations[0], sql: 'CREATE TABLE changed_definition (id integer);' }],
    })).rejects.toThrow(/checksum/i);
  });

  it('默认迁移创建权威 PostgreSQL schema 且可重复执行', async () => {
    expect(POSTGRES_MIGRATIONS.length).toBeGreaterThan(0);

    await runPostgresMigrations({ pool });
    await runPostgresMigrations({ pool });

    const columns = await pool.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN (
          ('users', 'created_at'),
          ('users', 'is_active'),
          ('agents', 'capabilities')
        )
      ORDER BY table_name, column_name
    `);
    expect(columns.rows).toEqual([
      { table_name: 'agents', column_name: 'capabilities', data_type: 'jsonb' },
      { table_name: 'users', column_name: 'created_at', data_type: 'timestamp with time zone' },
      { table_name: 'users', column_name: 'is_active', data_type: 'boolean' },
    ]);
    await expect(getAppliedPostgresMigrations(pool)).resolves.toHaveLength(POSTGRES_MIGRATIONS.length);
  });

  it('默认迁移覆盖外部持久化所需表和权威字段类型', async () => {
    await runPostgresMigrations({ pool });

    const tables = await pool.query<{ table_name: string }>(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const existing = new Set(tables.rows.map((row) => row.table_name));
    expect(REQUIRED_PERSISTENCE_TABLES.filter((table) => !existing.has(table))).toEqual([]);

    const columns = await pool.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND (table_name, column_name) IN (
          ('inventory_ledger', 'quantity'),
          ('sales_orders', 'total_amount'),
          ('gray_flags', 'enabled'),
          ('app_state_records', 'payload'),
          ('storage_objects', 'sha256'),
          ('rag_vectors', 'vector')
        )
      ORDER BY table_name
    `);
    expect(columns.rows).toEqual([
      { table_name: 'app_state_records', column_name: 'payload', data_type: 'jsonb' },
      { table_name: 'gray_flags', column_name: 'enabled', data_type: 'boolean' },
      { table_name: 'inventory_ledger', column_name: 'quantity', data_type: 'numeric' },
      { table_name: 'rag_vectors', column_name: 'vector', data_type: 'bytea' },
      { table_name: 'sales_orders', column_name: 'total_amount', data_type: 'numeric' },
      { table_name: 'storage_objects', column_name: 'sha256', data_type: 'character varying' },
    ]);
  });

  it('并发迁移通过 advisory lock 只执行一次', async () => {
    const concurrent: PostgresMigration[] = [{
      id: '0001_concurrent',
      description: '验证并发迁移锁',
      sql: 'CREATE TABLE concurrent_probe (id integer PRIMARY KEY); INSERT INTO concurrent_probe VALUES (1); SELECT pg_sleep(0.1);',
    }];

    await Promise.all([
      runPostgresMigrations({ pool, migrations: concurrent }),
      runPostgresMigrations({ pool, migrations: concurrent }),
    ]);

    const rows = await pool.query('SELECT COUNT(*)::integer AS count FROM concurrent_probe');
    expect(rows.rows[0].count).toBe(1);
    await expect(getAppliedPostgresMigrations(pool)).resolves.toHaveLength(1);
  });
});
