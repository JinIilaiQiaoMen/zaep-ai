/**
 * 账号服务 - 提供统一的平台账号获取接口
 * 其他模块可以调用此服务获取平台账号凭证
 *
 * 权威存储：PostgreSQL platform_accounts 表（Drizzle）。
 * 历史实现带 better-sqlite3 回退，且查询失败时返回空数组冒充成功；
 * 现已删除 SQLite 回退，查询/写入失败一律抛 AppError.serviceUnavailable。
 */

import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { platformAccounts } from "@/storage/database/shared/schema";
import { decryptIfNeeded } from "@/lib/crypto";
import { AppError } from "@/lib/api-utils";

type PlatformAccountRow = typeof platformAccounts.$inferSelect;

/**
 * 平台账号信息（包含解密后的凭证）
 */
export interface PlatformAccount {
  id: string;
  platform: string;
  accountName: string;
  accountId: string | null;
  status: string;
  cookies?: string | null;
  cookiesJson?: Array<{ name: string; value: string; domain?: string; path?: string }> | null;
  token?: string | null;
  refreshToken?: string | null;
  tokenExpiresAt?: Date | null;
  apiKey?: string | null;
  apiSecret?: string | null;
  permissions?: string[] | null;
  features?: string[] | null;
  lastUsedAt?: Date | null;
  lastSyncAt?: Date | null;
  autoSync: boolean;
  syncInterval: number;
  metadata?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date | null;
}

/** 把 PostgreSQL 行转换为解密后的账号对象 */
function toPlatformAccount(row: PlatformAccountRow): PlatformAccount {
  return {
    id: row.id,
    platform: row.platform,
    accountName: row.accountName,
    accountId: row.accountId ?? null,
    status: row.status,
    cookies: row.cookies ? decryptIfNeeded(row.cookies) : undefined,
    // cookiesJson 是 jsonb 类型，Drizzle 已返回结构化对象，无需再解密/解析
    cookiesJson: (row.cookiesJson ?? undefined) as PlatformAccount["cookiesJson"],
    token: row.token ? decryptIfNeeded(row.token) : undefined,
    refreshToken: row.refreshToken ? decryptIfNeeded(row.refreshToken) : undefined,
    tokenExpiresAt: row.tokenExpiresAt ?? null,
    apiKey: row.apiKey ? decryptIfNeeded(row.apiKey) : undefined,
    apiSecret: row.apiSecret ? decryptIfNeeded(row.apiSecret) : undefined,
    permissions: row.permissions ?? null,
    features: row.features ?? null,
    lastUsedAt: row.lastUsedAt ?? null,
    lastSyncAt: row.lastSyncAt ?? null,
    autoSync: row.autoSync,
    syncInterval: row.syncInterval ?? 3600,
    metadata: (row.metadata ?? null) as PlatformAccount["metadata"],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt ?? null,
  };
}

/**
 * 获取指定平台的所有活跃账号
 * @param platform 平台标识（如 'xiaohongshu', 'douyin' 等）
 * @returns 解密后的账号列表
 */
export async function getPlatformAccounts(platform: string): Promise<PlatformAccount[]> {
  try {
    const rows = await db
      .select()
      .from(platformAccounts)
      .where(and(eq(platformAccounts.platform, platform), eq(platformAccounts.status, "active")));
    return rows.map(toPlatformAccount);
  } catch (error) {
    console.error(`[AccountService] 获取${platform}账号失败:`, error);
    throw AppError.serviceUnavailable(`获取 ${platform} 平台账号失败：数据库不可用`);
  }
}

/**
 * 获取指定平台的第一个活跃账号（用于单账号场景）
 * @param platform 平台标识
 * @returns 解密后的账号信息，如果不存在返回 null
 */
export async function getFirstPlatformAccount(platform: string): Promise<PlatformAccount | null> {
  const accounts = await getPlatformAccounts(platform);
  return accounts.length > 0 ? accounts[0] : null;
}

/**
 * 获取指定 ID 的账号详情
 * @param accountId 账号 ID
 * @returns 解密后的账号信息，不存在返回 null
 */
export async function getAccountById(accountId: string): Promise<PlatformAccount | null> {
  try {
    const rows = await db.select().from(platformAccounts).where(eq(platformAccounts.id, accountId)).limit(1);
    return rows[0] ? toPlatformAccount(rows[0]) : null;
  } catch (error) {
    console.error(`[AccountService] 获取账号${accountId}失败:`, error);
    throw AppError.serviceUnavailable(`获取账号 ${accountId} 失败：数据库不可用`);
  }
}

/**
 * 更新账号最后使用时间
 * @param accountId 账号ID
 */
export async function updateAccountLastUsed(accountId: string): Promise<void> {
  try {
    await db.update(platformAccounts).set({ lastUsedAt: new Date() }).where(eq(platformAccounts.id, accountId));
  } catch (error) {
    console.error("[AccountService] 更新账号使用时间失败:", error);
    throw AppError.serviceUnavailable("更新账号最后使用时间失败：数据库不可用");
  }
}

/**
 * 更新账号最后同步时间
 * @param accountId 账号ID
 */
export async function updateAccountLastSync(accountId: string): Promise<void> {
  try {
    await db.update(platformAccounts).set({ lastSyncAt: new Date() }).where(eq(platformAccounts.id, accountId));
  } catch (error) {
    console.error("[AccountService] 更新账号同步时间失败:", error);
    throw AppError.serviceUnavailable("更新账号最后同步时间失败：数据库不可用");
  }
}
