/**
 * publish 持久化仓库（PostgreSQL 专用表）
 *
 * 存储 publish 平台的授权凭证、RPA 发布任务、内容发布队列、内容 Agent 配置。
 * 凭证敏感字段（accessToken、refreshToken、platformData.cookies）写入前用
 * @/lib/crypto 的 encryptIfNeeded 做 AES 加密，读出后用 decryptIfNeeded 解密，
 * 绝不落明文。查询/写入失败一律抛错（写失败 AppError.serviceUnavailable，503），
 * 不返回空集冒充成功、不做本地 JSON 降级。
 */

import type { Pool } from "pg";

import { AppError } from "@/lib/api-utils";
import { decryptIfNeeded, encryptIfNeeded } from "@/lib/crypto";
import type {
  ChannelConfig,
  ContentAgentConfig,
  ContentItem,
  ContentLength,
  ContentStyle,
  GeneralizationLevel,
  PlatformAuthorization,
  PublishWindow,
} from "@/types/publish";

/** 发布任务（原各路由内联 interface 收敛至此） */
export interface PublishTask {
  id: string;
  contentId: string;
  platform: string;
  status: "pending" | "running" | "success" | "failed";
  authorizationId: string;
  content: {
    title: string;
    text: string;
    images?: string[];
    video?: string;
  };
  result?: {
    url?: string;
    error?: string;
  };
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

let poolPromise: Promise<Pool> | null = null;

/**
 * 数据归属作用域。
 * ownerId/tenantId 必须由服务端从已认证请求注入，禁止信任客户端字段；
 * 缺省表示空作用域（历史共享数据），迁移回填前保持可读。
 */
export interface PublishScope {
  ownerId?: string | null;
  tenantId?: string | null;
}

function scopeOwner(scope: PublishScope = {}): string {
  return (scope.ownerId ?? "").trim();
}

function scopeTenant(scope: PublishScope = {}): string {
  return (scope.tenantId ?? "").trim();
}

/** 获取共享 PG 连接池；DATABASE_URL 缺失时直接抛错，不静默降级 */
export async function getPublishPool(): Promise<Pool> {
  if (!poolPromise) {
    if (!(process.env.DATABASE_URL || "").trim()) {
      throw AppError.serviceUnavailable("DATABASE_URL 未配置，无法持久化发布状态");
    }
    poolPromise = import("@/lib/db/connection").then((module) => module.pool);
  }
  return poolPromise;
}

/** 测试辅助：丢弃缓存的连接池引用（不关闭真实连接池） */
export function resetPublishPoolCache(): void {
  poolPromise = null;
}

function toIso(value: unknown): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : String(value);
}

function encryptOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  return encryptIfNeeded(value);
}

function decryptOrUndefined(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const decrypted = decryptIfNeeded(value);
  return decrypted ? decrypted : undefined;
}

function encryptCookies(cookies: unknown): string | undefined {
  if (cookies === undefined || cookies === null || cookies === "") return undefined;
  return encryptIfNeeded(JSON.stringify(cookies));
}

function decryptCookies(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const decrypted = decryptIfNeeded(value);
  if (!decrypted) return value;
  try {
    return JSON.parse(decrypted);
  } catch {
    return decrypted;
  }
}

function encryptPlatformData(data: Record<string, unknown> | null | undefined): unknown {
  if (!data) return null;
  const out: Record<string, unknown> = { ...data };
  if (out.cookies !== undefined && out.cookies !== null && out.cookies !== "") {
    out.cookies = encryptCookies(out.cookies);
  }
  return out;
}

function decryptPlatformData(data: unknown): Record<string, unknown> | undefined {
  if (data === null || data === undefined) return undefined;
  if (typeof data !== "object" || Array.isArray(data)) return data as Record<string, unknown>;
  const out: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  if (out.cookies !== undefined && out.cookies !== null) {
    out.cookies = decryptCookies(out.cookies);
  }
  return out;
}

async function queryWithError<T>(action: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.serviceUnavailable(`发布数据${action}失败，存储服务不可用`, {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
}

// ============================================================
// 授权 authorizations
// ============================================================

interface AuthRow {
  id: string;
  platform: string;
  platform_name: string | null;
  account_name: string | null;
  account_id: string | null;
  avatar: string | null;
  auth_method: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: Date | null;
  error_message: string | null;
  platform_data: unknown;
  status: string | null;
  publish_count: number;
  success_count: number;
  fail_count: number;
  last_used_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function rowToAuthorization(row: AuthRow): PlatformAuthorization {
  return {
    id: row.id,
    platform: row.platform,
    platformName: row.platform_name ?? "",
    accountName: row.account_name ?? "",
    accountId: row.account_id ?? "",
    avatar: row.avatar ?? undefined,
    authMethod: (row.auth_method as PlatformAuthorization["authMethod"]) ?? "oauth",
    accessToken: decryptOrUndefined(row.access_token),
    refreshToken: decryptOrUndefined(row.refresh_token),
    tokenExpiresAt: toIso(row.token_expires_at),
    errorMessage: row.error_message ?? undefined,
    platformData: decryptPlatformData(row.platform_data),
    status: (row.status as PlatformAuthorization["status"]) ?? "active",
    lastUsedAt: toIso(row.last_used_at),
    publishCount: row.publish_count ?? 0,
    successCount: row.success_count ?? 0,
    failCount: row.fail_count ?? 0,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

const AUTH_COLUMNS =
  "id, platform, platform_name, account_name, account_id, avatar, auth_method, " +
  "access_token, refresh_token, token_expires_at, error_message, platform_data, " +
  "status, publish_count, success_count, fail_count, last_used_at, created_at, updated_at, " +
  "tenant_id, owner_id";

const AUTH_PLACEHOLDERS =
  "$1,$2,$3,$4,$5,$6,$7,$8,$9,$10::timestamptz,$11,$12::jsonb,$13,$14,$15,$16,$17::timestamptz,$18::timestamptz,$19::timestamptz,$20,$21";

function authorizationParams(a: PlatformAuthorization, scope: PublishScope = {}): unknown[] {
  const platformData = encryptPlatformData(a.platformData);
  return [
    a.id,
    a.platform,
    a.platformName ?? null,
    a.accountName ?? null,
    a.accountId ?? null,
    a.avatar ?? null,
    a.authMethod ?? null,
    encryptOrNull(a.accessToken),
    encryptOrNull(a.refreshToken),
    a.tokenExpiresAt ?? null,
    a.errorMessage ?? null,
    platformData === null ? null : JSON.stringify(platformData),
    a.status ?? "active",
    a.publishCount ?? 0,
    a.successCount ?? 0,
    a.failCount ?? 0,
    a.lastUsedAt ?? null,
    a.createdAt ?? new Date().toISOString(),
    a.updatedAt ?? new Date().toISOString(),
    scopeTenant(scope),
    scopeOwner(scope),
  ];
}

export async function getAuthorizations(scope: PublishScope = {}): Promise<PlatformAuthorization[]> {
  return queryWithError("读取授权", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<AuthRow>(
      `SELECT * FROM publish_authorizations
        WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2
        ORDER BY created_at DESC, id DESC`,
      [scopeTenant(scope), scopeOwner(scope)],
    );
    return result.rows.map(rowToAuthorization);
  });
}

export async function saveAuthorizations(
  auths: PlatformAuthorization[],
  scope: PublishScope = {},
): Promise<void> {
  await queryWithError("保存授权", async () => {
    const pool = await getPublishPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // 仅覆盖当前作用域，绝不删除其他用户/租户的授权
      await client.query(
        `DELETE FROM publish_authorizations
          WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2`,
        [scopeTenant(scope), scopeOwner(scope)],
      );
      for (const auth of auths) {
        const params = authorizationParams(auth, scope);
        await client.query(
          `INSERT INTO publish_authorizations (${AUTH_COLUMNS}) VALUES (${AUTH_PLACEHOLDERS})`,
          params,
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });
}

export async function updateAuthorizationStats(authId: string, success: boolean): Promise<void> {
  await queryWithError("更新授权统计", async () => {
    const pool = await getPublishPool();
    await pool.query(
      `UPDATE publish_authorizations
          SET publish_count = publish_count + 1,
              success_count = success_count + CASE WHEN $2::boolean THEN 1 ELSE 0 END,
              fail_count = fail_count + CASE WHEN $2::boolean THEN 0 ELSE 1 END,
              last_used_at = now(),
              updated_at = now()
        WHERE id = $1`,
      [authId, success],
    );
  });
}

// ============================================================
// 发布任务 publish_tasks
// ============================================================

interface TaskRow {
  id: string;
  content_id: string | null;
  platform: string;
  status: string;
  authorization_id: string | null;
  content: unknown;
  result: unknown;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

function rowToTask(row: TaskRow): PublishTask {
  const content = (row.content ?? {}) as PublishTask["content"];
  return {
    id: row.id,
    contentId: row.content_id ?? "",
    platform: row.platform,
    status: row.status as PublishTask["status"],
    authorizationId: row.authorization_id ?? "",
    content: {
      title: content.title ?? "",
      text: content.text ?? "",
      images: content.images,
      video: content.video,
    },
    ...(row.result !== null && row.result !== undefined
      ? { result: row.result as PublishTask["result"] }
      : {}),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
    ...(toIso(row.completed_at) ? { completedAt: toIso(row.completed_at) } : {}),
  };
}

const TASK_COLUMNS =
  "id, content_id, platform, status, authorization_id, content, result, created_at, updated_at, completed_at, " +
  "tenant_id, owner_id";

const TASK_PLACEHOLDERS =
  "$1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::timestamptz,$9::timestamptz,$10::timestamptz,$11,$12";

function taskParams(t: PublishTask, scope: PublishScope = {}): unknown[] {
  return [
    t.id,
    t.contentId ?? null,
    t.platform,
    t.status,
    t.authorizationId ?? null,
    t.content === undefined || t.content === null ? null : JSON.stringify(t.content),
    t.result === undefined || t.result === null ? null : JSON.stringify(t.result),
    t.createdAt ?? new Date().toISOString(),
    t.updatedAt ?? new Date().toISOString(),
    t.completedAt ?? null,
    scopeTenant(scope),
    scopeOwner(scope),
  ];
}

export async function getPublishTasks(scope: PublishScope = {}): Promise<PublishTask[]> {
  return queryWithError("读取任务", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<TaskRow>(
      `SELECT * FROM publish_tasks
        WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2
        ORDER BY created_at DESC, id DESC`,
      [scopeTenant(scope), scopeOwner(scope)],
    );
    return result.rows.map(rowToTask);
  });
}

/**
 * 内部回调专用：按 taskId 全局读取任务。
 * 仅用于已通过 OpenClaw webhook 鉴权的发布回调（无用户会话），不用于用户读接口。
 */
export async function getPublishTaskByIdAnyScope(taskId: string): Promise<PublishTask | null> {
  return queryWithError("读取任务", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<TaskRow>(
      "SELECT * FROM publish_tasks WHERE id = $1 LIMIT 1",
      [taskId],
    );
    return result.rows[0] ? rowToTask(result.rows[0]) : null;
  });
}

/** 内部回调专用：按 taskId 全局更新状态与结果，返回更新后的任务。 */
export async function updatePublishTaskStatusAnyScope(
  taskId: string,
  patch: { status: string; result?: unknown; completedAt?: string | null },
): Promise<PublishTask | null> {
  return queryWithError("更新任务", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<TaskRow>(
      `UPDATE publish_tasks SET
         status = $2,
         result = COALESCE($3::jsonb, result),
         completed_at = COALESCE($4::timestamptz, completed_at),
         updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        taskId,
        patch.status,
        patch.result === undefined || patch.result === null ? null : JSON.stringify(patch.result),
        patch.completedAt ?? null,
      ],
    );
    return result.rows[0] ? rowToTask(result.rows[0]) : null;
  });
}

export async function savePublishTasks(
  tasks: PublishTask[],
  scope: PublishScope = {},
): Promise<void> {
  await queryWithError("保存任务", async () => {
    const pool = await getPublishPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `DELETE FROM publish_tasks
          WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2`,
        [scopeTenant(scope), scopeOwner(scope)],
      );
      for (const task of tasks) {
        const params = taskParams(task, scope);
        await client.query(
          `INSERT INTO publish_tasks (${TASK_COLUMNS}) VALUES (${TASK_PLACEHOLDERS})`,
          params,
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });
}

// ============================================================
// 内容队列 publish_content_queue
// ============================================================

interface ContentRow {
  id: string;
  config_id: string | null;
  title: string | null;
  content: string | null;
  tags: unknown;
  style: string | null;
  length: string | null;
  channels: unknown;
  data_source_type: string | null;
  data_source_id: string | null;
  status: string | null;
  quality_score: number | null;
  scheduled_at: Date | null;
  published_at: Date | null;
  error: string | null;
  created_at: Date;
  updated_at: Date;
}

function rowToContent(row: ContentRow): ContentItem {
  const item: ContentItem = {
    id: row.id,
    configId: row.config_id ?? "",
    title: row.title ?? "",
    content: row.content ?? "",
    tags: (row.tags ?? []) as string[],
    style: (row.style ?? "professional") as ContentStyle,
    length: (row.length ?? "medium") as ContentLength,
    channels: (row.channels ?? []) as string[],
    status: (row.status ?? "pending") as ContentItem["status"],
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
  if (row.data_source_type) item.dataSourceType = row.data_source_type;
  if (row.data_source_id) item.dataSourceId = row.data_source_id;
  if (row.quality_score !== null && row.quality_score !== undefined) item.qualityScore = row.quality_score;
  const scheduledAt = toIso(row.scheduled_at);
  if (scheduledAt) item.scheduledAt = scheduledAt;
  const publishedAt = toIso(row.published_at);
  if (publishedAt) item.publishedAt = publishedAt;
  return item;
}

const CONTENT_COLUMNS =
  "id, config_id, title, content, tags, style, length, channels, data_source_type, data_source_id, " +
  "status, quality_score, scheduled_at, published_at, error, created_at, updated_at, tenant_id, owner_id";

const CONTENT_PLACEHOLDERS =
  "$1,$2,$3,$4,$5::jsonb,$6,$7,$8::jsonb,$9,$10,$11,$12,$13::timestamptz,$14::timestamptz,$15,$16::timestamptz,$17::timestamptz,$18,$19";

function contentParams(item: ContentItem, scope: PublishScope = {}): unknown[] {
  const extra = item as ContentItem & { error?: string };
  return [
    item.id,
    item.configId ?? null,
    item.title ?? null,
    item.content ?? null,
    item.tags === undefined || item.tags === null ? null : JSON.stringify(item.tags),
    item.style ?? null,
    item.length ?? null,
    item.channels === undefined || item.channels === null ? null : JSON.stringify(item.channels),
    item.dataSourceType ?? null,
    item.dataSourceId ?? null,
    item.status ?? null,
    item.qualityScore ?? null,
    item.scheduledAt ?? null,
    item.publishedAt ?? null,
    extra.error ?? null,
    item.createdAt ?? new Date().toISOString(),
    item.updatedAt ?? new Date().toISOString(),
    scopeTenant(scope),
    scopeOwner(scope),
  ];
}

export async function getContentQueue(scope: PublishScope = {}): Promise<ContentItem[]> {
  return queryWithError("读取内容队列", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<ContentRow>(
      `SELECT * FROM publish_content_queue
        WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2
        ORDER BY created_at DESC, id DESC`,
      [scopeTenant(scope), scopeOwner(scope)],
    );
    return result.rows.map(rowToContent);
  });
}

export async function saveContentQueue(
  contents: ContentItem[],
  scope: PublishScope = {},
): Promise<void> {
  await queryWithError("保存内容队列", async () => {
    const pool = await getPublishPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `DELETE FROM publish_content_queue
          WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2`,
        [scopeTenant(scope), scopeOwner(scope)],
      );
      for (const item of contents) {
        const params = contentParams(item, scope);
        await client.query(
          `INSERT INTO publish_content_queue (${CONTENT_COLUMNS}) VALUES (${CONTENT_PLACEHOLDERS})`,
          params,
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });
}

// ============================================================
// 配置 publish_agent_config
// ============================================================

interface ConfigRow {
  id: string;
  name: string | null;
  daily_limit: number | null;
  content_style: string | null;
  content_length: string | null;
  generalization: string | null;
  target_audience: unknown;
  keywords: unknown;
  publish_windows: unknown;
  channels: unknown;
  review_mode: string | null;
  is_active: boolean | null;
  last_run_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function rowToConfig(row: ConfigRow): ContentAgentConfig {
  return {
    id: row.id,
    name: row.name ?? "",
    dailyLimit: row.daily_limit ?? 10,
    contentStyle: (row.content_style ?? "professional") as ContentStyle,
    contentLength: (row.content_length ?? "medium") as ContentLength,
    generalization: (row.generalization ?? "balanced") as GeneralizationLevel,
    targetAudience: (row.target_audience ?? []) as string[],
    keywords: (row.keywords ?? []) as string[],
    publishWindows: (row.publish_windows ?? []) as PublishWindow[],
    channels: (row.channels ?? []) as ChannelConfig[],
    reviewMode: (row.review_mode ?? "hybrid") as ContentAgentConfig["reviewMode"],
    isActive: row.is_active ?? false,
    lastRunAt: toIso(row.last_run_at),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

export async function getConfig(scope: PublishScope = {}): Promise<ContentAgentConfig | null> {
  return queryWithError("读取配置", async () => {
    const pool = await getPublishPool();
    const result = await pool.query<ConfigRow>(
      `SELECT * FROM publish_agent_config
        WHERE COALESCE(tenant_id, '') = $1 AND COALESCE(owner_id, '') = $2
        LIMIT 1`,
      [scopeTenant(scope), scopeOwner(scope)],
    );
    return result.rows[0] ? rowToConfig(result.rows[0]) : null;
  });
}

export async function saveConfig(
  config: ContentAgentConfig,
  scope: PublishScope = {},
): Promise<void> {
  await queryWithError("保存配置", async () => {
    const pool = await getPublishPool();
    await pool.query(
      `INSERT INTO publish_agent_config (
         id, name, daily_limit, content_style, content_length, generalization,
         target_audience, keywords, publish_windows, channels, review_mode, is_active,
         last_run_at, created_at, updated_at, tenant_id, owner_id
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12, $13, $14, $15, $16, $17
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         daily_limit = EXCLUDED.daily_limit,
         content_style = EXCLUDED.content_style,
         content_length = EXCLUDED.content_length,
         generalization = EXCLUDED.generalization,
         target_audience = EXCLUDED.target_audience,
         keywords = EXCLUDED.keywords,
         publish_windows = EXCLUDED.publish_windows,
         channels = EXCLUDED.channels,
         review_mode = EXCLUDED.review_mode,
         is_active = EXCLUDED.is_active,
         last_run_at = EXCLUDED.last_run_at,
         tenant_id = EXCLUDED.tenant_id,
         owner_id = EXCLUDED.owner_id,
         updated_at = EXCLUDED.updated_at`,
      [
        config.id,
        config.name ?? null,
        config.dailyLimit ?? null,
        config.contentStyle ?? null,
        config.contentLength ?? null,
        config.generalization ?? null,
        JSON.stringify(config.targetAudience ?? []),
        JSON.stringify(config.keywords ?? []),
        JSON.stringify(config.publishWindows ?? []),
        JSON.stringify(config.channels ?? []),
        config.reviewMode ?? null,
        config.isActive ?? false,
        config.lastRunAt ?? null,
        config.createdAt ?? new Date().toISOString(),
        config.updatedAt ?? new Date().toISOString(),
        scopeTenant(scope),
        scopeOwner(scope),
      ],
    );
  });
}
