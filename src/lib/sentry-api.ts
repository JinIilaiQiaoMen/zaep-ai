/**
 * Sentry API 路由包装器
 * 自动捕获 API 路由中未处理的异常并上报到 Sentry
 *
 * 用法：
 *   export const GET = withSentry(async (request) => { ... });
 *   export const POST = withSentry(async (request) => { ... });
 */

import * as Sentry from "@sentry/nextjs";
import { NextRequest, NextResponse } from "next/server";

type HandlerFn = (
  request: NextRequest,
  context?: { params: Promise<Record<string, string>> }
) => Promise<NextResponse> | Promise<Response>;

export function withSentry(handler: HandlerFn): HandlerFn {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      // 上报错误到 Sentry（仅在配置了 DSN 时生效）
      Sentry.captureException(error, {
        extra: {
          url: request.url,
          method: request.method,
          headers: Object.fromEntries(request.headers.entries()),
        },
        tags: {
          api_route: new URL(request.url).pathname,
          method: request.method,
        },
      });

      // 重新抛出，让现有错误处理逻辑继续工作
      throw error;
    }
  };
}
