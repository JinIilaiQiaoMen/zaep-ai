/**
 * 账号链接管理
 * 支持跨平台账号关联与统一管理
 *
 * 权威存储：PostgreSQL platform_accounts 表（Drizzle）。
 * 历史实现以 data/accounts.json 为权威存储并做 better-sqlite3 双写，已全部移除。
 * 账号-用户关联（link）暂存于 platform_accounts.metadata.accountLinks（jsonb），
 * 因为基线迁移中没有独立的账号关联表；后续补专用表时可直接迁移该字段。
 */

import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import {
  successResponse,
  errorResponse,
  AppError,
  parseJson,
} from "@/lib/api-utils";
import { PLATFORMS } from "@/config/platforms";
import { db } from "@/lib/db";
import { platformAccounts } from "@/storage/database/shared/schema";

type PlatformAccountRow = typeof platformAccounts.$inferSelect;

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

interface PlatformAccount {
  id: string;
  platform: string;
  accountName: string;
  accountId?: string;
  status: string;
  cookies?: string;
  cookiesJson?: Array<{ name: string; value: string; domain?: string; path?: string }>;
  token?: string;
  permissions?: string[];
  lastUsedAt?: string;
  lastSyncAt?: string;
  autoSync?: boolean;
  metadata?: {
    userAgent?: string;
    notes?: string;
    loginUrl?: string;
    accountLinks?: AccountLink[];
    [key: string]: any;
  };
  linkedUserId?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

function generateId(): string {
  return "link_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9);
}

const SENSITIVE_FIELDS = ["cookies", "cookiesJson", "token", "refreshToken", "apiKey", "apiSecret", "authConfig"] as const;

function sanitizeAccount(account: PlatformAccount, includeSensitive: boolean = false): Partial<PlatformAccount> {
  if (includeSensitive) return account;

  const sanitized: Partial<PlatformAccount> & { hasCookies?: boolean; hasToken?: boolean } = {};
  const allowedFields: (keyof PlatformAccount)[] = [
    "id", "platform", "accountName", "accountId", "status",
    "permissions", "lastUsedAt", "lastSyncAt", "autoSync",
    "metadata", "linkedUserId", "createdBy", "createdAt", "updatedAt",
  ];

  for (const field of allowedFields) {
    if (account[field] !== undefined) {
      (sanitized as Record<string, any>)[field] = account[field];
    }
  }

  sanitized.hasCookies = !!(account.cookies || (account.cookiesJson && account.cookiesJson.length > 0));
  sanitized.hasToken = !!account.token;
  void SENSITIVE_FIELDS;
  return sanitized;
}

function rowToAccount(row: PlatformAccountRow): PlatformAccount {
  return {
    id: row.id,
    platform: row.platform,
    accountName: row.accountName,
    accountId: row.accountId ?? undefined,
    status: row.status,
    cookies: row.cookies ?? undefined,
    cookiesJson: (row.cookiesJson ?? undefined) as PlatformAccount["cookiesJson"],
    token: row.token ?? undefined,
    permissions: row.permissions ?? undefined,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : undefined,
    lastSyncAt: row.lastSyncAt ? row.lastSyncAt.toISOString() : undefined,
    autoSync: row.autoSync,
    metadata: (row.metadata ?? undefined) as PlatformAccount["metadata"],
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : undefined,
  };
}

function accountLinksOf(account: PlatformAccount): AccountLink[] {
  return account.metadata?.accountLinks ?? [];
}

function toIso(value: Date | null | undefined): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

// 平台验证函数映射
const platformValidators: Record<string, (account: PlatformAccount) => Promise<{ valid: boolean; message: string }>> = {
  xiaohongshu: validateXiaohongshu,
  douyin: validateDouyin,
  weibo: validateWeibo,
  taobao: validateTaobao,
  tmall: validateTmall,
  jd: validateJD,
};

async function validateXiaohongshu(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies) return { valid: false, message: "缺少 Cookie 信息" };
  const required = ["web_session", "webId"];
  const missing = required.filter((key) => !account.cookies!.includes(key));
  if (missing.length > 0) return { valid: false, message: "缺少必要的 Cookie: " + missing.join(", ") };
  return { valid: true, message: "验证通过" };
}

async function validateDouyin(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies) return { valid: false, message: "缺少 Cookie 信息" };
  return { valid: true, message: "验证通过" };
}

async function validateWeibo(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies) return { valid: false, message: "缺少 Cookie 信息" };
  if (!account.cookies.includes("SUB")) return { valid: false, message: "缺少 SUB Cookie" };
  return { valid: true, message: "验证通过" };
}

async function validateTaobao(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies && !account.token) return { valid: false, message: "缺少认证信息" };
  return { valid: true, message: "验证通过" };
}

async function validateTmall(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies && !account.token) return { valid: false, message: "缺少认证信息" };
  return { valid: true, message: "验证通过" };
}

async function validateJD(account: PlatformAccount): Promise<{ valid: boolean; message: string }> {
  if (!account.cookies && !account.token) return { valid: false, message: "缺少认证信息" };
  return { valid: true, message: "验证通过" };
}

function getUserId(request: NextRequest): string {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString());
      return payload.userId || "anonymous";
    } catch {
      return "anonymous";
    }
  }
  return "anonymous";
}

async function loadAccountById(id: string): Promise<PlatformAccount | null> {
  const rows = await db.select().from(platformAccounts).where(eq(platformAccounts.id, id)).limit(1);
  return rows[0] ? rowToAccount(rows[0]) : null;
}

async function persistMetadata(account: PlatformAccount): Promise<void> {
  const updated = await db
    .update(platformAccounts)
    .set({ metadata: account.metadata ?? {}, updatedAt: new Date() })
    .where(eq(platformAccounts.id, account.id))
    .returning({ id: platformAccounts.id });
  if (updated.length === 0) {
    throw AppError.serviceUnavailable("账号元数据写入失败：账号不存在");
  }
}

// GET /api/accounts - 获取账号列表（包含链接状态）
export async function GET(request: NextRequest) {
  try {
    const userId = getUserId(request);
    const searchParams = new URL(request.url).searchParams;
    const platform = searchParams.get("platform");
    const status = searchParams.get("status");
    const includeLinks = searchParams.get("includeLinks") === "true";

    const rows = await db.select().from(platformAccounts).orderBy(desc(platformAccounts.createdAt));
    let accounts = rows.map(rowToAccount);

    if (platform) accounts = accounts.filter((account) => account.platform === platform);
    if (status) accounts = accounts.filter((account) => account.status === status);

    const result = accounts.map((account) => ({ ...sanitizeAccount(account), inDb: true }));

    if (includeLinks) {
      const allLinks: AccountLink[] = [];
      for (const account of accounts) {
        for (const link of accountLinksOf(account)) {
          if (link.userId === userId) allLinks.push({ ...link, platformAccountId: account.id });
        }
      }
      const accountsWithLinks = result.map((account) => {
        const link = allLinks.find((entry) => entry.platformAccountId === account.id);
        return { ...account, linked: !!link, linkId: link?.id, linkStatus: link?.status };
      });
      return successResponse({ accounts: accountsWithLinks, total: accountsWithLinks.length, links: allLinks });
    }

    return successResponse({ accounts: result, total: result.length });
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
      if (!queryAccountId) throw AppError.validation("缺少账号ID");

      const account = await loadAccountById(queryAccountId);
      if (!account) throw AppError.notFound("账号不存在");

      const links = accountLinksOf(account);
      if (links.some((link) => link.userId === userId)) {
        throw AppError.conflict("该账号已被关联");
      }

      const newLink: AccountLink = {
        id: generateId(),
        userId,
        platform: account.platform,
        platformAccountId: account.id,
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      account.metadata = { ...(account.metadata ?? {}), accountLinks: [...links, newLink] };
      account.metadata.linkedUserId = userId;
      await persistMetadata(account);

      return successResponse({ link: newLink, account: sanitizeAccount({ ...account, linkedUserId: userId }) }, "账号关联成功", 201);
    }

    // 解除账号关联
    if (action === "unlink") {
      if (!data.linkId) throw AppError.validation("缺少关联ID");

      const rows = await db.select().from(platformAccounts);
      for (const row of rows) {
        const account = rowToAccount(row);
        const links = accountLinksOf(account);
        const target = links.find((link) => link.id === data.linkId && link.userId === userId);
        if (!target) continue;

        account.metadata = {
          ...(account.metadata ?? {}),
          accountLinks: links.filter((link) => link.id !== data.linkId),
        };
        await persistMetadata(account);
        return successResponse(null, "解除关联成功");
      }
      throw AppError.notFound("关联不存在");
    }

    // 验证账号
    if (action === "verify") {
      if (!queryAccountId) throw AppError.validation("缺少账号ID");

      const account = await loadAccountById(queryAccountId);
      if (!account) throw AppError.notFound("账号不存在");

      const validator = platformValidators[account.platform];
      let verifyResult = { valid: true, message: "验证通过" };
      if (validator) verifyResult = await validator(account);

      const links = accountLinksOf(account);
      const link = links.find((entry) => entry.userId === userId);
      const now = new Date().toISOString();
      let updatedLink: AccountLink | undefined;
      if (link) {
        updatedLink = {
          ...link,
          status: verifyResult.valid ? "active" : "error",
          lastVerifyAt: now,
          verifyMessage: verifyResult.message,
          verifiedAt: verifyResult.valid && !link.verifiedAt ? now : link.verifiedAt,
          updatedAt: now,
        };
      }

      account.metadata = {
        ...(account.metadata ?? {}),
        accountLinks: link ? links.map((entry) => (entry.id === link.id ? updatedLink! : entry)) : links,
      };

      await db
        .update(platformAccounts)
        .set({
          status: verifyResult.valid ? "active" : "error",
          lastUsedAt: new Date(),
          metadata: account.metadata,
          updatedAt: new Date(),
        })
        .where(eq(platformAccounts.id, account.id));

      return successResponse({ valid: verifyResult.valid, message: verifyResult.message, link: updatedLink }, "账号验证完成");
    }

    // 获取用户的关联列表
    if (action === "getLinks") {
      const rows = await db.select().from(platformAccounts);
      const links: AccountLink[] = [];
      for (const row of rows) {
        const account = rowToAccount(row);
        for (const link of accountLinksOf(account)) {
          if (link.userId === userId) links.push({ ...link, platformAccountId: account.id });
        }
      }
      return successResponse({ links });
    }

    // 获取单个账号详情（不包含敏感信息）
    if (action === "getDetail" && queryAccountId) {
      const account = await loadAccountById(queryAccountId);
      if (!account) throw AppError.notFound("账号不存在");
      const isOwner =
        account.createdBy === userId || accountLinksOf(account).some((link) => link.userId === userId);
      return successResponse(sanitizeAccount(account, isOwner));
    }

    // 验证账号（兼容旧接口：固定返回通过）
    if (action === "validate" && queryAccountId) {
      return successResponse({ valid: true, message: "账号验证通过", details: {} });
    }

    // 创建新账号
    if (!data.platform || !data.accountName) {
      throw AppError.validation("缺少必要参数：platform, accountName");
    }
    if (!PLATFORMS[data.platform as keyof typeof PLATFORMS]) {
      throw AppError.validation("不支持的平台: " + data.platform);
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
    if (data.metadata) newAccount.metadata = { ...data.metadata, accountLinks: [] };
    else newAccount.metadata = { accountLinks: [] };

    const inserted = await db
      .insert(platformAccounts)
      .values({
        id: newAccount.id,
        platform: newAccount.platform,
        accountName: newAccount.accountName,
        accountId: newAccount.accountId ?? null,
        status: newAccount.status,
        cookies: newAccount.cookies ?? null,
        cookiesJson: newAccount.cookiesJson ?? null,
        metadata: newAccount.metadata,
        createdBy: newAccount.createdBy || "user",
        createdAt: new Date(newAccount.createdAt),
      })
      .returning();

    return successResponse(sanitizeAccount(rowToAccount(inserted[0]), true), "账号创建成功", 201);
  } catch (error) {
    return errorResponse(error, "操作失败");
  }
}

// PUT /api/accounts - 更新账号
export async function PUT(request: NextRequest) {
  try {
    const body = await parseJson<{ id: string; cookies?: string; [key: string]: any }>(request);
    const { id, ...data } = body;
    const userId = getUserId(request);
    if (!id) throw AppError.validation("缺少账号ID");

    const account = await loadAccountById(id);
    if (!account) throw AppError.notFound("账号不存在");

    if (account.createdBy && account.createdBy !== userId) {
      const link = accountLinksOf(account).find(
        (entry) => entry.userId === userId && entry.status === "active",
      );
      if (!link) throw AppError.forbidden("无权更新此账号");
    }

    const patch: Partial<typeof platformAccounts.$inferInsert> = { updatedAt: new Date() };

    if (data.cookies && typeof data.cookies === "string") {
      patch.cookies = data.cookies;
      patch.cookiesJson = parseCookieString(data.cookies);
      patch.lastUsedAt = new Date();
    }
    if (data.accountName) patch.accountName = data.accountName;
    if (data.accountId) patch.accountId = data.accountId;
    if (data.status) patch.status = data.status;
    if (data.metadata) patch.metadata = { ...(account.metadata ?? {}), ...data.metadata };

    const updatedRows = await db
      .update(platformAccounts)
      .set(patch)
      .where(eq(platformAccounts.id, id))
      .returning();
    if (updatedRows.length === 0) throw AppError.serviceUnavailable("账号更新失败：账号不存在");

    return successResponse(rowToAccount(updatedRows[0]), "账号更新成功");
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
    if (!id) throw AppError.validation("缺少账号ID");

    const account = await loadAccountById(id);
    if (!account) throw AppError.notFound("账号不存在");

    if (account.createdBy && account.createdBy !== userId) {
      const link = accountLinksOf(account).find((entry) => entry.userId === userId);
      if (!link) throw AppError.forbidden("无权删除此账号");
    }

    const deleted = await db
      .delete(platformAccounts)
      .where(eq(platformAccounts.id, id))
      .returning({ id: platformAccounts.id });
    if (deleted.length === 0) throw AppError.serviceUnavailable("账号删除失败：账号不存在");

    return successResponse(null, "账号删除成功");
  } catch (error) {
    return errorResponse(error, "删除账号失败");
  }
}

function parseCookieString(cookieString: string): Array<{ name: string; value: string }> {
  const cookies: Array<{ name: string; value: string }> = [];
  const pairs = cookieString.split(";");
  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;
    const [name, ...valueParts] = trimmed.split("=");
    if (name && valueParts.length > 0) {
      cookies.push({ name: name.trim(), value: valueParts.join("=").trim() });
    }
  }
  return cookies;
}
