/**
 * 单个工作流 API 路由
 * GET /api/workflows/[id] - 获取工作流详情
 * PUT /api/workflows/[id] - 更新工作流
 * DELETE /api/workflows/[id] - 删除工作流
 */

import { NextRequest, NextResponse } from "next/server";
import {
  getWorkflowById,
  updateWorkflow,
  deleteWorkflow,
} from "@/storage/database/workflowManager";
import { updateWorkflowSchema } from "@/storage/database/shared/schema";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const workflow = await getWorkflowById(id);

    if (!workflow) {
      return apiNotFound("Workflow");
    }

    return apiResponse(workflow);
  } catch (error) {
    console.error("Error fetching workflow:", error);
    return apiError("Failed to fetch workflow", 500);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // 验证请求数据
    const validatedData = updateWorkflowSchema.parse(body);

    // 更新工作流
    const workflow = await updateWorkflow(id, validatedData);

    if (!workflow) {
      return apiNotFound("Workflow");
    }

    return apiResponse(workflow);
  } catch (error) {
    console.error("Error updating workflow:", error);
    if (error instanceof Error && error.name === "ZodError") {
      return apiError("Invalid request data", 400);
    }
    return apiError("Failed to update workflow", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const deleted = await deleteWorkflow(id);

    if (!deleted) {
      return apiNotFound("Workflow");
    }

    return apiResponse({ success: true, message: "Workflow deleted" });
  } catch (error) {
    console.error("Error deleting workflow:", error);
    return apiError("Failed to delete workflow", 500);
  }
}
