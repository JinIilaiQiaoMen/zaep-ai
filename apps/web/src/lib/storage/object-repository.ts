/**
 * storage_objects 仓库
 *
 * 负责持久化 S3 对象元数据（bucket/key、原名、类型、大小、SHA-256、状态、业务引用）。
 * 设计要点：
 *  - 同一 (bucket, key) 幂等 upsert，不产生重复记录；
 *  - 删除采用 pending_delete / deleted tombstone，物理记录永远保留，便于对账；
 *  - 任何数据库错误直接抛出，不静默吞掉；
 *  - 业务引用在 API 层拆分为 refType/refId，落库到 storage_objects.business_ref，
 *    以「refType:refId」编码（表结构只提供 business_ref 单列）。
 */

import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { pool as sharedPool } from "../db/connection";

/** storage_objects.status 允许值 */
export type StorageObjectStatus = "pending" | "active" | "pending_delete" | "deleted";

export interface StorageObjectRecord {
  id: string;
  bucket: string;
  key: string;
  originalName: string | null;
  contentType: string | null;
  size: number | null;
  sha256: string | null;
  status: StorageObjectStatus;
  businessRef: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertStorageObjectInput {
  id?: string;
  bucket: string;
  key: string;
  originalName?: string | null;
  contentType?: string | null;
  size?: number | null;
  sha256?: string | null;
  status?: StorageObjectStatus;
  /** 业务引用类型（如 document / knowledge-base / report） */
  refType?: string | null;
  /** 业务引用 ID */
  refId?: string | null;
  /** 已编码好的业务引用，优先级高于 refType/refId */
  businessRef?: string | null;
}

/** storage_objects 记录不存在（用于 tombstone 状态流转） */
export class StorageObjectRecordMissingError extends Error {
  constructor(bucket: string, key: string) {
    super("storage_objects 记录不存在：" + bucket + "/" + key);
    this.name = "StorageObjectRecordMissingError";
  }
}

/** 把 refType/refId 编码为 storage_objects.business_ref（两者必须同时提供） */
export function formatBusinessRef(
  refType?: string | null,
  refId?: string | null,
): string | null {
  const type = (refType ?? "").trim();
  const id = (refId ?? "").trim();
  if (!type && !id) return null;
  if (!type || !id) {
    throw new Error("业务引用必须同时提供 refType 与 refId");
  }
  return type + ":" + id;
}

/** 解析 storage_objects.business_ref，格式非法时返回 null */
export function parseBusinessRef(
  businessRef?: string | null,
): { refType: string; refId: string } | null {
  if (!businessRef) return null;
  const index = businessRef.indexOf(":");
  if (index <= 0 || index === businessRef.length - 1) return null;
  return { refType: businessRef.slice(0, index), refId: businessRef.slice(index + 1) };
}

const RETURNING_COLUMNS =
  "id, bucket, key, original_name, content_type, size, sha256, status, business_ref, created_at, updated_at";

function rowToRecord(row: Record<string, unknown>): StorageObjectRecord {
  return {
    id: String(row.id),
    bucket: String(row.bucket),
    key: String(row.key),
    originalName: (row.original_name as string | null) ?? null,
    contentType: (row.content_type as string | null) ?? null,
    size: row.size === null || row.size === undefined ? null : Number(row.size),
    sha256: (row.sha256 as string | null) ?? null,
    status: row.status as StorageObjectStatus,
    businessRef: (row.business_ref as string | null) ?? null,
    createdAt: row.created_at as Date,
    updatedAt: row.updated_at as Date,
  };
}

export class StorageObjectRepository {
  constructor(private readonly pool: Pool) {}

  /** 按 (bucket, key) 幂等写入；已存在时更新元数据并保留记录 id */
  async upsert(input: UpsertStorageObjectInput): Promise<StorageObjectRecord> {
    const id = input.id ?? randomUUID();
    const businessRef =
      input.businessRef !== undefined && input.businessRef !== null
        ? input.businessRef
        : formatBusinessRef(input.refType, input.refId);
    const result = await this.pool.query(
      "INSERT INTO storage_objects " +
        "(id, bucket, key, original_name, content_type, size, sha256, status, business_ref, created_at, updated_at) " +
        "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now()) " +
        "ON CONFLICT (bucket, key) DO UPDATE SET " +
        "original_name = COALESCE(EXCLUDED.original_name, storage_objects.original_name), " +
        "content_type = COALESCE(EXCLUDED.content_type, storage_objects.content_type), " +
        "size = EXCLUDED.size, " +
        "sha256 = COALESCE(EXCLUDED.sha256, storage_objects.sha256), " +
        "status = EXCLUDED.status, " +
        "business_ref = COALESCE(EXCLUDED.business_ref, storage_objects.business_ref), " +
        "updated_at = now() " +
        "RETURNING " +
        RETURNING_COLUMNS,
      [
        id,
        input.bucket,
        input.key,
        input.originalName ?? null,
        input.contentType ?? null,
        input.size ?? null,
        input.sha256 ?? null,
        input.status ?? "pending",
        businessRef,
      ],
    );
    return rowToRecord(result.rows[0] as Record<string, unknown>);
  }

  async getByKey(bucket: string, key: string): Promise<StorageObjectRecord | null> {
    const result = await this.pool.query(
      "SELECT " + RETURNING_COLUMNS + " FROM storage_objects WHERE bucket = $1 AND key = $2",
      [bucket, key],
    );
    return result.rowCount ? rowToRecord(result.rows[0] as Record<string, unknown>) : null;
  }

  async getById(id: string): Promise<StorageObjectRecord | null> {
    const result = await this.pool.query(
      "SELECT " + RETURNING_COLUMNS + " FROM storage_objects WHERE id = $1",
      [id],
    );
    return result.rowCount ? rowToRecord(result.rows[0] as Record<string, unknown>) : null;
  }

  /** 按业务引用查询（refType/refId 编码为 business_ref） */
  async findByBusinessRef(refType: string, refId: string): Promise<StorageObjectRecord[]> {
    const businessRef = formatBusinessRef(refType, refId);
    if (!businessRef) return [];
    const result = await this.pool.query(
      "SELECT " +
        RETURNING_COLUMNS +
        " FROM storage_objects WHERE business_ref = $1 ORDER BY created_at ASC",
      [businessRef],
    );
    return result.rows.map((row) => rowToRecord(row as Record<string, unknown>));
  }

  /** 更新状态；记录不存在时抛错（避免 tombstone 静默丢失） */
  async setStatus(
    bucket: string,
    key: string,
    status: StorageObjectStatus,
  ): Promise<StorageObjectRecord> {
    const result = await this.pool.query(
      "UPDATE storage_objects SET status = $3, updated_at = now() " +
        "WHERE bucket = $1 AND key = $2 RETURNING " +
        RETURNING_COLUMNS,
      [bucket, key, status],
    );
    if (!result.rowCount) {
      throw new StorageObjectRecordMissingError(bucket, key);
    }
    return rowToRecord(result.rows[0] as Record<string, unknown>);
  }

  /** 标记为待删除（业务侧先墓碑，再由清理任务物理删除） */
  async markPendingDelete(bucket: string, key: string): Promise<StorageObjectRecord> {
    return this.setStatus(bucket, key, "pending_delete");
  }

  /** 标记为已删除（物理对象已删除，记录保留用于对账） */
  async markDeleted(bucket: string, key: string): Promise<StorageObjectRecord> {
    return this.setStatus(bucket, key, "deleted");
  }
}

/**
 * 基于共享连接池创建默认仓库。
 * 未配置 DATABASE_URL 时返回 undefined（例如纯对象存储场景 / 单元测试），
 * 避免在未配置数据库时创建无意义的连接。
 */
export function createDefaultStorageObjectRepository(): StorageObjectRepository | undefined {
  if (!process.env.DATABASE_URL) return undefined;
  return new StorageObjectRepository(sharedPool);
}
