/**
 * LLM API 后端代理
 *
 * 所有 LLM API 调用都通过此代理，确保 API Key 不暴露在前端
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getActiveLLMConfig } from "@/lib/model-registry";
import { buildRequest } from "@/lib/providers/resolve";
import { rateLimit } from "@/lib/api-security";
import { getUserFromRequest } from "@/lib/auth";
import { logger } from "@/lib/logger";

function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim() : "unknown";
}

async function checkAuth(request: NextRequest): Promise<{ user: any | null; error: NextResponse | null }> {
  const user = await getUserFromRequest(request);
  
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "未授权：请先登录" },
        { status: 401 }
      ),
    };
  }
  
  return { user, error: null };
}

/**
 * POST /api/proxy/llm
 * LLM API 统一代理接口
 */
export async function POST(request: NextRequest) {
  const authResult = await checkAuth(request);
  if (authResult.error) {
    return authResult.error;
  }

  const rateLimitResult = await rateLimit({ windowMs: 60000, maxRequests: 60 })(request);
  if (!rateLimitResult.allowed) {
    return NextResponse.json(
      { error: "请求过于频繁，请稍后再试", retryAfter: Math.ceil(rateLimitResult.resetIn / 1000) },
      { status: 429, headers: { "Retry-After": Math.ceil(rateLimitResult.resetIn / 1000).toString() } }
    );
  }

  try {
    const body = await parseBody(request);
    const { messages, model, temperature, max_tokens, stream } = body;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "无效的请求参数" },
        { status: 400 }
      );
    }

    // 获取 LLM 配置（通过 AI 能力中台）
    const config = getActiveLLMConfig();
    const targetModel = model || config.model;

    /**
     * 统一走接入层（lib/providers）：地址补全、认证头、请求体都由协议适配器处理。
     * 此前这里靠 URL 关键字猜后端，且只给 Ollama 补路径，
     * 云端模型被规范化为基础地址后会打到根路径（404）。
     */
    const protocol = (config as any).protocol || "openai-compatible";
    const access = {
      baseUrl: config.endpoint,
      authType: (config.authType || "bearer_token") as any,
      apiKey: config.apiKey,
      authHeaderName: (config as any).authHeaderName,
      protocol,
      customProtocol: (config as any).customProtocol === true,
    };

    const req = buildRequest(access, {
      model: targetModel,
      messages,
      stream: stream || false,
      temperature,
      maxTokens: max_tokens,
    });

    const apiUrl = req.url;

    // 发起请求
    const response = await fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: req.body,
    });

    if (!response.ok) {
      await response.text().catch(() => "");
      logger.error("LLM API 请求失败", { status: response.status, endpoint: apiUrl.replace(/\?.*$/, '') });
      return NextResponse.json(
        { error: `LLM API 错误: ${response.status}` },
        { status: response.status }
      );
    }

    // 如果是流式响应
    if (stream) {
      const stream = new ReadableStream({
        async start(controller) {
          const reader = response.body?.getReader();
          const decoder = new TextDecoder();

          if (!reader) {
            controller.close();
            return;
          }

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;

              const chunk = decoder.decode(value);
              controller.enqueue(value);
            }
          } catch (error) {
            console.error("Stream error:", error);
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          "Connection": "keep-alive",
        },
      });
    }

    // 非流式响应
    const data = await response.json();
    return NextResponse.json(data);

  } catch (error) {
    console.error("Proxy error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "代理请求失败" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/proxy/llm/models
 * 获取可用的模型列表
 */
export async function GET(request: NextRequest) {
  const authResult = await checkAuth(request);
  if (authResult.error) {
    return authResult.error;
  }

  try {
    const config = getActiveLLMConfig();
    const protocol = (config as any).protocol || "openai-compatible";

    // Ollama 原生协议可直接拉取本地已安装的模型清单
    if (protocol === "ollama") {
      const base = String(config.endpoint).replace(/\/+$/, "");
      const root = base.replace(/\/(v1|api\/chat)$/i, "");
      const response = await fetch(`${root}/api/tags`).catch(() => null);
      if (response?.ok) {
        const data = await response.json().catch(() => null);
        if (data?.models) {
          return NextResponse.json({
            success: true,
            models: data.models,
            provider: "ollama",
          });
        }
      }
    }

    // 返回配置的模型
    return NextResponse.json({
      success: true,
      models: [{
        name: config.model,
        provider: protocol,
      }],
      provider: protocol,
    });

  } catch (error) {
    console.error("Models fetch error:", error);
    return NextResponse.json(
      { error: "获取模型列表失败" },
      { status: 500 }
    );
  }
}
