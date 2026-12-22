/**
 * 灰度门控接线层
 *
 * 领域内核（feature-flags）负责「算」，这里负责「拦」：
 * 把开关解析结果翻译成 HTTP 语义，让业务写路由在入口处显式拒绝，
 * 而不是静默降级成「写成功但没落库」。
 *
 * 两个门：
 *   1. 功能门 —— requireGrayFlag：能力对当前租户/阶段未开放时抛 403 FEATURE_DISABLED。
 *   2. 权限门 —— requireOpsRole：放量 / 回滚等高危运维动作必须是 admin 角色。
 *
 * 应急旁路：GRAY_GATE_ENFORCE=false 可整体停用功能门（用于门控自身出问题时的回滚），
 * 默认强制生效——宁可显式拒绝，也不静默放行。
 */

import type { NextRequest } from 'next/server';
import { AppError } from '@/lib/api-utils';
import { getUserFromRequest, type UserPayload } from '@/lib/auth';
import { createLogger } from '@/lib/logger';
import { grayReleaseDataManager } from '@/storage/database/grayReleaseDataManager';
import { FLAG_REGISTRY, type FlagKey, type FlagResolution } from './feature-flags';

const logger = createLogger('gray-gate');

/** 租户上下文请求头。多租户下由网关/前端统一注入 */
export const TENANT_HEADER = 'x-tenant-id';

/** 未显式指定租户时的兜底租户 id */
export const DEFAULT_TENANT_ID = 'default';

/** 允许执行放量/回滚等运维动作的角色 */
export const OPS_ROLES: readonly string[] = (() => {
  const fromEnv = (process.env.GRAY_OPS_ROLES ?? '')
    .split(',')
    .map((r) => r.trim())
    .filter((r) => r !== '');
  return fromEnv.length > 0 ? fromEnv : ['super_admin', 'admin'];
})();

/** 定时调度任务（影子双跑等机器调用）使用的服务令牌请求头 */
export const OPS_TOKEN_HEADER = 'x-gray-ops-token';

/**
 * 机器调用凭据。仅当配置了 GRAY_OPS_TOKEN 时启用；
 * 未配置则机器调用也必须走人工登录 + 运维角色，避免出现「无凭据后门」。
 */
function getOpsServiceToken(): string | null {
  const token = process.env.GRAY_OPS_TOKEN;
  return token && token.trim() !== '' ? token.trim() : null;
}

/** 定长比较，避免用 === 比较令牌时泄露前缀信息 */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const FALSEY = new Set(['0', 'false', 'off', 'no']);

/** 功能门是否强制生效。默认 true；置 false 为应急旁路 */
export function isGateEnforced(): boolean {
  const raw = process.env.GRAY_GATE_ENFORCE;
  if (raw === undefined || raw.trim() === '') return true;
  return !FALSEY.has(raw.trim().toLowerCase());
}

/**
 * 解析租户 id：显式入参 > 请求头 > 兜底租户。
 *
 * 安全约束：租户只能来自服务端已验证的会话——中间件会用会话中的
 * organizationId 覆盖 x-tenant-id 后再转发给路由处理器。这里刻意不读取
 * `?tenantId=` 查询参数，避免调用方通过 URL 伪装成白名单租户绕过灰度门控。
 * 空字符串一律视为「未提供」，避免 "" 这种脏值绕过白名单匹配。
 */
export function resolveTenantId(req: NextRequest, explicit?: string | null): string {
  const candidates = [explicit, req.headers.get(TENANT_HEADER)];
  for (const c of candidates) {
    const value = typeof c === 'string' ? c.trim() : '';
    if (value !== '') return value;
  }
  return DEFAULT_TENANT_ID;
}

export interface GrayGateContext {
  tenantId?: string | null;
  shopIds?: string[];
  warehouseIds?: string[];
}

/**
 * 功能门：解析开关，未开放即抛 403。
 * 返回解析结果，便于调用方把 stage / source 写进审计日志。
 */
export async function requireGrayFlag(
  key: FlagKey,
  req: NextRequest,
  context: GrayGateContext = {}
): Promise<FlagResolution> {
  const tenantId = resolveTenantId(req, context.tenantId);

  const resolution = await grayReleaseDataManager.isEnabled(key, {
    tenantId,
    shopIds: context.shopIds,
    warehouseIds: context.warehouseIds,
  });

  if (resolution.enabled) return resolution;

  if (!isGateEnforced()) {
    logger.warn('灰度门控已被 GRAY_GATE_ENFORCE=false 旁路，本次写操作放行', {
      flag: key,
      tenantId,
      reason: resolution.reason,
    });
    return resolution;
  }

  throw AppError.featureDisabled(
    `功能「${FLAG_REGISTRY[key]?.name ?? key}」未对租户 ${tenantId} 开放：${resolution.reason}`,
    {
      flag: key,
      tenantId,
      stage: resolution.stage,
      source: resolution.source,
      hint: '如需放量请通过 /api/gray/flags 与 /api/gray/stages 配置',
    }
  );
}

/** 查询当前租户的开关解析结果（不抛错），供路由做「是否走新路径」的分支判断 */
export async function inspectGrayFlag(
  key: FlagKey,
  req: NextRequest,
  context: GrayGateContext = {}
): Promise<FlagResolution> {
  const tenantId = resolveTenantId(req, context.tenantId);
  return grayReleaseDataManager.isEnabled(key, {
    tenantId,
    shopIds: context.shopIds,
    warehouseIds: context.warehouseIds,
  });
}

/**
 * 权限门：放量 / 回滚等高危运维动作必须是 admin 角色。
 *
 * 两种合法凭据：
 *   1. 人工运维：登录用户且角色 ∈ OPS_ROLES。
 *   2. 机器调用：请求头 x-gray-ops-token 命中 GRAY_OPS_TOKEN（供定时调度使用）。
 * 未登录/无凭据 401，角色不足 403——与既有 withRole 语义保持一致。
 */
export async function requireOpsRole(req: NextRequest): Promise<UserPayload> {
  const serviceToken = getOpsServiceToken();
  if (serviceToken) {
    const provided = req.headers.get(OPS_TOKEN_HEADER);
    if (provided && safeEqual(provided, serviceToken)) {
      return { id: 'gray-scheduler', email: '', role: OPS_ROLES[0] ?? 'admin' };
    }
  }

  const user = await getUserFromRequest(req);
  if (!user) {
    throw AppError.unauthorized('灰度运维接口需要登录后访问');
  }
  if (!OPS_ROLES.includes(user.role)) {
    throw AppError.forbidden(`灰度运维接口需要 ${OPS_ROLES.join('/')} 角色，当前角色：${user.role}`, {
      role: user.role,
      requiredRoles: OPS_ROLES,
    });
  }
  return user;
}

/** 操作人标识：优先取登录用户，其次取请求体 operator，最后回落 'system' */
export function resolveOperator(user: UserPayload | null | undefined, fallback?: unknown): string {
  if (user?.id) return user.email ? `${user.id}(${user.email})` : user.id;
  const value = typeof fallback === 'string' ? fallback.trim() : '';
  return value !== '' ? value : 'system';
}
