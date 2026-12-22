import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';

export interface PostgresMigration {
  id: string;
  description: string;
  sql: string;
}

export interface AppliedPostgresMigration {
  id: string;
  description: string;
  checksum: string;
  applied_at: Date;
}

export const POSTGRES_MIGRATIONS: PostgresMigration[] = [
  {
    id: '0001_authoritative_schema',
    description: 'Drizzle 权威业务 schema 基线',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0000_authoritative_schema.sql'), 'utf8'),
  },
  {
    id: '0002_external_persistence',
    description: 'Drizzle 外部持久化表结构',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0001_external_persistence.sql'), 'utf8'),
  },
  {
    id: '0003_mcp_persistence',
    description: 'MCP 审批单与幂等去重专用表',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0002_mcp_persistence.sql'), 'utf8'),
  },
  {
    id: '0004_publish_persistence',
    description: 'publish 授权/任务/内容/配置专用表（凭证 AES 加密落库）',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0003_publish_persistence.sql'), 'utf8'),
  },
  {
    id: '0005_rpa_credentials',
    description: 'RPA 平台凭证加密专用表（替代外部工作区明文 JSON）',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0004_rpa_credentials.sql'), 'utf8'),
  },
  {
    id: '0006_publish_ownership',
    description: 'publish 授权/任务/内容/配置增加 owner/tenant 归属',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0005_publish_ownership.sql'), 'utf8'),
  },
  {
    id: '0007_chat_session_ownership',
    description: 'chat_sessions 增加 user_id/org 归属，实现会话按账号隔离',
    sql: readFileSync(path.join(process.cwd(), 'drizzle', '0006_chat_session_ownership.sql'), 'utf8'),
  },
];

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

async function ensureMigrationTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id text PRIMARY KEY,
      description text NOT NULL,
      checksum character varying(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function applyMigration(client: PoolClient, migration: PostgresMigration, digest: string): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(migration.sql);
    await client.query(
      'INSERT INTO _migrations (id, description, checksum) VALUES ($1, $2, $3)',
      [migration.id, migration.description, digest],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function runPostgresMigrations({
  pool,
  migrations = POSTGRES_MIGRATIONS,
  lockKey = 'zaep_postgres_schema_migrations',
}: {
  pool: Pool;
  migrations?: PostgresMigration[];
  lockKey?: string;
}): Promise<void> {
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [lockKey]);
    locked = true;
    await ensureMigrationTable(client);

    const sorted = [...migrations].sort((left, right) => left.id.localeCompare(right.id));
    for (const migration of sorted) {
      const digest = checksum(migration.sql);
      const applied = await client.query<{ checksum: string }>(
        'SELECT checksum FROM _migrations WHERE id = $1',
        [migration.id],
      );
      if (applied.rowCount) {
        if (applied.rows[0].checksum !== digest) {
          throw new Error(`Migration checksum mismatch for ${migration.id}`);
        }
        continue;
      }
      await applyMigration(client, migration, digest);
    }
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock(hashtext($1))', [lockKey]);
    client.release();
  }
}

export async function getAppliedPostgresMigrations(pool: Pool): Promise<AppliedPostgresMigration[]> {
  const exists = await pool.query<{ name: string | null }>("SELECT to_regclass('public._migrations') AS name");
  if (!exists.rows[0].name) return [];
  const result = await pool.query<AppliedPostgresMigration>(
    'SELECT id, description, checksum, applied_at FROM _migrations ORDER BY id',
  );
  return result.rows;
}
