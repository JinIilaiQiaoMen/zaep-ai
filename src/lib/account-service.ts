/**
 * 账号服务 - 提供统一的账号获取接口
 * 其他模块可以调用此服务获取平台账号凭证
 */

import { getDb } from "@/lib/coze-compat";
import { platformAccounts } from "@/storage/database/shared/schema";
import { eq, and } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import { decryptIfNeeded } from "@/lib/crypto";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "zaep.db");

let sqliteDb: Database.Database | null = null;

function getSqliteDb(): Database.Database {
  if (!sqliteDb) {
    sqliteDb = new Database(DB_PATH);
  }
  return sqliteDb;
}

interface SqlitePlatformAccount {
  id: string;
  platform: string;
  account_name: string;
  account_id: string | null;
  status: string;
  cookies: string | null;
  cookies_json: string | null;
  token: string | null;
  permissions: string | null;
  last_used_at: string | null;
  last_sync_at: string | null;
  auto_sync: number;
  sync_interval: number;
  metadata: string | null;
  created_at: string;
  updated_at: string | null;
}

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
  cookiesJson?: Array<{name: string; value: string; domain?: string; path?: string}> | null;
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
  metadata?: string | null;
  createdAt: Date;
  updatedAt: Date | null;
}

/**
 * 获取指定平台的所有活跃账号
 * @param platform 平台标识（如 'xiaohongshu', 'douyin' 等）
 * @returns 解密后的账号列表
 */
export async function getPlatformAccounts(platform: string): Promise<PlatformAccount[]> {
  try {
    const db = await getDb(schema);
    
    const accounts = await db
      .select()
      .from(platformAccounts)
      .where(
        and(
          eq(platformAccounts.platform, platform),
          eq(platformAccounts.status, "active")
        )
      );
    
    if (accounts.length > 0) {
      return accounts.map((account: any): PlatformAccount => ({
        ...account,
        cookies: account.cookies ? decryptIfNeeded(account.cookies as string) : undefined,
        cookiesJson: account.cookiesJson ? JSON.parse(decryptIfNeeded(JSON.stringify(account.cookiesJson))) : undefined,
        token: account.token ? decryptIfNeeded(account.token as string) : undefined,
        refreshToken: account.refreshToken ? decryptIfNeeded(account.refreshToken as string) : undefined,
        apiKey: account.apiKey ? decryptIfNeeded(account.apiKey as string) : undefined,
        apiSecret: account.apiSecret ? decryptIfNeeded(account.apiSecret as string) : undefined,
      }));
    }
  } catch (error) {
    console.warn(`[AccountService] Drizzle获取${platform}账号失败，尝试SQLite:`, error);
  }
  
  try {
    const db = getSqliteDb();
    const accounts = db.prepare(
      "SELECT * FROM platform_accounts WHERE platform = ? AND status = 'active'"
    ).all(platform) as SqlitePlatformAccount[];
    
    return accounts.map(account => ({
      id: account.id,
      platform: account.platform,
      accountName: account.account_name,
      accountId: account.account_id,
      status: account.status,
      cookies: account.cookies ? decryptIfNeeded(account.cookies) : undefined,
      cookiesJson: account.cookies_json ? JSON.parse(account.cookies_json) : undefined,
      token: account.token ? decryptIfNeeded(account.token) : undefined,
      permissions: account.permissions ? JSON.parse(account.permissions) : undefined,
      lastUsedAt: account.last_used_at ? new Date(account.last_used_at) : null,
      lastSyncAt: account.last_sync_at ? new Date(account.last_sync_at) : null,
      autoSync: account.auto_sync === 1,
      syncInterval: account.sync_interval,
      metadata: account.metadata,
      createdAt: new Date(account.created_at),
      updatedAt: account.updated_at ? new Date(account.updated_at) : null,
    })) as PlatformAccount[];
  } catch (error) {
    console.error(`[AccountService] SQLite获取${platform}账号失败:`, error);
    return [];
  }
}

/**
 * 获取指定平台的第一个活跃账号（用于单账号场景）
 * @param platform 平台标识
 * @returns 解密后的账号信息，如果不存在返回null
 */
export async function getFirstPlatformAccount(platform: string): Promise<PlatformAccount | null> {
  const accounts = await getPlatformAccounts(platform);
  return accounts.length > 0 ? accounts[0] : null;
}

/**
 * 获取指定ID的账号详情
 * @param accountId 账号ID
 * @returns 解密后的账号信息
 */
export async function getAccountById(accountId: string): Promise<PlatformAccount | null> {
  try {
    const db = await getDb(schema);
    
    const accounts = await db
      .select()
      .from(platformAccounts)
      .where(eq(platformAccounts.id, accountId))
      .limit(1);
    
    if (accounts.length === 0) {
      return null;
    }
    
    const account = accounts[0];
    return {
      ...account,
      cookies: account.cookies ? decryptIfNeeded(account.cookies as string) : undefined,
      // cookiesJson 是 jsonb 类型，不需要解密
      token: account.token ? decryptIfNeeded(account.token as string) : undefined,
      refreshToken: account.refreshToken ? decryptIfNeeded(account.refreshToken as string) : undefined,
      apiKey: account.apiKey ? decryptIfNeeded(account.apiKey as string) : undefined,
      apiSecret: account.apiSecret ? decryptIfNeeded(account.apiSecret as string) : undefined,
    } as PlatformAccount;
  } catch (error) {
    console.error(`[AccountService] 获取账号${accountId}失败:`, error);
    return null;
  }
}

/**
 * 更新账号最后使用时间
 * @param accountId 账号ID
 */
export async function updateAccountLastUsed(accountId: string): Promise<void> {
  try {
    const db = await getDb(schema);
    await db
      .update(platformAccounts)
      .set({ lastUsedAt: new Date() })
      .where(eq(platformAccounts.id, accountId));
  } catch {
    try {
      const db = getSqliteDb();
      db.prepare("UPDATE platform_accounts SET last_used_at = ? WHERE id = ?")
        .run(new Date().toISOString(), accountId);
    } catch (error) {
      console.error(`[AccountService] 更新账号使用时间失败:`, error);
    }
  }
}

export async function updateAccountLastSync(accountId: string): Promise<void> {
  try {
    const db = await getDb(schema);
    await db
      .update(platformAccounts)
      .set({ lastSyncAt: new Date() })
      .where(eq(platformAccounts.id, accountId));
  } catch {
    try {
      const db = getSqliteDb();
      db.prepare("UPDATE platform_accounts SET last_sync_at = ? WHERE id = ?")
        .run(new Date().toISOString(), accountId);
    } catch (error) {
      console.error(`[AccountService] 更新账号同步时间失败:`, error);
    }
  }
}
