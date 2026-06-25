import { NextRequest } from "next/server";
import { successResponse, errorResponse, withErrorHandler } from "@/lib/api-utils";
import { checkDbHealth } from "@/lib/db-client";
import { getRateLimitStats } from "@/lib/rate-limit";

export const GET = withErrorHandler(async (request: NextRequest) => {
  const dbHealth = checkDbHealth();
  const rateLimitStats = getRateLimitStats();

  const health = {
    status: dbHealth.connected ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
    version: "1.0.0",
    services: {
      database: {
        status: dbHealth.connected ? "connected" : "not_initialized",
        path: dbHealth.path,
        size: dbHealth.size,
        tables: dbHealth.tables,
        latencyMs: dbHealth.latencyMs,
        error: dbHealth.error,
      },
      rateLimit: {
        totalEntries: rateLimitStats.totalEntries,
        activeEntries: rateLimitStats.activeEntries,
      },
    },
  };

  return successResponse(health, dbHealth.connected ? "系统运行正常" : "数据库未初始化");
});
