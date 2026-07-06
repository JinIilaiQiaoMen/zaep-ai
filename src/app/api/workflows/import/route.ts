import { NextRequest, NextResponse } from "next/server";
import {
  detectPlatform,
  parseAutoWorkflow,
  parseCozeWorkflow,
  parseDifyWorkflow,
  fetchWorkflowFromURL,
  fetchCozeWorkflow,
  fetchDifyWorkflow,
} from "@/lib/workflow-import";
import { createWorkflow } from "@/storage/database/workflowManager";
import { apiResponse, apiError } from "@/lib/api-response";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";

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
        jsonData = await request.json();
      } catch {
        return apiError("请求体不是有效的JSON格式", 400);
      }
    }

    const action = request.nextUrl.searchParams.get("action") || "preview";

    if (action === "preview") {
      const platform = detectPlatform(jsonData);
      
      let importResult;
      if (platform === "coze") {
        importResult = parseCozeWorkflow(jsonData);
      } else if (platform === "dify") {
        importResult = parseDifyWorkflow(jsonData);
      } else {
        importResult = parseAutoWorkflow(jsonData);
      }

      return apiResponse({
        success: true,
        platform: importResult.platform,
        name: importResult.name,
        description: importResult.description,
        nodes: importResult.nodes,
        edges: importResult.edges,
        warnings: importResult.warnings,
        errors: importResult.errors,
        totalNodes: importResult.nodes.length,
        mappedNodes: importResult.nodes.filter(n => n.status !== "unknown").length,
        unknownNodes: importResult.nodes.filter(n => n.status === "unknown").length,
        needsConfiguration: importResult.nodes.filter(n => n.needsConfiguration).length,
      });
    }

    if (action === "import") {
      const platform = detectPlatform(jsonData);
      
      let importResult;
      if (platform === "coze") {
        importResult = parseCozeWorkflow(jsonData);
      } else if (platform === "dify") {
        importResult = parseDifyWorkflow(jsonData);
      } else {
        importResult = parseAutoWorkflow(jsonData);
      }

      const workflow = await createWorkflow({
        name: jsonData.name || importResult.name,
        description: jsonData.description || importResult.description || "",
        type: "manual",
        status: "draft",
        isTemplate: false,
        createdBy: "system",
        metadata: {
          nodes: importResult.convertedNodes,
          edges: importResult.edges,
          originalPlatform: platform,
          originalName: jsonData.name,
          importWarnings: importResult.warnings,
          importErrors: importResult.errors,
        },
      });

      return apiResponse({
        success: true,
        workflow,
        importSummary: {
          platform,
          totalNodes: importResult.convertedNodes.length,
          mappedNodes: importResult.nodes.filter(n => n.status !== "unknown").length,
          unknownNodes: importResult.nodes.filter(n => n.status === "unknown").length,
          warnings: importResult.warnings,
          errors: importResult.errors,
        },
      }, 201);
    }

    return apiError("未知的操作类型", 400);
  } catch (error) {
    console.error("Workflow import error:", error);
    return apiError(`导入失败: ${(error as Error).message}`, 500);
  }
}

export async function GET(request: NextRequest) {
  try {
    const url = request.nextUrl.searchParams.get("url");
    const platform = request.nextUrl.searchParams.get("platform") as "coze" | "dify" | undefined;
    const apiKey = request.nextUrl.searchParams.get("apiKey");
    const workflowId = request.nextUrl.searchParams.get("workflowId") || request.nextUrl.searchParams.get("appId");
    const baseUrl = request.nextUrl.searchParams.get("baseUrl");
    const action = request.nextUrl.searchParams.get("action") || "preview";

    if (!url && !workflowId) {
      return apiError("需要提供URL或工作流ID", 400);
    }

    let jsonData: any;

    if (url) {
      jsonData = await fetchWorkflowFromURL(url, apiKey);
    } else if (workflowId && platform) {
      if (platform === "coze") {
        if (!apiKey) {
          return apiError("导入扣子工作流需要提供API Key", 400);
        }
        jsonData = await fetchCozeWorkflow(workflowId, apiKey, baseUrl);
      } else if (platform === "dify") {
        if (!apiKey) {
          return apiError("导入Dify工作流需要提供API Key", 400);
        }
        jsonData = await fetchDifyWorkflow(workflowId, apiKey, baseUrl);
      }
    } else {
      return apiError("需要指定平台类型（coze或dify）", 400);
    }

    if (action === "preview") {
      const detectedPlatform = platform || detectPlatform(jsonData);
      
      let importResult;
      if (detectedPlatform === "coze") {
        importResult = parseCozeWorkflow(jsonData);
      } else if (detectedPlatform === "dify") {
        importResult = parseDifyWorkflow(jsonData);
      } else {
        importResult = parseAutoWorkflow(jsonData);
      }

      return apiResponse({
        success: true,
        platform: importResult.platform,
        name: importResult.name,
        description: importResult.description,
        nodes: importResult.nodes,
        edges: importResult.edges,
        warnings: importResult.warnings,
        errors: importResult.errors,
        totalNodes: importResult.nodes.length,
        mappedNodes: importResult.nodes.filter(n => n.status !== "unknown").length,
        unknownNodes: importResult.nodes.filter(n => n.status === "unknown").length,
        needsConfiguration: importResult.nodes.filter(n => n.needsConfiguration).length,
      });
    }

    if (action === "import") {
      const detectedPlatform = platform || detectPlatform(jsonData);
      
      let importResult;
      if (detectedPlatform === "coze") {
        importResult = parseCozeWorkflow(jsonData);
      } else if (detectedPlatform === "dify") {
        importResult = parseDifyWorkflow(jsonData);
      } else {
        importResult = parseAutoWorkflow(jsonData);
      }

      const workflow = await createWorkflow({
        name: jsonData.name || importResult.name,
        description: jsonData.description || importResult.description || "",
        type: "manual",
        status: "draft",
        isTemplate: false,
        createdBy: "system",
        metadata: {
          nodes: importResult.convertedNodes,
          edges: importResult.edges,
          originalPlatform: detectedPlatform,
          originalName: jsonData.name,
          importWarnings: importResult.warnings,
          importErrors: importResult.errors,
        },
      });

      return apiResponse({
        success: true,
        workflow,
        importSummary: {
          platform: detectedPlatform,
          totalNodes: importResult.convertedNodes.length,
          mappedNodes: importResult.nodes.filter(n => n.status !== "unknown").length,
          unknownNodes: importResult.nodes.filter(n => n.status === "unknown").length,
          warnings: importResult.warnings,
          errors: importResult.errors,
        },
      }, 201);
    }

    return apiError("未知的操作类型", 400);
  } catch (error) {
    console.error("Workflow fetch error:", error);
    return apiError(`获取工作流失败: ${(error as Error).message}`, 500);
  }
}