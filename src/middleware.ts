import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { extractToken, verifyToken, verifyApiKey } from '@/lib/auth';
import { checkPermission, type PermissionCheck } from '@/lib/rbac';

const logger = {
  info: (...args: any[]) => console.log('[middleware] [INFO]', ...args),
  warn: (...args: any[]) => console.log('[middleware] [WARN]', ...args),
  error: (...args: any[]) => console.log('[middleware] [ERROR]', ...args),
};

const PUBLIC_PATHS = [
  '/api/health',
  '/api/auth',
  '/api/landing',
  '/api/onboarding',
  '/landing',
  '/onboarding',
  '/help',
  '/privacy',
  '/terms',
  '/status',
];

const PERMISSION_MAP: Record<string, PermissionCheck> = {
  '/api/enterprise/organization': { module: 'organization', action: 'manage' },
  '/api/enterprise/departments': { module: 'organization', action: 'manage' },
  '/api/enterprise/employees': { module: 'enterprise', action: 'manage' },
  '/api/enterprise/attendance': { module: 'enterprise', action: 'read' },
  '/api/enterprise/leaves': { module: 'enterprise', action: 'read' },
  '/api/enterprise/recruitment': { module: 'enterprise', action: 'manage' },
  '/api/enterprise/assets': { module: 'enterprise', action: 'manage' },
  '/api/enterprise/jobs': { module: 'enterprise', action: 'manage' },
  '/api/enterprise/records': { module: 'enterprise', action: 'read' },
  '/api/marketing/analytics': { module: 'marketing', action: 'read' },
  '/api/marketing/cross-border': { module: 'marketing', action: 'manage' },
  '/api/marketing/supply-chain': { module: 'marketing', action: 'read' },
  '/api/publish': { module: 'marketing', action: 'manage' },
  '/api/crawler': { module: 'data', action: 'execute' },
  '/api/extract': { module: 'data', action: 'execute' },
  '/api/data-sources': { module: 'data', action: 'manage' },
  '/api/ai-hub/models': { module: 'agents', action: 'manage' },
  '/api/ai-hub/routing': { module: 'agents', action: 'manage' },
  '/api/ai-hub/usage': { module: 'monitoring', action: 'read' },
  '/api/ai-hub/cost': { module: 'monitoring', action: 'read' },
};

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(path => pathname.startsWith(path));
}

function getRequiredPermission(pathname: string, method: string): PermissionCheck | null {
  for (const [pathPrefix, perm] of Object.entries(PERMISSION_MAP)) {
    if (pathname.startsWith(pathPrefix)) {
      if (method === 'GET') {
        return { ...perm, action: 'read' };
      }
      if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
        return { ...perm, action: perm.action === 'read' ? 'read' : perm.action };
      }
      if (method === 'DELETE') {
        return { ...perm, action: 'delete' };
      }
      return perm;
    }
  }
  return null;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const startTime = Date.now();

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (!pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  try {
    if (process.env.NODE_ENV === 'development' && process.env.SKIP_AUTH === 'true') {
      logger.warn('开发环境认证跳过已启用，请勿在生产环境使用', { pathname });
      return NextResponse.next();
    }

    const authHeader = request.headers.get('authorization');
    const apiKey = request.headers.get('x-api-key');

    const token = extractToken(authHeader);
    if (token) {
      const user = await verifyToken(token);

      if (user) {
        const requiredPerm = getRequiredPermission(pathname, request.method);
        if (requiredPerm && !checkPermission(user.role, user.permissions, requiredPerm)) {
          logger.warn('权限不足', { userId: user.userId, path: pathname, required: requiredPerm });
          return NextResponse.json(
            { success: false, error: '权限不足，无法访问该资源', code: 'FORBIDDEN' },
            { status: 403 }
          );
        }

        const response = NextResponse.next();
        response.headers.set('x-user-id', user.userId || user.id);
        response.headers.set('x-user-role', user.role);
        if (user.permissions) {
          response.headers.set('x-user-permissions', user.permissions.join(','));
        }
        logger.info('认证成功', { userId: user.userId, path: pathname, duration: Date.now() - startTime });
        return response;
      }

      logger.warn('无效的访问令牌', { path: pathname });
      return NextResponse.json(
        { success: false, error: '无效的访问令牌', code: 'INVALID_TOKEN' },
        { status: 401 }
      );
    }

    if (apiKey) {
      if (verifyApiKey(apiKey)) {
        const response = NextResponse.next();
        response.headers.set('x-user-id', 'api-user');
        response.headers.set('x-user-role', 'service');
        response.headers.set('x-user-permissions', '*');
        logger.info('API Key认证成功', { path: pathname, duration: Date.now() - startTime });
        return response;
      }

      logger.warn('无效的 API Key', { path: pathname });
      return NextResponse.json(
        { success: false, error: '无效的 API Key', code: 'INVALID_API_KEY' },
        { status: 401 }
      );
    }

    logger.warn('未授权访问', { path: pathname });
    return NextResponse.json(
      { success: false, error: '未授权访问，请提供有效的认证信息', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  } catch (error) {
    logger.error('中间件处理异常', {
      path: pathname,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - startTime,
    });

    return NextResponse.json(
      { success: false, error: '服务器内部错误', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
}

export const config = {
  matcher: [
    '/api/:path*',
  ],
};
