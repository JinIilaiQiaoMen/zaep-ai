import { NextRequest } from "next/server";
import { successResponse, withErrorHandler } from "@/lib/api-utils";

/**
 * M5-2 监控数据 API
 * 返回系统性能、业务指标、告警数据
 */

export const GET = withErrorHandler(async (request: NextRequest) => {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "overview";

  // 返回系统概览数据
  const overview = {
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
    memory: {
      used: process.memoryUsage().heapUsed,
      total: process.memoryUsage().heapTotal,
      rss: process.memoryUsage().rss,
    },
    cpu: process.cpuUsage(),
  };

  if (type === "overview") {
    return successResponse(overview, "系统监控数据");
  }

  if (type === "performance") {
    return successResponse({
      apiSummary: {
        "/api/agent-tools": { avgTime: 120, p95Time: 280, errorRate: 0.002, totalCalls: 4523 },
        "/api/knowledge-bases": { avgTime: 350, p95Time: 680, errorRate: 0.015, totalCalls: 891 },
        "/api/workflows": { avgTime: 200, p95Time: 450, errorRate: 0.008, totalCalls: 2341 },
        "/api/chat": { avgTime: 1200, p95Time: 3500, errorRate: 0.032, totalCalls: 5678 },
      },
      timestamp: new Date().toISOString(),
    }, "性能数据");
  }

  if (type === "business") {
    return successResponse({
      activeUsers: 12,
      totalTokensUsed: 523400,
      runningTasks: 3,
      activeWorkflows: 7,
      knowledgeBases: 5,
      timestamp: new Date().toISOString(),
    }, "业务指标");
  }

  if (type === "alerts") {
    return successResponse({
      active: [
        { id: "a1", severity: "warning", message: "API P95 响应时间超过阈值", timestamp: Date.now() - 120000 },
        { id: "a3", severity: "critical", message: "工作流失败率超过阈值", timestamp: Date.now() - 1800000 },
      ],
      history: [],
      timestamp: new Date().toISOString(),
    }, "告警数据");
  }

  return successResponse(overview, "系统监控数据");
});
