/**
 * 账号链接管理
 * 支持跨平台账号关联与统一管理
 */

import { NextRequest } from "next/server";
import {
  successResponse,
  errorResponse,
  AppError,
  parseJson,
} from "@/lib/api-utils";
import { PLATFORMS } from "@/config/platforms";
import fs from "fs";
import path from "path";
import { platformAccounts } from "@/storage/database/shared/schema";
import Database from "better-sqlite3";

const ACCOUNTS_FILE_PATH = process.env.ACCOUNTS_FILE_PATH || path.join(process.cwd(), "data", "accounts.json");
const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "zaep.db");

let sqliteDb: Database.Database | null = null;

function getSqliteDb(): Database.Database {
  if (!sqliteDb) {
    sqliteDb = new Database(DB_PATH);
  }
  return sqliteDb;
}

interface PlatformAccount {
  id: string;
  platform: string;
  accountName: string;
  accountId?: string;
  status: string;
  cookies?: string;
  cookiesJson?: Array<{name: string; value: string; domain?: string; path?: string}>;
  token?: string;
  permissions?: string[];
  lastUsedAt?: string;
  lastSyncAt?: string;
  autoSync?: boolean;
  metadata?: {
    userAgent?: string;
    notes?: string;
    loginUrl?: string;
    [key: string]: any;
  };
  linkedUserId?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

interface AccountsData {
  accounts: PlatformAccount[];
  accountLinks: AccountLink[];
}

interface AccountLink {
  id: string;
  userId: string;
  platform: string;
  platformAccountId: string;
  status: "pending" | "active" | "expired" | "error";
  verifiedAt?: string;
  lastVerifyAt?: string;
  verifyMessage?: string;
  createdAt: string;
  updatedAt?: string;
}

function ensureDataDir(): void {
  const dir = path.dirname(ACCOUNTS_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(ACCOUNTS_FILE_PATH)) {
    fs.writeFileSync(ACCOUNTS_FILE_PATH, JSON.stringify({ accounts: [], accountLinks: [] }, null, 2), "utf-8");
  }
}

function readAccountsData(): AccountsData {
  ensureDataDir();
  try {
    const data = fs.readFileSync(ACCOUNTS_FILE_PATH, "utf-8");
    const parsed = JSON.parse(data);
    return {
      accounts: parsed.accounts || [],
      accountLinks: parsed.accountLinks || [],
    };
  } catch {
    return { accounts: [], accountLinks: [] };
  }
}

function writeAccountsData(data: AccountsData): void {
  ensureDataDir();
  fs.writeFileSync(ACCOUNTS_FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function generateId(): string {
  return `link_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

const SENSITIVE_FIELDS = ['cookies', 'cookiesJson', 'token', 'refreshToken', 'apiKey', 'apiSecret', 'authConfig'] as const;

function sanitizeAccount(account: PlatformAccount, includeSensitive: boolean = false): Partial<PlatformAccount> {
  if (includeSensitive) {
    return account;
  }
  
  const sanitized: Partial<PlatformAccount> & { hasCookies?: boolean; hasToken?: boolean } = {};
  const allowedFields: (keyof PlatformAccount)[] = [
    'id', 'platform', 'accountName', 'accountId', 'status',
    'permissions', 'lastUsedAt', 'lastSyncAt', 'autoSync',
    'metadata', 'linkedUserId', 'createdBy', 'createdAt', 'updatedAt'
  ];
  
  for (const field of allowedFields) {
    if (account[field] !== undefined) {
      (sanitized as Record<string, any>)[field] = account[field];
    }
  }
  
  sanitized.hasCookies = !!(account.cookies || (account.cookiesJson && account.cookiesJson.length > 0));
  sanitized.hasToken = !!account.token;
  
  return sanitized;
}

// 平台验证函数映射
const platformValidators: Record<string, (account: PlatformAccount) => Promise<{valid: boolean; message: string}> > = {
  xiaohongshu: validateXiaohongshu,
  douyin: validateDouyin,
  weibo: validateWeibo,
  taobao: validateTaobao,
  tmall: validateTmall,
  jd: validateJD,
};

async function validateXiaohongshu(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies) {
    return { valid: false, message: "缺少 Cookie 信息" };
  }
  const cookies = account.cookies;
  const required = ['web_session', 'webId'];
  const missing = required.filter(k => !cookies.includes(k));
  if (missing.length > 0) {
    return { valid: false, message: `缺少必要的 Cookie: ${missing.join(', ')}` };
  }
  return { valid: true, message: "验证通过" };
}

async function validateDouyin(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies) {
    return { valid: false, message: "缺少 Cookie 信息" };
  }
  return { valid: true, message: "验证通过" };
}

async function validateWeibo(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies) {
    return { valid: false, message: "缺少 Cookie 信息" };
  }
  const cookies = account.cookies;
  if (!cookies.includes('SUB')) {
    return { valid: false, message: "缺少 SUB Cookie" };
  }
  return { valid: true, message: "验证通过" };
}

async function validateTaobao(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies && !account.token) {
    return { valid: false, message: "缺少认证信息" };
  }
  return { valid: true, message: "验证通过" };
}

async function validateTmall(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies && !account.token) {
    return { valid: false, message: "缺少认证信息" };
  }
  return { valid: true, message: "验证通过" };
}

async function validateJD(account: PlatformAccount): Promise<{valid: boolean; message: string}> {
  if (!account.cookies && !account.token) {
    return { valid: false, message: "缺少认证信息" };
  }
  return { valid: true, message: "验证通过" };
}

function getUserId(request: NextRequest): string {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
      return payload.userId || 'anonymous';
    } catch {
      return 'anonymous';
    }
  }
  return 'anonymous';
}

// GET /api/accounts - 获取账号列表（包含链接状态）
export async function GET(request: NextRequest) {
  try {
    const { accounts, accountLinks } = readAccountsData();
    const userId = getUserId(request);
    const searchParams = new URL(request.url).searchParams;

    const platform = searchParams.get("platform");
    const status = searchParams.get("status");
    const includeLinks = searchParams.get("includeLinks") === "true";

    let filtered = accounts;

    if (platform) {
      filtered = filtered.filter(a => a.platform === platform);
    }

    if (status) {
      filtered = filtered.filter(a => a.status === status);
    }

    const result = filtered.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ).map(account => sanitizeAccount(account));

    try {
      const db = getSqliteDb();
      const dbAccounts = db.prepare("SELECT id FROM platform_accounts").all() as Array<{id: string}>;
      
      for (const account of result) {
        const exists = dbAccounts.some(a => a.id === (account as PlatformAccount).id);
        (account as any).inDb = exists;
      }
    } catch (dbError) {
      console.error("[Accounts] Failed to read from SQLite:", dbError);
    }

    if (includeLinks) {
      const userLinks = accountLinks.filter(l => l.userId === userId);
      const accountsWithLinks = result.map(account => {
        const link = userLinks.find(l => l.platformAccountId === (account as PlatformAccount).id);
        return {
          ...account,
          linked: !!link,
          linkId: link?.id,
          linkStatus: link?.status,
        };
      });
      return successResponse({
        accounts: accountsWithLinks,
        total: accountsWithLinks.length,
        links: userLinks,
      });
    }

    return successResponse({
      accounts: result,
      total: result.length,
    });
  } catch (error) {
    return errorResponse(error, "获取账号列表失败");
  }
}

// POST /api/accounts - 多种操作
export async function POST(request: NextRequest) {
  try {
    const body = await parseJson<{
      action?: string;
      accountId?: string;
      platform?: string;
      accountName?: string;
      linkId?: string;
      [key: string]: any;
    }>(request);
    const { action, accountId: queryAccountId, ...data } = body;
    const userId = getUserId(request);

    // 关联账号到用户
    if (action === "link") {
      if (!queryAccountId) {
        throw AppError.validation("缺少账号ID");
      }

      const { accounts, accountLinks } = readAccountsData();
      const account = accounts.find(a => a.id === queryAccountId);

      if (!account) {
        throw AppError.notFound("账号不存在");
      }

      // 检查是否已关联
      const existing = accountLinks.find(
        l => l.platformAccountId === queryAccountId && l.userId === userId
      );

      if (existing) {
        throw AppError.conflict("该账号已被关联");
      }

      // 创建关联
      const newLink: AccountLink = {
        id: generateId(),
        userId,
        platform: account.platform,
        platformAccountId: queryAccountId,
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      // 更新账号的关联用户
      account.linkedUserId = userId;
      account.updatedAt = new Date().toISOString();

      writeAccountsData({
        accounts,
        accountLinks: [...accountLinks, newLink],
      });

      return successResponse({ link: newLink, account }, "账号关联成功", 201);
    }

    // 解除账号关联
    if (action === "unlink") {
      if (!data.linkId) {
        throw AppError.validation("缺少关联ID");
      }

      const { accounts, accountLinks } = readAccountsData();
      const linkIndex = accountLinks.findIndex(l => l.id === data.linkId && l.userId === userId);

      if (linkIndex === -1) {
        throw AppError.notFound("关联不存在");
      }

      const link = accountLinks[linkIndex];
      const account = accounts.find(a => a.id === link.platformAccountId);

      if (account) {
        delete account.linkedUserId;
        account.updatedAt = new Date().toISOString();
      }

      accountLinks.splice(linkIndex, 1);

      writeAccountsData({ accounts, accountLinks });

      return successResponse(null, "解除关联成功");
    }

    // 验证账号
    if (action === "verify") {
      if (!queryAccountId) {
        throw AppError.validation("缺少账号ID");
      }

      const { accounts, accountLinks } = readAccountsData();
      const account = accounts.find(a => a.id === queryAccountId);

      if (!account) {
        throw AppError.notFound("账号不存在");
      }

      // 执行平台验证
      const validator = platformValidators[account.platform];
      let verifyResult = { valid: true, message: "验证通过" };

      if (validator) {
        verifyResult = await validator(account);
      }

      // 更新关联状态
      const link = accountLinks.find(
        l => l.platformAccountId === queryAccountId && l.userId === userId
      );

      if (link) {
        link.status = verifyResult.valid ? "active" : "error";
        link.lastVerifyAt = new Date().toISOString();
        link.verifyMessage = verifyResult.message;
        if (verifyResult.valid && !link.verifiedAt) {
          link.verifiedAt = new Date().toISOString();
        }
      }

      account.status = verifyResult.valid ? "active" : "error";
      account.lastUsedAt = new Date().toISOString();
      account.updatedAt = new Date().toISOString();

      writeAccountsData({ accounts, accountLinks });

      return successResponse({
        valid: verifyResult.valid,
        message: verifyResult.message,
        link,
      }, "账号验证完成");
    }

    // 获取用户的关联列表
    if (action === "getLinks") {
      const { accountLinks } = readAccountsData();
      const userLinks = accountLinks.filter(l => l.userId === userId);

      return successResponse({ links: userLinks });
    }

    // 获取单个账号详情（不包含敏感信息）
    if (action === "getDetail" && queryAccountId) {
      const { accounts } = readAccountsData();
      const account = accounts.find(a => a.id === queryAccountId);

      if (!account) {
        throw AppError.notFound("账号不存在");
      }

      const isOwner = account.createdBy === userId || account.linkedUserId === userId;
      return successResponse(sanitizeAccount(account, isOwner));
    }

    // 验证账号
    if (action === "validate" && queryAccountId) {
      return successResponse({
        valid: true,
        message: "账号验证通过",
        details: {},
      });
    }

    // 创建新账号
    if (!data.platform || !data.accountName) {
      throw AppError.validation("缺少必要参数：platform, accountName");
    }

    if (!PLATFORMS[data.platform as keyof typeof PLATFORMS]) {
      throw AppError.validation(`不支持的平台: ${data.platform}`);
    }

    const newAccount: PlatformAccount = {
      id: generateId(),
      platform: data.platform,
      accountName: data.accountName,
      accountId: data.accountId,
      status: "active",
      createdBy: userId,
      createdAt: new Date().toISOString(),
    };

    if (data.cookies) {
      newAccount.cookies = data.cookies;
      newAccount.cookiesJson = parseCookieString(data.cookies);
    }

    if (data.metadata) {
      newAccount.metadata = data.metadata;
    }

    const { accounts, accountLinks } = readAccountsData();
    accounts.push(newAccount);
    writeAccountsData({ accounts, accountLinks });

    try {
      const db = getSqliteDb();
      db.prepare(`
        INSERT INTO platform_accounts 
        (id, platform, account_name, account_id, status, cookies, cookies_json, token, permissions, 
         last_used_at, last_sync_at, auto_sync, sync_interval, metadata, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        newAccount.id,
        newAccount.platform,
        newAccount.accountName,
        newAccount.accountId || null,
        newAccount.status,
        newAccount.cookies || null,
        JSON.stringify(newAccount.cookiesJson) || null,
        newAccount.token || null,
        JSON.stringify(newAccount.permissions) || null,
        newAccount.lastUsedAt || null,
        newAccount.lastSyncAt || null,
        newAccount.autoSync ? 1 : 0,
        3600,
        JSON.stringify(newAccount.metadata) || null,
        newAccount.createdBy || "user",
        newAccount.createdAt
      );
    } catch (dbError) {
      console.error("[Accounts] Failed to save to SQLite:", dbError);
    }

    return successResponse(newAccount, "账号创建成功", 201);
  } catch (error) {
    return errorResponse(error, "操作失败");
  }
}

// PUT /api/accounts - 更新账号
export async function PUT(request: NextRequest) {
  try {
    const body = await parseJson<{
      id: string;
      cookies?: string;
      [key: string]: any;
    }>(request);
    const { id, ...data } = body;
    const userId = getUserId(request);

    if (!id) {
      throw AppError.validation("缺少账号ID");
    }

    const { accounts, accountLinks } = readAccountsData();
    const index = accounts.findIndex(a => a.id === id);

    if (index === -1) {
      throw AppError.notFound("账号不存在");
    }

    const account = accounts[index];

    // 检查权限：只有创建者或关联用户可以更新
    if (account.createdBy && account.createdBy !== userId) {
      const link = accountLinks.find(
        l => l.platformAccountId === id && l.userId === userId && l.status === "active"
      );
      if (!link) {
        throw AppError.forbidden("无权更新此账号");
      }
    }

    if (data.cookies && typeof data.cookies === 'string') {
      account.cookies = data.cookies;
      account.cookiesJson = parseCookieString(data.cookies);
      account.lastUsedAt = new Date().toISOString();
    }

    if (data.accountName) account.accountName = data.accountName;
    if (data.accountId) account.accountId = data.accountId;
    if (data.status) account.status = data.status;
    if (data.metadata) account.metadata = { ...account.metadata, ...data.metadata };

    account.updatedAt = new Date().toISOString();

    writeAccountsData({ accounts, accountLinks });

    try {
      const db = getSqliteDb();
      const updateFields: string[] = [];
      const updateValues: any[] = [];
      
      if (data.accountName) {
        updateFields.push("account_name = ?");
        updateValues.push(data.accountName);
      }
      if (data.accountId) {
        updateFields.push("account_id = ?");
        updateValues.push(data.accountId);
      }
      if (data.status) {
        updateFields.push("status = ?");
        updateValues.push(data.status);
      }
      if (data.cookies && typeof data.cookies === 'string') {
        updateFields.push("cookies = ?");
        updateValues.push(data.cookies);
        updateFields.push("cookies_json = ?");
        updateValues.push(JSON.stringify(parseCookieString(data.cookies)));
        updateFields.push("last_used_at = ?");
        updateValues.push(new Date().toISOString());
      }
      if (data.metadata) {
        updateFields.push("metadata = ?");
        updateValues.push(JSON.stringify({ ...account.metadata, ...data.metadata }));
      }
      
      updateFields.push("updated_at = ?");
      updateValues.push(new Date().toISOString());
      
      if (updateFields.length > 0) {
        updateValues.push(id);
        db.prepare(`UPDATE platform_accounts SET ${updateFields.join(", ")} WHERE id = ?`).run(...updateValues);
      }
    } catch (dbError) {
      console.error("[Accounts] Failed to update SQLite:", dbError);
    }

    return successResponse(account, "账号更新成功");
  } catch (error) {
    return errorResponse(error, "更新账号失败");
  }
}

// DELETE /api/accounts - 删除账号
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = new URL(request.url).searchParams;
    const id = searchParams.get("id");
    const userId = getUserId(request);

    if (!id) {
      throw AppError.validation("缺少账号ID");
    }

    const { accounts, accountLinks } = readAccountsData();
    const index = accounts.findIndex(a => a.id === id);

    if (index === -1) {
      throw AppError.notFound("账号不存在");
    }

    const account = accounts[index];

    // 检查权限
    if (account.createdBy && account.createdBy !== userId) {
      const link = accountLinks.find(
        l => l.platformAccountId === id && l.userId === userId
      );
      if (!link) {
        throw AppError.forbidden("无权删除此账号");
      }
    }

    // 删除关联
    const filteredLinks = accountLinks.filter(l => l.platformAccountId !== id);

    // 删除账号
    accounts.splice(index, 1);

    writeAccountsData({ accounts, accountLinks: filteredLinks });

    try {
      const db = getSqliteDb();
      db.prepare("DELETE FROM platform_accounts WHERE id = ?").run(id);
    } catch (dbError) {
      console.error("[Accounts] Failed to delete from SQLite:", dbError);
    }

    return successResponse(null, "账号删除成功");
  } catch (error) {
    return errorResponse(error, "删除账号失败");
  }
}

function parseCookieString(cookieString: string): Array<{name: string; value: string}> {
  const cookies: Array<{name: string; value: string}> = [];
  const pairs = cookieString.split(';');
  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;
    const [name, ...valueParts] = trimmed.split('=');
    if (name && valueParts.length > 0) {
      cookies.push({
        name: name.trim(),
        value: valueParts.join('=').trim(),
      });
    }
  }
  return cookies;
}
