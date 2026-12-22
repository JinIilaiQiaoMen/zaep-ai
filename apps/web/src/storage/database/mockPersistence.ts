/**
 * Agent API 配置的 PostgreSQL 持久化
 *
 * 历史说明：本文件原名 mockPersistence.ts，曾包含原生 SQLite 驱动的读写实现。
 * 迁移到 PostgreSQL 后仅保留 agent_api_configs 的三个异步函数（文件路径与导出名保持不变，
 * 以兼容 apps/web/src/app/api/agents/[id]/api-configs/route.ts 的引用）。
 * 旧的同步 mock 写函数（saveAgent/saveTask/saveKnowledgeBase 等）已随 mockManager 一并删除。
 */

import { desc, eq } from "drizzle-orm";
import { getDb as getPostgresDb } from "@/lib/db-client";
import { AppError } from "@/lib/api-utils";
import { agentApiConfigs, insertAgentApiConfigSchema } from "./shared/schema";

function dateToIso(d: any): string | null {
  if (d == null) return null;
  if (d instanceof Date) return d.toISOString();
  if (typeof d === "string") return d;
  return null;
}

/** 保存（插入或更新）智能体 API 配置；写入失败必须抛 503，不得静默成功 */
export async function saveAgentApiConfig(config: any): Promise<void> {
  try {
    const db = await getPostgresDb(null);
    const validated = insertAgentApiConfigSchema.parse({
      id: config.id,
      agentId: config.agentId,
      name: config.name || "",
      type: config.type || "REST",
      url: config.url || "",
      method: config.method || "GET",
      headers: config.headers ?? null,
      queryParams: config.queryParams ?? null,
      bodyTemplate: config.bodyTemplate ?? null,
      authType: config.authType ?? null,
      authConfig: config.authConfig ?? null,
      description: config.description ?? null,
      isActive: config.isActive !== false,
      timeout: config.timeout ?? 30000,
      retryCount: config.retryCount ?? 0,
      rateLimit: config.rateLimit ?? 60,
      metadata: config.metadata ?? null,
      createdAt: dateToIso(config.createdAt) || new Date().toISOString(),
      updatedAt: dateToIso(config.updatedAt),
    });

    await db.insert(agentApiConfigs).values(validated).onConflictDoUpdate({
      target: agentApiConfigs.id,
      set: validated,
    });
  } catch (error: any) {
    console.error(`saveAgentApiConfig 失败 [id=${config?.id}]: ${error?.message || error}`);
    throw AppError.serviceUnavailable(`API 配置写入失败：${error?.message || error}`);
  }
}

/** 删除智能体 API 配置；删除失败必须抛 503，不得静默成功 */
export async function deleteAgentApiConfig(id: string): Promise<void> {
  try {
    const db = await getPostgresDb(null);
    await db.delete(agentApiConfigs).where(eq(agentApiConfigs.id, id));
  } catch (error: any) {
    console.error(`deleteAgentApiConfig 失败 [id=${id}]: ${error?.message || error}`);
    throw AppError.serviceUnavailable(`API 配置删除失败：${error?.message || error}`);
  }
}

/** 查询智能体的全部 API 配置；查询失败向上抛错，不返回空数组冒充成功 */
export async function loadAgentApiConfigs(agentId: string): Promise<any[]> {
  const db = await getPostgresDb(null);
  return db.query.agentApiConfigs.findMany({
    where: eq(agentApiConfigs.agentId, agentId),
    orderBy: desc(agentApiConfigs.createdAt),
  });
}
