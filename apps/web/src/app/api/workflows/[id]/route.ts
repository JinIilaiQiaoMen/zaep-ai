/**
 * 单个工作流 API 路由
 * GET /api/workflows/[id] - 获取工作流详情
 * PUT /api/workflows/[id] - 更新工作流
 * DELETE /api/workflows/[id] - 删除工作流
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  getWorkflowById,
  updateWorkflow,
  deleteWorkflow,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

function formatWorkflow(w: any) {
  let metadata = w.metadata;
  // 历史数据中 metadata 曾被二次编码为 JSON 字符串（已在 workflowManager 修复写入），
  // 此处兼容解析一次，避免旧记录的节点/连线在详情响应中丢失。
  if (typeof metadata === "string") {
    try {
      metadata = JSON.parse(metadata);
    } catch {
      metadata = {};
    }
  }
  metadata = metadata || {};
  return {
    ...w,
    nodes: metadata.nodes || w.nodes || [],
    edges: metadata.edges || w.edges || [],
  };
}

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

    return apiResponse(formatWorkflow(workflow));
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
    const body = await parseBody(request);

    const updateData: any = {};
    
    if (body.name !== undefined) updateData.name = body.name;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.type !== undefined) updateData.type = body.type;
    if (body.isTemplate !== undefined) updateData.isTemplate = body.isTemplate;

    if (body.nodes !== undefined || body.edges !== undefined) {
      const existing = await getWorkflowById(id);
      const existingMeta = (existing as any)?.metadata || {};
      updateData.metadata = {
        ...existingMeta,
        ...(body.metadata || {}),
      };
      if (body.nodes !== undefined) {
        updateData.metadata.nodes = typeof body.nodes === "string" 
          ? JSON.parse(body.nodes) 
          : body.nodes;
      }
      if (body.edges !== undefined) {
        updateData.metadata.edges = typeof body.edges === "string" 
          ? JSON.parse(body.edges) 
          : body.edges;
      }
    }

    const workflow = await updateWorkflow(id, updateData);

    if (!workflow) {
      return apiNotFound("Workflow");
    }

    return apiResponse(formatWorkflow(workflow));
  } catch (error) {
    console.error("Error updating workflow:", error);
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
