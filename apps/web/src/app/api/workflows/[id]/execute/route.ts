/**
 * 工作流执行 API 路由（生产级）
 * 
 * POST /api/workflows/[id]/execute - 执行工作流
 * POST /api/workflows/[id]/pause - 暂停工作流
 * POST /api/workflows/[id]/resume - 恢复工作流
 * POST /api/workflows/[id]/cancel - 取消工作流
 * POST /api/workflows/[id]/retry - 重试工作流
 * GET  /api/workflows/[id]/executions - 执行记录列表
 * GET  /api/workflows/[id]/executions/[executionId] - 执行详情
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { getWorkflowById } from "@/storage/database/workflowManager";
import {
  startWorkflowExecution,
  pauseWorkflowExecution,
  resumeWorkflowExecution,
  cancelWorkflowExecution,
  retryWorkflowExecution,
} from "@/lib/workflow/persistentEngine";
import {
  getWorkflowExecutions,
  getWorkflowExecutionById,
  getWorkflowStepExecutions,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const action = body.action || "start";

    const workflow = await getWorkflowById(id);
    if (!workflow) {
      return apiNotFound("Workflow");
    }

    switch (action) {
      case "start":
      case "execute": {
        if (workflow.status !== "active") {
          return apiError("Workflow is not active", 400);
        }
        const result = await startWorkflowExecution(id, body.input || {}, {
          triggerType: body.triggerType || "manual",
          triggerBy: body.triggerBy || "system",
        });
        return apiResponse(result);
      }

      case "pause": {
        const executionId = body.executionId;
        if (!executionId) {
          return apiError("executionId is required", 400);
        }
        const result = await pauseWorkflowExecution(executionId);
        return apiResponse({ success: result, message: "Workflow paused" });
      }

      case "resume": {
        const executionId = body.executionId;
        if (!executionId) {
          return apiError("executionId is required", 400);
        }
        const result = await resumeWorkflowExecution(executionId);
        return apiResponse(result);
      }

      case "cancel": {
        const executionId = body.executionId;
        if (!executionId) {
          return apiError("executionId is required", 400);
        }
        const result = await cancelWorkflowExecution(executionId);
        return apiResponse({ success: result, message: "Workflow cancelled" });
      }

      case "retry": {
        const executionId = body.executionId;
        if (!executionId) {
          return apiError("executionId is required", 400);
        }
        const result = await retryWorkflowExecution(executionId);
        return apiResponse(result);
      }

      default:
        return apiError(`Unknown action: ${action}`, 400);
    }
  } catch (error) {
    console.error("Error in workflow execution API:", error);
    return apiError(
      error instanceof Error ? error.message : "Internal server error",
      500
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const searchParams = request.nextUrl.searchParams;
    const executionId = searchParams.get("executionId");
    const status = searchParams.get("status") || undefined;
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

    const executions = await getWorkflowExecutions({
      workflowId: id,
      status,
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined,
    });

    return apiResponse(executions);
  } catch (error) {
    console.error("Error fetching workflow executions:", error);
    return apiError("Failed to fetch workflow executions", 500);
  }
}
