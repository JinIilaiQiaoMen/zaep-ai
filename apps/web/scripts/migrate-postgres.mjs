#!/usr/bin/env node

/**
 * PostgreSQL 迁移 CLI（CI / 一次性迁移任务使用）
 *
 * 与 src/lib/db/postgres-migrations.ts 保持同一份迁移清单与校验和算法：
 *   - 幂等：已应用的迁移按 checksum 校验后跳过
 *   - 并发安全：pg_advisory_lock 串行化多个迁移进程
 *   - 事务性：每个迁移单独事务，失败回滚
 *
 * 用法（cwd 必须是 apps/web，因为要读取 drizzle/*.sql）：
 *   DATABASE_URL=postgresql://... node scripts/migrate-postgres.mjs
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

// 与 postgres-migrations.ts 的 POSTGRES_MIGRATIONS 一一对应（id 为版本标识，file 为实际 SQL 文件）
const MIGRATIONS = [
  ['0001_authoritative_schema', '0000_authoritative_schema.sql', 'Drizzle 权威业务 schema 基线'],
  ['0002_external_persistence', '0001_external_persistence.sql', 'Drizzle 外部持久化表结构'],
  ['0003_mcp_persistence', '0002_mcp_persistence.sql', 'MCP 审批单与幂等去重专用表'],
  ['0004_publish_persistence', '0003_publish_persistence.sql', 'publish 授权/任务/内容/配置专用表'],
  ['0005_rpa_credentials', '0004_rpa_credentials.sql', 'RPA 平台凭证加密专用表'],
  ['0006_publish_ownership', '0005_publish_ownership.sql', 'publish 表增加 owner/tenant 归属'],
];

const LOCK_KEY = 'zaep_postgres_schema_migrations';

function checksum(sql) {
  return createHash('sha256').update(sql).digest('hex');
}

async function applyMigration(client, id, description, sql, digest) {
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO _migrations (id, description, checksum) VALUES ($1, $2, $3)',
      [id, description, digest],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) {
    console.error('[migrate] 缺少 DATABASE_URL，无法执行迁移');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [LOCK_KEY]);
    locked = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id text PRIMARY KEY,
        description text NOT NULL,
        checksum character varying(64) NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    for (const [id, file, description] of MIGRATIONS) {
      const sql = readFileSync(path.join(process.cwd(), 'drizzle', file), 'utf8');
      const digest = checksum(sql);

      const applied = await client.query('SELECT checksum FROM _migrations WHERE id = $1', [id]);
      if (applied.rowCount) {
        if (applied.rows[0].checksum !== digest) {
          throw new Error(`迁移 ${id} 的 checksum 不匹配，SQL 文件可能被修改过`);
        }
        console.log(`[migrate] 跳过已应用: ${id}`);
        continue;
      }

      console.log(`[migrate] 应用: ${id} (${file})`);
      await applyMigration(client, id, description, sql, digest);
    }

    console.log('[migrate] 数据库迁移完成');
  } finally {
    if (locked) {
      await client.query('SELECT pg_advisory_unlock(hashtext($1))', [LOCK_KEY]).catch(() => undefined);
    }
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('[migrate] 迁移失败:', error);
  process.exit(1);
});
