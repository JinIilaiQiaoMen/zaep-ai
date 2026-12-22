/**
 * 工作流执行记录详情 API 路由
 * GET /api/workflow-executions/[id] - 获取执行记录详情（包含步骤）
 */

import { NextRequest } from "next/server";
import {
  getWorkflowExecutionById,
  getWorkflowStepExecutions,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // 获取执行记录
    const execution = await getWorkflowExecutionById(id);

    if (!execution) {
      return apiNotFound("Execution");
    }

    // 获取步骤执行记录
    const steps = await getWorkflowStepExecutions(id);

    return apiResponse({
      ...execution,
      steps,
    });
  } catch (error) {
    console.error("Error fetching workflow execution:", error);
    return apiError("Failed to fetch workflow execution", 500);
  }
}
