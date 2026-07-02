/**
 * HTTP 请求工具
 */

import { Tool, ToolResult } from "../types";

export const httpRequestTool: Tool = {
  definition: {
    name: "http_request",
    description: "发送 HTTP 请求，支持 GET、POST、PUT、DELETE 等方法",
    parameters: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "请求的 URL 地址",
        },
        method: {
          type: "string",
          description: "HTTP 方法",
          enum: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"],
        },
        headers: {
          type: "object",
          description: "请求头，键值对格式",
        },
        body: {
          type: "string",
          description: "请求体，JSON 字符串或普通文本",
        },
        params: {
          type: "object",
          description: "URL 查询参数，键值对格式",
        },
        timeout: {
          type: "integer",
          description: "超时时间，单位毫秒。默认 30000",
        },
      },
      required: ["url"],
    },
  },
  execute: async (params): Promise<ToolResult> => {
    const startTime = Date.now();
    const { url, method = "GET", headers, body, params: queryParams, timeout = 30000 } = params;

    try {
      // 构建 URL（带查询参数）
      let finalUrl = url;
      if (queryParams && Object.keys(queryParams).length > 0) {
        const searchParams = new URLSearchParams(queryParams);
        const separator = url.includes("?") ? "&" : "?";
        finalUrl = `${url}${separator}${searchParams.toString()}`;
      }

      // 构建请求选项
      const requestOptions: RequestInit = {
        method: method,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
      };

      // 添加请求体
      if (body && method !== "GET" && method !== "HEAD") {
        requestOptions.body = typeof body === "string" ? body : JSON.stringify(body);
      }

      // 超时控制
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);
      requestOptions.signal = controller.signal;

      // 发送请求
      const response = await fetch(finalUrl, requestOptions);
      clearTimeout(timeoutId);

      // 获取响应体
      const responseText = await response.text();
      let responseData: any = responseText;

      // 尝试解析 JSON
      try {
        responseData = JSON.parse(responseText);
      } catch {
        // 不是 JSON，保持原样
      }

      return {
        success: response.ok,
        data: {
          url: finalUrl,
          method: method,
          status: response.status,
          statusText: response.statusText,
          headers: Object.fromEntries(response.headers.entries()),
          body: responseData,
          bodyText: responseText,
        },
        error: response.ok ? undefined : `HTTP ${response.status} ${response.statusText}`,
        errorType: response.ok ? undefined : "execution_error",
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: "http_request",
        },
      };
    } catch (error) {
      const errorMessage = (error as Error).message;
      let errorType: ToolResult["errorType"] = "execution_error";

      if (errorMessage.includes("timeout") || errorMessage.includes("AbortError")) {
        errorType = "timeout";
      }

      return {
        success: false,
        error: errorMessage,
        errorType: errorType,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: "http_request",
        },
      };
    }
  },
  category: "api",
  tags: ["http", "api", "request", "network"],
  timeout: 30000,
  maxRetries: 2,
};

export default httpRequestTool;
