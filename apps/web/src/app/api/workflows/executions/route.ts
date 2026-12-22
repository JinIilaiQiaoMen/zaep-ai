/**
 * 工作流执行记录 API 路由
 * GET /api/workflows/executions - 获取所有执行记录
 * GET /api/workflows/executions/recent - 获取最近执行记录
 */

import { NextRequest } from "next/server";
import {
  getWorkflowExecutions,
  getRecentExecutions,
  getWorkflowExecutionById,
  getWorkflowStepExecutions,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const recent = searchParams.get("recent");
    const executionId = searchParams.get("id");
    const workflowId = searchParams.get("workflowId") || undefined;
    const status = searchParams.get("status") || undefined;
    const triggerType = searchParams.get("triggerType") || undefined;
    const limit = searchParams.get("limit");
    const offset = searchParams.get("offset");
    const withSteps = searchParams.get("withSteps") === "true";

    if (executionId) {
      const execution = await getWorkflowExecutionById(executionId);
      if (!execution) {
        return apiNotFound("Workflow execution");
      }

      let steps: any[] = [];
      if (withSteps) {
        steps = await getWorkflowStepExecutions(executionId);
      }

      return apiResponse({ ...execution, steps });
    }

    if (recent === "true") {
      const limitNum = limit ? parseInt(limit) : 20;
      const executions = await getRecentExecutions(limitNum);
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
