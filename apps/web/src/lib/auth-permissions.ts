/**
 * 权限保护中间件
 *
 * 用于保护 API 路由，确保用户有正确的权限
 */

import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { checkPermission, type PermissionCheck } from "@/lib/rbac";

export interface AuthenticatedRequest extends NextRequest {
  user?: {
    id: string;
    email: string;
    name?: string;
    role: string;
    permissions?: string[];
    userId?: string;
  };
}

export function withPermission(required: PermissionCheck) {
  return async function handler(req: AuthenticatedRequest): Promise<NextResponse> {
    const user = await getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "未授权访问，请先登录", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const hasPermission = checkPermission(user.role, user.permissions, required);

    if (!hasPermission) {
      return NextResponse.json(
        {
          success: false,
          error: `权限不足，无法访问该资源`,
          code: "FORBIDDEN",
          required: `${required.module}:${required.action}`,
        },
        { status: 403 }
      );
    }

    req.user = user;
    return NextResponse.json({ success: true, user });
  };
}

export function withAnyPermission(...permissions: PermissionCheck[]) {
  return async function handler(req: AuthenticatedRequest): Promise<NextResponse> {
    const user = await getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "未授权访问，请先登录", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const hasAnyPermission = permissions.some(perm =>
      checkPermission(user.role, user.permissions, perm)
    );

    if (!hasAnyPermission) {
      return NextResponse.json(
        {
          success: false,
          error: "权限不足，无法访问该资源",
          code: "FORBIDDEN",
        },
        { status: 403 }
      );
    }

    req.user = user;
    return NextResponse.json({ success: true, user });
  };
}

export function withAllPermissions(...permissions: PermissionCheck[]) {
  return async function handler(req: AuthenticatedRequest): Promise<NextResponse> {
    const user = await getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "未授权访问，请先登录", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    const hasAllPermissions = permissions.every(perm =>
      checkPermission(user.role, user.permissions, perm)
    );

    if (!hasAllPermissions) {
      return NextResponse.json(
        {
          success: false,
          error: "权限不足，无法访问该资源",
          code: "FORBIDDEN",
        },
        { status: 403 }
      );
    }

    req.user = user;
    return NextResponse.json({ success: true, user });
  };
}

export function withRole(...roles: string[]) {
  return async function handler(req: AuthenticatedRequest): Promise<NextResponse> {
    const user = await getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        { success: false, error: "未授权访问，请先登录", code: "UNAUTHORIZED" },
        { status: 401 }
      );
    }

    if (!roles.includes(user.role)) {
      return NextResponse.json(
        {
          success: false,
          error: "角色权限不足",
          code: "FORBIDDEN",
          requiredRoles: roles,
          currentRole: user.role,
        },
        { status: 403 }
      );
    }

    req.user = user;
    return NextResponse.json({ success: true, user });
  };
}
