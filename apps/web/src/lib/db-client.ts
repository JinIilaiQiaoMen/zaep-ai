import { closeConnection, db, pool } from "@/lib/db/connection";
import {
  getAppliedPostgresMigrations,
  type AppliedPostgresMigration,
} from "@/lib/db/postgres-migrations";

export interface DbHealthStatus {
  connected: boolean;
  path: string;
  size?: number;
  tables?: string[];
  error?: string;
  latencyMs?: number;
}

/** 保留 Coze 兼容签名，实际统一使用共享 Drizzle PostgreSQL 实例。 */
export async function getDb(_schema: unknown): Promise<typeof db> {
  await ensureDbInitialized();
  return db;
}

/** 确保 PostgreSQL 可连接；schema 迁移仅由独立迁移入口执行。 */
export async function ensureDbInitialized(): Promise<typeof db> {
  await pool.query("SELECT 1");
  return db;
}

export async function checkDbHealth(): Promise<DbHealthStatus> {
  const start = Date.now();
  try {
    const result = await pool.query<{ name: string }>(`
      SELECT tablename AS name
      FROM pg_catalog.pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    return {
      connected: true,
      path: "postgresql",
      tables: result.rows.map((row) => row.name),
      latencyMs: Date.now() - start,
    };
  } catch (error) {
    return {
      connected: false,
      path: "postgresql",
      error: error instanceof Error ? error.message : String(error),
      latencyMs: Date.now() - start,
    };
  }
}

/** 查询失败必须向调用方暴露，不得返回空数组冒充成功。 */
export async function getAppliedMigrationsList(): Promise<AppliedPostgresMigration[]> {
  return getAppliedPostgresMigrations(pool);
}

export async function closeDb(): Promise<void> {
  await closeConnection();
}
