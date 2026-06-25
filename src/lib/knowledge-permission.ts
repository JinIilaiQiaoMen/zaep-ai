import { NextRequest, NextResponse } from "next/server";
import { verifyToken, extractToken } from "@/lib/auth";
import { checkPermission } from "@/lib/rbac";
import { createLogger } from "@/lib/logger";

const logger = createLogger('knowledge-permission');

const KNOWLEDGE_PERMISSIONS: Record<string, { module: string; action: string }> = {
  GET: { module: 'knowledge', action: 'read' },
  POST: { module: 'knowledge', action: 'create' },
  PUT: { module: 'knowledge', action: 'update' },
  PATCH: { module: 'knowledge', action: 'update' },
  DELETE: { module: 'knowledge', action: 'delete' },
};

export async function checkKnowledgePermission(request: NextRequest): Promise<NextResponse | null> {
  if (process.env.NODE_ENV === 'development' && process.env.SKIP_AUTH === 'true') {
    return null;
  }

  const authHeader = request.headers.get('authorization');
  const token = extractToken(authHeader);

  if (!token) {
    return null;
  }

  const user = await verifyToken(token);
  if (!user) {
    return null;
  }

  const method = request.method;
  const perm = KNOWLEDGE_PERMISSIONS[method];

  if (!perm) {
    return null;
  }

  if (!checkPermission(user.role, user.permissions, perm)) {
    logger.warn('知识库权限不足', {
      userId: user.userId || user.id,
      role: user.role,
      method,
      required: perm,
    });
    return NextResponse.json(
      { success: false, error: '您没有权限执行此操作', code: 'FORBIDDEN' },
      { status: 403 }
    );
  }

  return null;
}

export async function getKnowledgeScope(request: NextRequest): Promise<{
  userId: string;
  organizationId?: string;
  role: string;
} | null> {
  const authHeader = request.headers.get('authorization');
  const token = extractToken(authHeader);

  if (!token) return null;

  const user = await verifyToken(token);
  if (!user) return null;

  return {
    userId: user.userId || user.id,
    role: user.role,
  };
}
