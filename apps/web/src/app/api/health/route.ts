import { NextRequest } from "next/server";
import { successResponse, errorResponse, withErrorHandler } from "@/lib/api-utils";
import { checkDbHealth, ensureDbInitialized, getAppliedMigrationsList } from "@/lib/db-client";
import { getRateLimitStats } from "@/lib/rate-limit";

export const GET = withErrorHandler(async (request: NextRequest) => {
  // 主动触发惰性初始化，避免「库可用但探针报未初始化」的误导
  await ensureDbInitialized();
  const [dbHealth, migrations] = await Promise.all([
    checkDbHealth(),
    getAppliedMigrationsList(),
  ]);
  const rateLimitStats = getRateLimitStats();

  const health = {
    status: dbHealth.connected ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
    version: "5.0.0",
    services: {
      database: {
        status: dbHealth.connected ? "connected" : "not_initialized",
        path: dbHealth.path,
        size: dbHealth.size,
        tables: dbHealth.tables,
        latencyMs: dbHealth.latencyMs,
        error: dbHealth.error,
        migrationsApplied: migrations.length,
        lastMigration: migrations.length > 0 ? migrations[migrations.length - 1].id : null,
      },
      rateLimit: {
        totalEntries: rateLimitStats.totalEntries,
        activeEntries: rateLimitStats.activeEntries,
      },
    },
  };

  return successResponse(health, dbHealth.connected ? "系统运行正常" : "数据库未初始化");
});
