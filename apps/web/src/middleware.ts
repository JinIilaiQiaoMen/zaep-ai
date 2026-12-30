import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { extractToken, verifyToken, verifyApiKey } from '@/lib/auth';
import { checkPermission, type PermissionCheck } from '@/lib/rbac';

const logger = {
  info: (...args: any[]) => console.log('[middleware] [INFO]', ...args),
  warn: (...args: any[]) => console.log('[middleware] [WARN]', ...args),
  error: (...args: any[]) => console.log('[middleware] [ERROR]', ...args),
};

/**
 * 灰度租户请求头。必须由服务端根据已验证会话注入：
 * 客户端传入的同名头会在下方被覆盖，避免通过伪造请求头/查询参数切换租户。
 */
const TENANT_HEADER = 'x-tenant-id';
const DEFAULT_TENANT_ID = 'default';

const PUBLIC_PATHS = [
  '/api/health',
  '/api/ready',
  '/api/auth',
  '/api/landing',
  '/api/onboarding',
  '/landing',
  '/intro',
  '/onboarding',
  '/login',
  '/register',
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

/** 静态资源与文件请求无需登录（避免把 .js/.css/.png/robots 等重定向到登录页） */
function isStaticAsset(pathname: string): boolean {
  if (pathname.startsWith('/_next/') || pathname.startsWith('/static/') || pathname.startsWith('/public/')) {
    return true;
  }
  const last = pathname.split('/').pop() || '';
  return last.includes('.');
}

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(path => pathname.startsWith(path));
}

/** HTTP 安全方法：不产生服务端状态变更，访客可正常访问。 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * 访客模式下允许以 POST 发起的“查询语义”路径关键词。
 * 部分列表/检索/统计接口用 POST 承载复杂筛选条件，这些本质是只读请求。
 * 仅按路径末段匹配；这是浏览体验白名单，不是强安全边界（强隔离应使用只读数据库账号）。
 */
const DEMO_READONLY_POST_HINTS = [
  'list', 'search', 'query', 'page', 'filter', 'stats', 'statistics',
  'metrics', 'aggregate', 'detail', 'tree', 'options', 'count', 'export', 'preview', 'check',
];

function isDemoReadonlyQueryRequest(pathname: string): boolean {
  const lastSegment = pathname.split('/').pop()?.toLowerCase() ?? '';
  if (!lastSegment) return false;
  return DEMO_READONLY_POST_HINTS.some((hint) => lastSegment.includes(hint));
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
  // 贯穿全链路的请求 ID：优先复用上游传入，否则生成；统一回写响应头便于排查
  const requestId =
    request.headers.get('x-request-id') || `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const withReqId = (res: NextResponse): NextResponse => {
    res.headers.set('x-request-id', requestId);
    return res;
  };

  if (isPublicPath(pathname)) {
    return withReqId(NextResponse.next());
  }

  // 页面级登录保护：非 /api 的业务页面必须携带有效令牌，否则重定向到登录页
  if (!pathname.startsWith('/api/')) {
    if (isStaticAsset(pathname)) {
      return withReqId(NextResponse.next());
    }
    const token = request.cookies.get('access_token')?.value;
    if (token) {
      try {
        const user = await verifyToken(token);
        if (user) {
          return withReqId(NextResponse.next());
        }
      } catch {
        // 令牌校验异常按未登录处理
      }
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return withReqId(NextResponse.redirect(loginUrl));
  }

  try {
    // 安全说明：已移除全局跳过认证开关（SKIP_AUTH）。
    // 本地联调请通过 API Key（x-api-key）或公开路径白名单进行，切勿整站免鉴权。
    const authHeader = request.headers.get('authorization');
    const apiKey = request.headers.get('x-api-key');

    // 优先读取 HttpOnly Cookie（令牌不落 localStorage，降低 XSS 窃取风险），兼容 Authorization 头
    const token = extractToken(authHeader) || request.cookies.get('access_token')?.value || null;
    if (token) {
      const user = await verifyToken(token);

      if (user) {
        // 只读演示访客硬闸门：独立于 RBAC 与各路由内部实现，默认拒绝一切状态变更方法，
        // 仅放行安全方法与查询语义的 POST。/api/auth 等公开路径在更前面已直接放行，
        // 因此登录、登出、刷新令牌不受影响。
        if (
          user.demo === true &&
          !SAFE_METHODS.has(request.method) &&
          !(request.method === 'POST' && isDemoReadonlyQueryRequest(pathname))
        ) {
          logger.warn('只读访客写操作被拦截', {
            requestId,
            userId: user.userId || user.id,
            method: request.method,
            path: pathname,
          });
          return withReqId(NextResponse.json(
            {
              success: false,
              error: '演示账号为只读模式，新增、修改、删除、执行等操作已禁用。',
              code: 'DEMO_READ_ONLY',
            },
            { status: 403 }
          ));
        }

        const requiredPerm = getRequiredPermission(pathname, request.method);
        if (requiredPerm && !checkPermission(user.role, user.permissions, requiredPerm)) {
          logger.warn('权限不足', { requestId, userId: user.userId, path: pathname, required: requiredPerm });
          return withReqId(NextResponse.json(
            { success: false, error: '权限不足，无法访问该资源', code: 'FORBIDDEN' },
            { status: 403 }
          ));
        }

        // 服务端会话注入灰度租户：组织隔离优先，无组织回落到 default。
        // 必须写入 request headers 而非仅响应头，路由处理器才能读取到。
        const tenantId = user.organizationId?.trim() || DEFAULT_TENANT_ID;
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set('x-user-id', user.userId || user.id);
        requestHeaders.set('x-user-role', user.role);
        if (user.permissions) {
          requestHeaders.set('x-user-permissions', user.permissions.join(','));
        }
        // 覆盖客户端可能伪造的租户头
        requestHeaders.set(TENANT_HEADER, tenantId);

        const response = NextResponse.next({ request: { headers: requestHeaders } });
        response.headers.set(TENANT_HEADER, tenantId);
        response.headers.set('x-user-id', user.userId || user.id);
        response.headers.set('x-user-role', user.role);
        if (user.permissions) {
          response.headers.set('x-user-permissions', user.permissions.join(','));
        }
        logger.info('认证成功', { requestId, userId: user.userId, tenantId, path: pathname, duration: Date.now() - startTime });
        return withReqId(response);
      }

      logger.warn('无效的访问令牌', { requestId, path: pathname });
      return withReqId(NextResponse.json(
        { success: false, error: '无效的访问令牌', code: 'INVALID_TOKEN' },
        { status: 401 }
      ));
    }

    if (apiKey) {
      if (verifyApiKey(apiKey)) {
        // 机器凭据没有组织上下文：租户固定为 default，且不信任客户端传入的租户头
        const requestHeaders = new Headers(request.headers);
        requestHeaders.set('x-user-id', 'api-user');
        requestHeaders.set('x-user-role', 'service');
        requestHeaders.set('x-user-permissions', '*');
        requestHeaders.set(TENANT_HEADER, DEFAULT_TENANT_ID);

        const response = NextResponse.next({ request: { headers: requestHeaders } });
        response.headers.set(TENANT_HEADER, DEFAULT_TENANT_ID);
        response.headers.set('x-user-id', 'api-user');
        response.headers.set('x-user-role', 'service');
        response.headers.set('x-user-permissions', '*');
        logger.info('API Key认证成功', { requestId, path: pathname, duration: Date.now() - startTime });
        return withReqId(response);
      }

      logger.warn('无效的 API Key', { requestId, path: pathname });
      return withReqId(NextResponse.json(
        { success: false, error: '无效的 API Key', code: 'INVALID_API_KEY' },
        { status: 401 }
      ));
    }

    logger.warn('未授权访问', { requestId, path: pathname });
    return withReqId(NextResponse.json(
      { success: false, error: '未授权访问，请提供有效的认证信息', code: 'UNAUTHORIZED' },
      { status: 401 }
    ));
  } catch (error) {
    logger.error('中间件处理异常', {
      requestId,
      path: pathname,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - startTime,
    });

    return withReqId(NextResponse.json(
      { success: false, error: '服务器内部错误', code: 'INTERNAL_ERROR' },
      { status: 500 }
    ));
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\.ico|robots\.txt|sitemap\.xml).*)',
  ],
};
