/**
 * RPA 平台凭证存储（PostgreSQL 专用表 rpa_credentials）
 *
 * 安全约束（来自迁移 0004_rpa_credentials.sql）：
 *  - cookies / storageState 只允许以 AES-256-GCM 密文落库（@/lib/crypto），禁止明文与弱 base64；
 *  - 不再写入外部工作区 JSON 文件（原 browser-profiles/*-cookies.json）；
 *  - 同一 (tenant, owner, platform, profile, kind) 只保留一条，重复保存更新并递增 version；
 *  - 读取不存在返回 null；查询或解密失败必须抛错，不得返回空数组冒充「未登录」。
 */

import { createHash } from "node:crypto";

import { AppError } from "@/lib/api-utils";
import { decrypt, encrypt, isEncrypted } from "@/lib/crypto";

export type RpaCredentialKind = "cookies" | "storage_state";

export interface RpaCredentialScope {
  /** 组织/租户，缺省为空作用域 */
  tenantId?: string | null;
  /** 登录用户，缺省为空作用域 */
  ownerId?: string | null;
  platform: string;
  profileName: string;
  kind?: RpaCredentialKind;
}

function normalize(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function getPool() {
  const { pool } = await import("@/lib/db/connection");
  return pool;
}

function wrapError(action: string, error: unknown): AppError {
  if (error instanceof AppError) return error;
  return AppError.serviceUnavailable(`RPA 凭证${action}失败，存储服务不可用`, {
    cause: error instanceof Error ? error.message : String(error),
  });
}

/**
 * 保存（或更新）凭证。
 * payload 落库前强制加密；sha256 基于明文 JSON，用于完整性核对与审计。
 */
export async function saveRpaCredential(
  scope: RpaCredentialScope,
  payload: unknown,
): Promise<void> {
  const kind: RpaCredentialKind = scope.kind ?? "cookies";
  const plaintext = JSON.stringify(payload ?? []);
  try {
    const pool = await getPool();
    await pool.query(
      `INSERT INTO rpa_credentials
         (id, tenant_id, owner_id, platform, profile_name, kind, payload, payload_sha256, version)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1)
       ON CONFLICT (COALESCE(tenant_id, ''), COALESCE(owner_id, ''), platform, profile_name, kind)
       DO UPDATE SET
         payload = EXCLUDED.payload,
         payload_sha256 = EXCLUDED.payload_sha256,
         version = rpa_credentials.version + 1,
         updated_at = now()`,
      [
        `rpa_cred_${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
        normalize(scope.tenantId),
        normalize(scope.ownerId),
        scope.platform,
        scope.profileName,
        kind,
        encrypt(plaintext),
        sha256Hex(plaintext),
      ],
    );
  } catch (error) {
    throw wrapError("写入", error);
  }
}

/**
 * 读取凭证：不存在返回 null；密文损坏或解密失败抛错（不降级为空凭证）。
 */
export async function loadRpaCredential(scope: RpaCredentialScope): Promise<unknown[] | null> {
  const kind: RpaCredentialKind = scope.kind ?? "cookies";
  let rows: Array<{ payload: string }>;
  try {
    const pool = await getPool();
    const result = await pool.query<{ payload: string }>(
      `SELECT payload FROM rpa_credentials
        WHERE COALESCE(tenant_id, '') = $1
          AND COALESCE(owner_id, '') = $2
          AND platform = $3
          AND profile_name = $4
          AND kind = $5`,
      [
        normalize(scope.tenantId) ?? "",
        normalize(scope.ownerId) ?? "",
        scope.platform,
        scope.profileName,
        kind,
      ],
    );
    rows = result.rows;
  } catch (error) {
    throw wrapError("读取", error);
  }

  if (rows.length === 0) return null;

  const payload = rows[0].payload;
  if (!isEncrypted(payload)) {
    throw AppError.serviceUnavailable("RPA 凭证数据损坏：payload 不是加密格式");
  }
  let plaintext: string;
  try {
    plaintext = decrypt(payload);
  } catch (error) {
    throw wrapError("解密", error);
  }
  try {
    const parsed = JSON.parse(plaintext);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (error) {
    throw wrapError("解析", error);
  }
}

/** 删除凭证（幂等：不存在也视为成功）。 */
export async function deleteRpaCredential(scope: RpaCredentialScope): Promise<void> {
  const kind: RpaCredentialKind = scope.kind ?? "cookies";
  try {
    const pool = await getPool();
    await pool.query(
      `DELETE FROM rpa_credentials
        WHERE COALESCE(tenant_id, '') = $1
          AND COALESCE(owner_id, '') = $2
          AND platform = $3
          AND profile_name = $4
          AND kind = $5`,
      [
        normalize(scope.tenantId) ?? "",
        normalize(scope.ownerId) ?? "",
        scope.platform,
        scope.profileName,
        kind,
      ],
    );
  } catch (error) {
    throw wrapError("删除", error);
  }
}
