import { NextRequest, NextResponse } from "next/server";
import { checkDbHealth, getAppliedMigrationsList } from "@/lib/db-client";
import { withErrorHandler } from "@/lib/api-utils";

/**
 * GET /api/ready — 就绪探针
 *
 * 与 /api/health（存活探针，只要进程在即 200）不同：
 * 就绪探针在依赖未就绪时返回 503，用于负载均衡/编排系统决定是否放流量。
 * 判定标准：数据库可连接且迁移已应用。
 */
export const GET = withErrorHandler(async (_request: NextRequest) => {
  let dbHealth: Awaited<ReturnType<typeof checkDbHealth>> = {
    connected: false,
    path: "postgresql",
  };
  let migrations: Awaited<ReturnType<typeof getAppliedMigrationsList>> = [];

  try {
    [dbHealth, migrations] = await Promise.all([
      checkDbHealth(),
      getAppliedMigrationsList(),
    ]);
  } catch {
    dbHealth = await checkDbHealth();
  }

  const ready = dbHealth.connected && migrations.length > 0;

  const body = {
    success: ready,
    data: {
      ready,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbHealth.connected ? "ok" : "fail",
        migrations: migrations.length > 0 ? "ok" : "fail",
      },
      migrationsApplied: migrations.length,
      latencyMs: dbHealth.latencyMs,
      ...(ready ? {} : { error: "数据库或迁移检查失败" }),
    },
    ...(ready ? {} : { error: "服务尚未就绪", code: "NOT_READY" }),
  };

  return NextResponse.json(body, { status: ready ? 200 : 503 });
});
