/**
 * PostgreSQL 数据库连接配置
 *
 * 使用连接池，支持生产环境高并发
 */

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import * as schema from "@/storage/database/shared/schema";

const isProduction = process.env.NODE_ENV === "production";

/**
 * 去掉连接串里的 sslmode 参数。
 *
 * pg 8 会把 sslmode=require 当作 verify-full（见 pg-connection-string 的弃用警告），
 * 而且连接串里的 sslmode 优先级高于代码里显式传入的 ssl 配置，
 * 导致 rejectUnauthorized=false 完全不生效，连接 Supabase 自签 CA 链时必然抛
 * SELF_SIGNED_CERT_IN_CHAIN。SSL 行为统一交由 PGSSLMODE / PGSSL_REJECT_UNAUTHORIZED 控制。
 */
function stripSslMode(connectionString: string | undefined): string | undefined {
  if (!connectionString) return undefined;
  try {
    const url = new URL(connectionString);
    url.searchParams.delete("sslmode");
    return url.toString();
  } catch {
    return connectionString;
  }
}

export const pool = new Pool({
  connectionString: stripSslMode(process.env.DATABASE_URL),
  max: Number(process.env.PGPOOL_MAX || (isProduction ? 20 : 5)),
  idleTimeoutMillis: Number(process.env.PGPOOL_IDLE_TIMEOUT_MS || 30000),
  // 2000ms 对跨区域 Supabase pooler 太短（TCP+TLS+认证经常超过 2s），
  // 会导致 "Connection terminated due to connection timeout" 而非真正的连接失败。
  connectionTimeoutMillis: Number(process.env.PGPOOL_CONNECTION_TIMEOUT_MS || 15000),
  keepAlive: true,
  ssl: process.env.PGSSLMODE === "require" ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED === "true" } : undefined,
});

pool.on("error", (err) => {
  console.error("Unexpected database pool error:", err.message);
});

export const db = drizzle(pool, { schema });

export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  databasePool: Pool = pool,
): Promise<T> {
  const client = await databasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch (error) {
    console.error("Database connection failed:", error instanceof Error ? error.message : String(error));
    return false;
  }
}

export async function closeConnection(): Promise<void> {
  await pool.end();
}
