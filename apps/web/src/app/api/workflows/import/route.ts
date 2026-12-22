/**
 * 工作流导入/导出 API 路由
 * POST /api/workflows/import - 导入外部工作流
 * GET  /api/workflows/import - 从URL导入
 * POST /api/workflows/export - 导出工作流
 */

import { parseBody, createErrorResponse } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import {
  importWorkflow,
  exportWorkflow,
  detectWorkflowPlatform,
  getSupportedPlatforms,
  type WorkflowPlatform,
} from "@/lib/workflow/adapters";
import { createWorkflow, getWorkflowById } from "@/storage/database/workflowManager";
import { apiResponse, apiError } from "@/lib/api-response";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const action = request.nextUrl.searchParams.get("action") || "preview";

    let jsonData: any;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File;

      if (!file) {
        return apiError("未找到上传的文件", 400);
      }

      const text = await file.text();
      try {
        jsonData = JSON.parse(text);
      } catch {
        return apiError("文件内容不是有效的JSON格式", 400);
      }
    } else {
      try {
        jsonData = await parseBody(request);
      } catch {
        return apiError("请求体不是有效的JSON格式", 400);
      }
    }

    if (action === "platforms") {
      return apiResponse({
        platforms: getSupportedPlatforms(),
      });
    }

    if (action === "export") {
      const workflowId = jsonData.workflowId;
      const targetPlatform = jsonData.targetPlatform as WorkflowPlatform;

      if (!workflowId) {
        return apiError("workflowId is required", 400);
      }
      if (!targetPlatform) {
        return apiError("targetPlatform is required", 400);
      }

      const workflow = await getWorkflowById(workflowId);
      if (!workflow) {
        return apiError("Workflow not found", 404);
      }

      const metadata = workflow.metadata || {};
      const exported = exportWorkflow(
        {
          name: workflow.name,
          description: workflow.description,
          nodes: metadata.nodes || [],
          edges: metadata.edges || [],
        },
        targetPlatform
      );

      return apiResponse({
        success: true,
        platform: targetPlatform,
        data: exported,
        filename: `${workflow.name}-${targetPlatform}.json`,
      });
    }

    if (action === "preview") {
      const platform = detectWorkflowPlatform(jsonData);
      const result = importWorkflow(jsonData);

      return apiResponse({
        success: true,
        platform: result.platform,
        name: result.name,
        description: result.description,
        nodes: result.nodes,
        convertedNodes: result.convertedNodes,
        edges: result.edges,
        warnings: result.warnings,
        errors: result.errors,
        totalNodes: result.convertedNodes.length,
        mappedNodes: result.nodes.filter((n) => n.status !== "unknown").length,
        unknownNodes: result.nodes.filter((n) => n.status === "unknown").length,
        needsConfiguration: result.nodes.filter((n) => n.needsConfiguration).length,
      });
    }

    if (action === "import") {
      const result = importWorkflow(jsonData);

      const workflow = await createWorkflow({
        name: jsonData.name || result.name,
        description: jsonData.description || result.description || "",
        type: "manual",
        status: "draft",
        isTemplate: false,
        createdBy: "system",
        metadata: {
          nodes: result.convertedNodes,
          edges: result.edges,
          originalPlatform: result.platform,
          originalName: jsonData.name,
          importWarnings: result.warnings,
          importErrors: result.errors,
        },
      });

      return apiResponse(
        {
          success: true,
          workflow,
          importSummary: {
            platform: result.platform,
            totalNodes: result.convertedNodes.length,
            mappedNodes: result.nodes.filter((n) => n.status !== "unknown").length,
            unknownNodes: result.nodes.filter((n) => n.status === "unknown").length,
            warnings: result.warnings,
            errors: result.errors,
          },
        },
        201
      );
    }

    return apiError("未知的操作类型", 400);
  } catch (error) {
    console.error("Workflow import/export error:", error);
    // 用 createErrorResponse 以保留原始状态码（存储不可用=503，参数错误=400）
    return createErrorResponse(error, "工作流导入/导出失败");
  }
}

export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl.searchParams.get("url");
    const platform = request.nextUrl.searchParams.get("platform") as WorkflowPlatform | undefined;
    const apiKey = request.nextUrl.searchParams.get("apiKey");
    const workflowId = request.nextUrl.searchParams.get("workflowId");
    const baseUrl = request.nextUrl.searchParams.get("baseUrl");
    const action = request.nextUrl.searchParams.get("action") || "preview";

    if (action === "platforms") {
      return apiResponse({
        platforms: getSupportedPlatforms(),
      });
    }

    if (!url && !workflowId) {
      return apiError("需要提供URL或工作流ID", 400);
    }

    let jsonData: any;

    if (url) {
      const response = await fetch(url, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      });
      if (!response.ok) {
        return apiError(`获取工作流失败: HTTP ${response.status}`, 500);
      }
      jsonData = await response.json();
    } else if (workflowId && platform) {
      if (!apiKey) {
        return apiError(`导入${platform}工作流需要提供API Key`, 400);
      }

      let apiUrl = "";
      if (platform === "n8n") {
        const n8nBase = baseUrl || "https://n8n.io";
        apiUrl = `${n8nBase}/api/v1/workflows/${workflowId}`;
      } else if (platform === "dify") {
        const difyBase = baseUrl || "https://api.dify.ai";
        apiUrl = `${difyBase}/v1/apps/${workflowId}`;
      } else if (platform === "coze") {
        const cozeBase = baseUrl || "https://api.coze.cn";
        apiUrl = `${cozeBase}/v1/workflow/${workflowId}`;
      } else {
        return apiError("不支持的平台类型", 400);
      }

      const response = await fetch(apiUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!response.ok) {
        return apiError(`获取工作流失败: HTTP ${response.status}`, 500);
      }
      jsonData = await response.json();
    } else {
      return apiError("需要指定平台类型", 400);
    }

    if (action === "preview") {
      const result = importWorkflow(jsonData);

      return apiResponse({
        success: true,
        platform: result.platform,
        name: result.name,
        description: result.description,
        nodes: result.nodes,
        convertedNodes: result.convertedNodes,
        edges: result.edges,
        warnings: result.warnings,
        errors: result.errors,
        totalNodes: result.convertedNodes.length,
        mappedNodes: result.nodes.filter((n) => n.status !== "unknown").length,
        unknownNodes: result.nodes.filter((n) => n.status === "unknown").length,
        needsConfiguration: result.nodes.filter((n) => n.needsConfiguration).length,
      });
    }

    if (action === "import") {
      const result = importWorkflow(jsonData);

      const workflow = await createWorkflow({
        name: jsonData.name || result.name,
        description: jsonData.description || result.description || "",
        type: "manual",
        status: "draft",
        isTemplate: false,
        createdBy: "system",
        metadata: {
          nodes: result.convertedNodes,
          edges: result.edges,
          originalPlatform: result.platform,
          originalName: jsonData.name,
          importWarnings: result.warnings,
          importErrors: result.errors,
        },
      });

      return apiResponse(
        {
          success: true,
          workflow,
          importSummary: {
            platform: result.platform,
            totalNodes: result.convertedNodes.length,
            mappedNodes: result.nodes.filter((n) => n.status !== "unknown").length,
            unknownNodes: result.nodes.filter((n) => n.status === "unknown").length,
            warnings: result.warnings,
            errors: result.errors,
          },
        },
        201
      );
    }

    return apiError("未知的操作类型", 400);
  } catch (error) {
    console.error("Workflow fetch error:", error);
    return apiError(`获取工作流失败: ${(error as Error).message}`, 500);
  }
}
