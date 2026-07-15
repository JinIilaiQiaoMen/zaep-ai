/**
 * API 指标自动采集包装器
 *
 * 用法：
 *   export const GET = withApiMetrics(async (request: NextRequest) => { ... });
 *
 * 自动记录：
 *   - 接口响应时间
 *   - 状态码分布
 *   - 错误率
 */

import { NextRequest, NextResponse } from "next/server";
import { recordApiMetric } from "@/lib/performance-monitor";

export type RouteHandler = (request: NextRequest) => Promise<NextResponse> | Promise<Response>;

function normalizeEndpoint(url: string): string {
  try {
    const { pathname } = new URL(url);
    // 去掉动态 id，统一统计
    return pathname.replace(/\/[a-f0-9\-]{10,}/gi, "/:id");
  } catch {
    return "/unknown";
  }
}

export function withApiMetrics(handler: RouteHandler): RouteHandler {
  return async (request: NextRequest) => {
    const start = Date.now();
    let statusCode = 200;

    try {
      const response = await handler(request);
      statusCode = response.status || 200;
      return response;
    } catch (error) {
      statusCode = 500;
      throw error;
    } finally {
      const duration = Date.now() - start;
      const endpoint = normalizeEndpoint(request.url);
      const method = request.method;

      try {
        recordApiMetric(endpoint, method, duration, statusCode);
      } catch {
        // 指标记录失败不应影响主请求
      }
    }
  };
}
