/**
 * 工作流 API 路由
 * GET /api/workflows - 获取工作流列表
 * POST /api/workflows - 创建工作流
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getWorkflows,
  createWorkflow,
  getWorkflowStats,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError } from "@/lib/api-response";
import { parseBody, createErrorResponse } from "@/lib/api-utils";

/** 创建工作流入参校验（looseObject：校验已知字段，保留未知键） */
const createWorkflowSchema = z.looseObject({
  name: z.string().trim().min(1, "工作流名称不能为空").max(200),
  description: z.string().max(5000).optional(),
  type: z.string().max(50).optional(),
  status: z.string().max(50).optional(),
  isTemplate: z.boolean().optional(),
  createdBy: z.string().max(128).optional(),
  nodes: z.union([z.array(z.unknown()), z.string()]).optional(),
  edges: z.union([z.array(z.unknown()), z.string()]).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

function formatWorkflow(w: any) {
  const metadata = w.metadata || {};
  return {
    ...w,
    nodes: metadata.nodes || w.nodes || [],
    edges: metadata.edges || w.edges || [],
  };
}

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

    const formatted = workflows.map(formatWorkflow);
    return apiResponse(formatted);
  } catch (error) {
    console.error("Error fetching workflows:", error);
    return apiError("Failed to fetch workflows", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request, createWorkflowSchema);

    const createData: any = {
      name: body.name,
      description: body.description || "",
      type: body.type || "manual",
      status: body.status || "draft",
      isTemplate: body.isTemplate || false,
      createdBy: body.createdBy || "system",
      metadata: {
        nodes: body.nodes ? (typeof body.nodes === "string" ? JSON.parse(body.nodes) : body.nodes) : [],
        edges: body.edges ? (typeof body.edges === "string" ? JSON.parse(body.edges) : body.edges) : [],
        ...(body.metadata || {}),
      },
    };

    const workflow = await createWorkflow(createData);
    return apiResponse(formatWorkflow(workflow), 201);
  } catch (error) {
    console.error("Error creating workflow:", error);
    return createErrorResponse(error, "创建工作流失败");
  }
}
