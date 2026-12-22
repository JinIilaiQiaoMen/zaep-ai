/**
 * 交付层授权校验与降级（《ZAEP ERP 化技术方案》2.4 交付层）
 *
 * 目标：私有化交付时，核心模块经云端/离线许可校验；缺失或失效即降级为**只读**，
 * 而不是直接不可用——保证客户业务不中断，同时约束增值能力。
 *
 * 兼容性设计（重要）：
 *   默认 ZAEP_LICENSE_ENFORCEMENT=lenient（宽松）。
 *   未配置任何授权时视为「开源/开发构建」，功能全开，行为与升级前完全一致。
 *   只有显式设为 strict 才启用「缺失即只读」，避免升级即锁死存量部署。
 *
 * 令牌格式：zaep1.<base64url(payload)>.<base64url(hmacSHA256(payload, secret))>
 * 密钥只走环境变量 ZAEP_LICENSE_SECRET，不落库、不进配置仓库。
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createLogger } from "@/lib/logger";
import { LicensingError } from "./server-only";

const logger = createLogger("licensing");

export type LicenseMode = "full" | "readonly";
export type LicenseEnforcement = "strict" | "lenient";
export type LicenseSource = "env" | "file" | "none";

export interface LicensePayload {
  licensee: string;
  plan: "community" | "commercial" | "enterprise";
  /** 授权能力清单；["*"] 表示全量 */
  features: string[];
  issuedAt: string;
  expiresAt?: string;
}

export interface LicenseInfo {
  mode: LicenseMode;
  enforcement: LicenseEnforcement;
  source: LicenseSource;
  payload: LicensePayload | null;
  /** 判定原因，便于排障与前端提示 */
  reason: string;
  checkedAt: string;
}

const TOKEN_PREFIX = "zaep1";
const CACHE_TTL_MS = 60_000;

/** 授权文件位置；ZAEP_LICENSE_FILE 可覆盖（测试与多实例部署用） */
function licenseFilePath(): string {
  return process.env.ZAEP_LICENSE_FILE?.trim() || path.join(process.cwd(), "data", "license.json");
}

let cache: { info: LicenseInfo; at: number } | null = null;

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function hmac(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

/** 签发令牌（测试与内部发证工具使用；生产由授权服务签发） */
export function createLicenseToken(payload: LicensePayload, secret: string): string {
  const payloadB64 = base64url(JSON.stringify(payload));
  return `${TOKEN_PREFIX}.${payloadB64}.${hmac(payloadB64, secret)}`;
}

/**
 * 校验令牌。签名不符、格式错误一律返回 null。
 * 使用 timingSafeEqual 做等长比较，避免签名被逐字节试探。
 */
export function verifyLicenseToken(token: string, secret: string): LicensePayload | null {
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null;

  const [, payloadB64, signature] = parts;
  const expected = hmac(payloadB64, secret);

  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8")) as LicensePayload;
    if (!parsed || typeof parsed.licensee !== "string" || !Array.isArray(parsed.features)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getEnforcement(): LicenseEnforcement {
  return process.env.ZAEP_LICENSE_ENFORCEMENT === "strict" ? "strict" : "lenient";
}

function readRawToken(): { token: string | null; source: LicenseSource } {
  const fromEnv = process.env.ZAEP_LICENSE_KEY?.trim();
  if (fromEnv) return { token: fromEnv, source: "env" };

  try {
    const file = licenseFilePath();
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf-8")) as { token?: string };
      if (raw?.token?.trim()) return { token: raw.token.trim(), source: "file" };
    }
  } catch (error) {
    logger.warn("授权文件解析失败，按未授权处理", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return { token: null, source: "none" };
}

function build(mode: LicenseMode, reason: string, source: LicenseSource, payload: LicensePayload | null): LicenseInfo {
  return {
    mode,
    enforcement: getEnforcement(),
    source,
    payload,
    reason,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * 解析当前授权状态。结果缓存 60s，避免每个请求都读盘。
 * 授权变更后可通过 clearLicenseCache() 立即生效。
 */
export function getLicenseInfo(): LicenseInfo {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.info;

  const enforcement = getEnforcement();
  const { token, source } = readRawToken();

  let info: LicenseInfo;

  if (!token) {
    info =
      enforcement === "strict"
        ? build("readonly", "strict 模式下未提供授权令牌", source, null)
        : build("full", "未启用强制校验（开源/开发构建）", source, null);
  } else {
    const secret = process.env.ZAEP_LICENSE_SECRET?.trim();
    if (!secret) {
      info =
        enforcement === "strict"
          ? build("readonly", "缺少 ZAEP_LICENSE_SECRET，无法校验授权", source, null)
          : build("full", "未配置校验密钥，跳过授权校验", source, null);
    } else {
      const payload = verifyLicenseToken(token, secret);
      if (!payload) {
        info = build("readonly", "授权签名无效或令牌格式错误", source, null);
      } else if (payload.expiresAt && new Date(payload.expiresAt).getTime() < Date.now()) {
        info = build("readonly", `授权已于 ${payload.expiresAt} 过期`, source, payload);
      } else {
        info = build("full", `授权有效：${payload.licensee}（${payload.plan}）`, source, payload);
      }
    }
  }

  if (info.mode === "readonly") {
    logger.warn("授权降级为只读模式", { reason: info.reason, source: info.source });
  }

  cache = { info, at: Date.now() };
  return info;
}

export function clearLicenseCache(): void {
  cache = null;
}

/** 是否处于只读降级（交付层缺授权/过期时为 true） */
export function isReadOnly(): boolean {
  return getLicenseInfo().mode === "readonly";
}

/** 写入闸门：只读模式下拒绝一切写操作 */
export function assertWritable(scope: string): void {
  const info = getLicenseInfo();
  if (info.mode === "readonly") {
    throw new LicensingError(`当前为只读模式，禁止写入「${scope}」：${info.reason}`, "LICENSE_READONLY");
  }
}

/** 能力闸门：授权未覆盖该能力时拒绝 */
export function assertFeature(feature: string): void {
  const info = getLicenseInfo();
  if (info.mode === "readonly") {
    throw new LicensingError(`当前为只读模式：${info.reason}`, "LICENSE_READONLY");
  }
  const features = info.payload?.features;
  if (!features || features.length === 0) return;
  if (features.includes("*") || features.includes(feature)) return;
  throw new LicensingError(`当前授权不包含能力「${feature}」`, "LICENSE_FEATURE_MISSING");
}
