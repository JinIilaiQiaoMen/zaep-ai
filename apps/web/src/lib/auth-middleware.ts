/**
 * 简化的认证中间件
 *
 * 保护 API 路由，验证用户身份
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyToken, getUserFromRequest } from "@/lib/auth";

export interface AuthenticatedRequest extends NextRequest {
  user?: {
    id: string;
    email: string;
    name?: string;
    role: string;
  };
}

export function withAuth(
  handler: (req: AuthenticatedRequest, context?: any) => Promise<NextResponse>
) {
  return async (req: NextRequest, context?: any) => {
    const user = await getUserFromRequest(req);

    if (!user) {
      return NextResponse.json(
        { error: "未授权访问，请先登录" },
        { status: 401 }
      );
    }

    (req as AuthenticatedRequest).user = user;
    return handler(req as AuthenticatedRequest, context);
  };
}

export function withOptionalAuth(
  handler: (req: AuthenticatedRequest) => Promise<NextResponse>
) {
  return async (req: NextRequest) => {
    const user = await getUserFromRequest(req);

    if (user) {
      (req as AuthenticatedRequest).user = user;
    }

    return handler(req as AuthenticatedRequest);
  };
}

export function withRole(
  ...roles: string[]
) {
  return (
    handler: (req: AuthenticatedRequest) => Promise<NextResponse>
  ) => {
    return withAuth(async (req) => {
      const user = req.user!;

      if (!roles.includes(user.role)) {
        return NextResponse.json(
          { error: "权限不足" },
          { status: 403 }
        );
      }

      return handler(req);
    });
  };
}
