/**
 * 工作流执行记录 API 路由
 * GET /api/workflow-executions - 获取执行记录列表
 */

import { NextRequest } from "next/server";
import {
  getWorkflowExecutions,
  getRecentExecutions,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const workflowId = searchParams.get("workflowId") || undefined;
    const status = searchParams.get("status") || undefined;
    const triggerType = searchParams.get("triggerType") || undefined;
    const limit = searchParams.get("limit");
    const offset = searchParams.get("offset");
    const recent = searchParams.get("recent");

    // 如果请求最近执行记录
    if (recent === "true") {
      const executions = await getRecentExecutions(
        limit ? parseInt(limit) : 20
      );
      return apiResponse(executions);
    }

    const executions = await getWorkflowExecutions({
      workflowId,
      status,
      triggerType,
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined,
    });

    return apiResponse(executions);
  } catch (error) {
    console.error("Error fetching workflow executions:", error);
    return apiError("Failed to fetch workflow executions", 500);
  }
}
