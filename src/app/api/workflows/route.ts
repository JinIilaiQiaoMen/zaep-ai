/**
 * 工作流 API 路由
 * GET /api/workflows - 获取工作流列表
 * POST /api/workflows - 创建工作流
 */

import { NextRequest, NextResponse } from "next/server";
import {
  getWorkflows,
  createWorkflow,
  getWorkflowStats,
} from "@/storage/database/workflowManager";
import { insertWorkflowSchema } from "@/storage/database/shared/schema";
import { apiResponse, apiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status") || undefined;
    const type = searchParams.get("type") || undefined;
    const createdBy = searchParams.get("createdBy") || undefined;
    const isTemplate = searchParams.get("isTemplate");
    const search = searchParams.get("search") || undefined;
    const limit = searchParams.get("limit");
    const offset = searchParams.get("offset");
    const stats = searchParams.get("stats");

    // 如果请求统计数据
    if (stats === "true") {
      const statsData = await getWorkflowStats();
      return apiResponse(statsData);
    }

    const workflows = await getWorkflows({
      status,
      type,
      createdBy,
      isTemplate: isTemplate ? isTemplate === "true" : undefined,
      search,
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined,
    });

    return apiResponse(workflows);
  } catch (error) {
    console.error("Error fetching workflows:", error);
    return apiError("Failed to fetch workflows", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // 验证请求数据
    const validatedData = insertWorkflowSchema.parse(body);

    // 创建工作流
    const workflow = await createWorkflow(validatedData);

    return apiResponse(workflow, 201);
  } catch (error) {
    console.error("Error creating workflow:", error);
    if (error instanceof Error && error.name === "ZodError") {
      return apiError("Invalid request data", 400);
    }
    return apiError("Failed to create workflow", 500);
  }
}
