/**
 * publish 路由的归属作用域解析。
 *
 * 安全要求：owner 必须由服务端从已认证令牌解析，禁止直接信任 x-user-id 等请求头
 * （请求头可被客户端伪造）。令牌缺失或无效时返回空作用域，只可能访问历史共享数据。
 */

import type { NextRequest } from "next/server";

import { extractToken, verifyToken } from "@/lib/auth";
import type { PublishScope } from "./store";

export async function resolvePublishScope(request: NextRequest): Promise<PublishScope> {
  const token =
    extractToken(request.headers.get("authorization")) ||
    request.cookies.get("access_token")?.value ||
    null;

  if (!token) return { ownerId: null, tenantId: null };

  try {
    const user = await verifyToken(token);
    if (!user) return { ownerId: null, tenantId: null };
    const organizationId = (user as { organizationId?: string }).organizationId ?? null;
    return { ownerId: user.userId || user.id || null, tenantId: organizationId };
  } catch {
    return { ownerId: null, tenantId: null };
  }
}
