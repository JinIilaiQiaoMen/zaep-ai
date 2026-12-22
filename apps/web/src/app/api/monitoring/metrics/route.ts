import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import {
  collectSystemMetrics,
  recordApiMetric,
  recordMetric,
  queryMetrics,
  getApiMetricsOverview,
  getHealthStatus,
  cleanupOldMetrics,
} from "@/lib/performance-monitor";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "system") {
      const metrics = collectSystemMetrics();
      return successResponse(metrics, "获取系统指标成功");
    }

    if (action === "health") {
      const health = getHealthStatus();
      return successResponse(health, "获取健康状态成功");
    }

    if (action === "api-overview") {
      const overview = getApiMetricsOverview();
      return successResponse(overview, "获取API指标概览成功");
    }

    if (action === "query") {
      const result = queryMetrics({
        type: searchParams.get("type") as any || undefined,
        name: searchParams.get("name") || undefined,
        startTime: searchParams.get("startTime") || undefined,
        endTime: searchParams.get("endTime") || undefined,
        limit: parseInt(searchParams.get("limit") || "100"),
        offset: parseInt(searchParams.get("offset") || "0"),
        aggregation: (searchParams.get("aggregation") as any) || undefined,
        interval: (searchParams.get("interval") as any) || undefined,
      });
      return successResponse(result, "查询指标成功");
    }

    const metrics = collectSystemMetrics();
    const health = getHealthStatus();
    return successResponse({ system: metrics, health }, "获取监控概览成功");
  } catch (error) {
    return errorResponse(error, "获取监控数据失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === "record-api") {
      const { endpoint, method, responseTime, statusCode } = body;
      if (!endpoint || !method || responseTime === undefined || !statusCode) {
        throw AppError.validation("缺少必要参数");
      }

      recordApiMetric(endpoint, method, responseTime, statusCode);
      return successResponse(null, "API指标已记录");
    }

    if (action === "record") {
      const { type, name, value, unit, tags, metadata } = body;
      if (!type || !name || value === undefined || !unit) {
        throw AppError.validation("缺少必要参数");
      }

      const metric = recordMetric({ type, name, value, unit, tags, metadata });
      return successResponse(metric, "指标已记录", 201);
    }

    if (action === "cleanup") {
      const { retentionDays } = body;
      const removedCount = cleanupOldMetrics(retentionDays);
      return successResponse({ removedCount }, `已清理 ${removedCount} 条过期指标`);
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "监控操作失败");
  }
}
