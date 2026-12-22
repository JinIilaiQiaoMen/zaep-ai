/**
 * MCP 持久化共享连接池（懒加载）
 *
 * 审批单/幂等去重表是安全与幂等状态，必须落 PostgreSQL 专用表。
 * 这里懒加载 @/lib/db/connection 的共享连接池：避免模块加载期
 * 读取 DATABASE_URL（启动/测试顺序耦合），同时复用应用连接池。
 */

import type { Pool } from "pg";

let poolPromise: Promise<Pool> | null = null;

/** 获取共享 PG 连接池；DATABASE_URL 缺失时直接抛错，不静默降级 */
export async function getMcpPool(): Promise<Pool> {
  if (!poolPromise) {
    if (!(process.env.DATABASE_URL || "").trim()) {
      throw new Error("DATABASE_URL 未配置，无法持久化 MCP 审批/幂等状态");
    }
    poolPromise = import("@/lib/db/connection").then((module) => module.pool);
  }
  return poolPromise;
}

/** 测试辅助：丢弃缓存的连接池引用（不关闭真实连接池） */
export function resetMcpPoolCache(): void {
  poolPromise = null;
}
