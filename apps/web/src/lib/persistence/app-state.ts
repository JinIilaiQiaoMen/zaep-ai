/**
 * app_state_records 白名单仓库
 *
 * 用途：只承载「低频、非交易、非安全」的配置类状态（UI 偏好、AI 模型配置、
 * 数据源配置、MCP 服务配置等），以 PostgreSQL app_state_records 表为唯一权威存储。
 *
 * 安全边界（硬约束）：
 * - 只允许显式白名单内的 collection，其他一律抛错；
 * - 身份/权限/凭证/库存/订单/财务/幂等/审批类状态禁止写入；
 * - 每条记录带 sha256 校验和（payload 被篡改时读取失败）；
 * - 乐观锁：expectedVersion 与库内 version 不一致时抛冲突，不覆盖新版本。
 */

import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { withTransaction } from "@/lib/db/connection";
import { appStateRecords } from "@/storage/database/shared/persistence-schema";

/** 允许使用 app_state_records 的 collection 白名单（新增集合必须显式登记） */
export const APP_STATE_COLLECTIONS = {
  UI_PREFERENCES: "ui.preferences",
  AI_MODEL_CONFIGS: "ai.model.configs",
  DATASOURCE_CONFIGS: "datasource.configs",
  MCP_SERVER_CONFIGS: "mcp.server.configs",
  SCHEDULER_PREFERENCES: "scheduler.preferences",
  BILLING_BILLS: "billing.bills",
  BILLING_SUBSCRIPTIONS: "billing.subscriptions",
  DASHBOARD_ACTIVITIES: "dashboard.activities",
  SUPPORT_TICKETS: "support.tickets",
  CONVERSATIONS_FEEDBACK: "conversations.feedback",
} as const;

export type AppStateCollection = (typeof APP_STATE_COLLECTIONS)[keyof typeof APP_STATE_COLLECTIONS];

/** 禁止集合的识别规则：用于给出「为什么被拒绝」的明确原因 */
const FORBIDDEN_COLLECTION_RULES: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /(user|identity|account|auth|session|credential|secret|token)/i, reason: "身份/凭证" },
  { pattern: /(permission|role|rbac|acl)/i, reason: "权限" },
  { pattern: /(inventory|stock|warehouse)/i, reason: "库存" },
  { pattern: /(order|trade|purchase|sales)/i, reason: "交易" },
  { pattern: /(finance|ledger|settlement|profit)/i, reason: "财务" },
  { pattern: /idempoten/i, reason: "幂等" },
  { pattern: /approval/i, reason: "审批" },
];

/** collection 不在白名单内（或命中禁止状态类型）时抛出 */
export class AppStateCollectionNotAllowedError extends Error {
  readonly collection: string;

  constructor(collection: string, reason: string) {
    super(`collection "${collection}" 被拒绝：${reason}，app_state_records 白名单仅允许低频非安全配置状态`);
    this.name = "AppStateCollectionNotAllowedError";
    this.collection = collection;
  }
}

/** 乐观锁版本冲突 */
export class AppStateVersionConflictError extends Error {
  readonly collection: string;
  readonly recordId: string;
  readonly expectedVersion: number;
  readonly actualVersion: number;

  constructor(collection: string, recordId: string, expectedVersion: number, actualVersion: number) {
    super(
      `app_state_records 乐观锁冲突：collection=${collection} record=${recordId} ` +
        `期望版本=${expectedVersion} 实际版本=${actualVersion}`,
    );
    this.name = "AppStateVersionConflictError";
    this.collection = collection;
    this.recordId = recordId;
    this.expectedVersion = expectedVersion;
    this.actualVersion = actualVersion;
  }
}

/** 记录级校验和不匹配（payload 被绕过仓库直接改写） */
export class AppStateChecksumError extends Error {
  readonly collection: string;
  readonly recordId: string;

  constructor(collection: string, recordId: string) {
    super(`app_state_records 校验和不匹配：collection=${collection} record=${recordId}，payload 可能已被篡改`);
    this.name = "AppStateChecksumError";
    this.collection = collection;
    this.recordId = recordId;
  }
}

export interface AppStateRecord<T = unknown> {
  collection: string;
  recordId: string;
  payload: T;
  version: number;
  checksum: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PutAppStateOptions {
  /** 期望的当前版本；记录不存在时传 0。省略则按调用方最后一次写入覆盖（仍递增版本）。 */
  expectedVersion?: number;
}

export interface DeleteAppStateOptions {
  expectedVersion?: number;
}

export interface ListAppStateOptions {
  limit?: number;
}

interface AppStateEnvelope<T> {
  sha256: string;
  data: T;
}

/** 稳定序列化：对象键排序，保证同语义 payload 得到同一 checksum */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => JSON.stringify(key) + ":" + canonicalJson(record[key]));
    return "{" + entries.join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
}

/** 计算 payload 的 sha256 校验和（十六进制） */
export function computeAppStateChecksum(payload: unknown): string {
  return createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex");
}

function assertCollectionAllowed(collection: string): void {
  const allowed = Object.values(APP_STATE_COLLECTIONS) as string[];
  if (allowed.includes(collection)) return;

  const forbidden = FORBIDDEN_COLLECTION_RULES.find((rule) => rule.pattern.test(collection));
  if (forbidden) {
    throw new AppStateCollectionNotAllowedError(collection, `该集合属于${forbidden.reason}状态，禁止放入 app_state_records`);
  }
  throw new AppStateCollectionNotAllowedError(collection, "不在显式白名单内");
}

function assertRecordId(recordId: string): void {
  if (!recordId || recordId.length > 256) {
    throw new Error("app_state_records 的 recordId 不能为空且长度不得超过 256");
  }
}

/** pg 原始查询返回的 snake_case 行 */
interface RawSqlRow {
  collection: string;
  record_id: string;
  payload: unknown;
  version: number;
  created_at: Date;
  updated_at: Date;
}

interface RowShape {
  collection: string;
  recordId: string;
  payload: unknown;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

function rowToRecord<T>(row: RowShape, verifyChecksum: boolean): AppStateRecord<T> {
  const envelope = row.payload as AppStateEnvelope<T>;
  if (!envelope || typeof envelope !== "object" || typeof envelope.sha256 !== "string" || !("data" in envelope)) {
    throw new AppStateChecksumError(row.collection, row.recordId);
  }
  if (verifyChecksum && computeAppStateChecksum(envelope.data) !== envelope.sha256) {
    throw new AppStateChecksumError(row.collection, row.recordId);
  }
  return {
    collection: row.collection,
    recordId: row.recordId,
    payload: envelope.data,
    version: row.version,
    checksum: envelope.sha256,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function sqlRowToShape(row: RawSqlRow): RowShape {
  return {
    collection: row.collection,
    recordId: row.record_id,
    payload: row.payload,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 读取单条记录；不存在返回 null。checksum 不匹配时抛 AppStateChecksumError。 */
export async function getAppState<T = unknown>(
  collection: AppStateCollection | string,
  recordId: string,
  options: { verifyChecksum?: boolean } = {},
): Promise<AppStateRecord<T> | null> {
  assertCollectionAllowed(collection);
  assertRecordId(recordId);

  const rows = await db
    .select()
    .from(appStateRecords)
    .where(and(eq(appStateRecords.collection, collection), eq(appStateRecords.recordId, recordId)))
    .limit(1);

  if (rows.length === 0) return null;
  return rowToRecord<T>(rows[0] as unknown as RowShape, options.verifyChecksum !== false);
}

/** 列出某个 collection 下的所有记录（按 recordId 升序），逐条校验 checksum。 */
export async function listAppState<T = unknown>(
  collection: AppStateCollection | string,
  options: ListAppStateOptions = {},
): Promise<AppStateRecord<T>[]> {
  assertCollectionAllowed(collection);
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 1000);

  const rows = await db
    .select()
    .from(appStateRecords)
    .where(eq(appStateRecords.collection, collection))
    .orderBy(asc(appStateRecords.recordId))
    .limit(limit);

  return rows.map((row) => rowToRecord<T>(row as unknown as RowShape, true));
}

/** 写入（不存在则新增，存在则按乐观锁更新并递增 version） */
export async function putAppState<T = unknown>(
  collection: AppStateCollection | string,
  recordId: string,
  payload: T,
  options: PutAppStateOptions = {},
): Promise<AppStateRecord<T>> {
  assertCollectionAllowed(collection);
  assertRecordId(recordId);
  if (payload === undefined) {
    throw new Error("app_state_records 的 payload 不能为 undefined");
  }

  const checksum = computeAppStateChecksum(payload);
  const envelope: AppStateEnvelope<T> = { sha256: checksum, data: payload };

  const row = await withTransaction<RawSqlRow>(async (client) => {
    const existing = await client.query<{ version: number }>(
      "SELECT version FROM app_state_records WHERE collection = $1 AND record_id = $2 FOR UPDATE",
      [collection, recordId],
    );

    if (existing.rowCount === 0) {
      if (options.expectedVersion !== undefined && options.expectedVersion !== 0) {
        throw new AppStateVersionConflictError(collection, recordId, options.expectedVersion, 0);
      }
      const inserted = await client.query<RawSqlRow>(
        "INSERT INTO app_state_records (collection, record_id, payload, version) " +
          "VALUES ($1, $2, $3::jsonb, 1) " +
          "RETURNING collection, record_id, payload, version, created_at, updated_at",
        [collection, recordId, JSON.stringify(envelope)],
      );
      return inserted.rows[0];
    }

    const currentVersion = existing.rows[0].version;
    if (options.expectedVersion !== undefined && options.expectedVersion !== currentVersion) {
      throw new AppStateVersionConflictError(collection, recordId, options.expectedVersion, currentVersion);
    }

    const updated = await client.query<RawSqlRow>(
      "UPDATE app_state_records SET payload = $3::jsonb, version = version + 1, updated_at = now() " +
        "WHERE collection = $1 AND record_id = $2 " +
        "RETURNING collection, record_id, payload, version, created_at, updated_at",
      [collection, recordId, JSON.stringify(envelope)],
    );
    return updated.rows[0];
  });

  return rowToRecord<T>(sqlRowToShape(row), false);
}

/** 删除记录；不存在返回 false，version 冲突抛错 */
export async function deleteAppState(
  collection: AppStateCollection | string,
  recordId: string,
  options: DeleteAppStateOptions = {},
): Promise<boolean> {
  assertCollectionAllowed(collection);
  assertRecordId(recordId);

  return await withTransaction<boolean>(async (client) => {
    const existing = await client.query<{ version: number }>(
      "SELECT version FROM app_state_records WHERE collection = $1 AND record_id = $2 FOR UPDATE",
      [collection, recordId],
    );
    if (existing.rowCount === 0) return false;

    const currentVersion = existing.rows[0].version;
    if (options.expectedVersion !== undefined && options.expectedVersion !== currentVersion) {
      throw new AppStateVersionConflictError(collection, recordId, options.expectedVersion, currentVersion);
    }

    const deleted = await client.query(
      "DELETE FROM app_state_records WHERE collection = $1 AND record_id = $2",
      [collection, recordId],
    );
    return (deleted.rowCount ?? 0) > 0;
  });
}
