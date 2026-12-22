/**
 * 统一 LLM 客户端
 *
 * 所有对外部模型的调用都经过「协议适配器」（见 lib/providers/protocols.ts）：
 *   - 地址补全、认证头、请求体、响应解析、流式解析的差异全部收敛在适配器里；
 *   - 这里只负责发请求和把结果吐出去，新增协议不需要改本文件。
 *
 * 接入策略：统一走外部 API 接入，系统不内置任何平台自带模型。
 */

import { buildRequest, parseResponse, parseStreamLine } from "./providers/resolve";
import { normalizeAuthType } from "./providers/protocols";
import type { AccessConfig, LLMMessage as ProviderMessage, ProtocolId } from "./providers/types";

export interface LLMConfig {
  endpoint: string;
  apiKey?: string;
  model: string;
  authType?: "bearer_token" | "api_key" | "none";
  /**
   * 后端提供方标识（如 "ollama" / "deepseek" / "openai"）。
   * 仅用于展示与日志，不再参与协议判定。
   */
  provider?: string;
  /** 接入协议，缺省 openai-compatible */
  protocol?: ProtocolId;
  /** 自定义协议开关：true 时直接使用 endpoint，不做路径补全 */
  customProtocol?: boolean;
  /** 自定义认证头名称 */
  authHeaderName?: string;
  /** 额外配置（如 Anthropic 的 anthropic-version） */
  extraConfig?: Record<string, any>;
}

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason?: string;
}

export interface StreamChunk {
  content: string;
  done: boolean;
}

export class LLMClient {
  private config: LLMConfig;

  constructor(config: LLMConfig) {
    this.config = config;
  }

  getModel(): string {
    return this.config.model;
  }

  /** 收敛成协议层需要的接入配置 */
  private access(): AccessConfig {
    return {
      baseUrl: this.config.endpoint,
      authType: normalizeAuthType(this.config.authType),
      apiKey: this.config.apiKey,
      authHeaderName: this.config.authHeaderName,
      protocol: this.config.protocol || "openai-compatible",
      customProtocol: this.config.customProtocol === true,
      extraConfig: this.config.extraConfig,
    };
  }

  async chat(
    messages: LLMMessage[],
    options?: { maxTokens?: number; temperature?: number }
  ): Promise<LLMResponse> {
    const access = this.access();
    const req = buildRequest(access, {
      model: this.config.model,
      messages: messages as ProviderMessage[],
      stream: false,
      maxTokens: options?.maxTokens,
      temperature: options?.temperature,
    });

    const response = await fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: req.body,
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `LLM API error: ${response.status} ${response.statusText}${detail ? ` - ${detail.slice(0, 300)}` : ""}`
      );
    }

    return parseResponse(access, await response.json());
  }

  async *chatStream(
    messages: LLMMessage[],
    options?: { maxTokens?: number; temperature?: number }
  ): AsyncGenerator<StreamChunk> {
    const access = this.access();
    const req = buildRequest(access, {
      model: this.config.model,
      messages: messages as ProviderMessage[],
      stream: true,
      maxTokens: options?.maxTokens,
      temperature: options?.temperature,
    });

    const response = await fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: req.body,
    });

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `LLM API error: ${response.status} ${response.statusText}${detail ? ` - ${detail.slice(0, 300)}` : ""}`
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      // 最后一段可能不完整，留到下一轮
      buffer = lines.pop() || "";

      for (const line of lines) {
        const parsed = parseStreamLine(access, line);
        if (!parsed) continue;
        if (parsed.content) yield { content: parsed.content, done: false };
        if (parsed.done) {
          yield { content: "", done: true };
          return;
        }
      }
    }

    // 收尾：处理可能残留的最后一行
    if (buffer.trim()) {
      const parsed = parseStreamLine(access, buffer);
      if (parsed?.content) yield { content: parsed.content, done: false };
    }

    yield { content: "", done: true };
  }
}

export function getLLMConfigFromEnv(): LLMConfig {
  // 优先从 AI 能力中台获取配置
  try {
    const { getActiveLLMConfig } = require('./model-registry');
    const registryConfig = getActiveLLMConfig();
    if (registryConfig) {
      return registryConfig;
    }
  } catch {
    // 中台不可用时回退到环境变量
  }

  return {
    endpoint: process.env.LLM_API_URL || "http://localhost:11434",
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || "qwen2.5:7b",
    authType: (process.env.LLM_AUTH_TYPE as "bearer_token" | "api_key" | "none") || "none",
    protocol: (process.env.LLM_PROTOCOL as ProtocolId) || "ollama",
  };
}

/**
 * 创建 LLM 客户端
 * 优先从模型注册中心获取活跃模型配置，其次使用传入的 config，最后回退到环境变量
 */
export function createLLMClient(config?: Partial<LLMConfig>): LLMClient {
  let fullConfig: LLMConfig;

  if (config && config.endpoint) {
    // 调用方显式给了接入地址就以它为准（含调用方刚水合好的中台配置），
    // 不再二次读同步缓存，避免又被打回本地兜底地址
    fullConfig = { ...getLLMConfigFromEnv(), ...config };
  } else {
    // 从 AI 能力中台获取
    try {
      const { getActiveLLMConfig } = require('./model-registry');
      const registryConfig = getActiveLLMConfig();
      // 中台有活跃模型就使用（支持 authType=none 的本地模型如 Ollama）
      if (registryConfig) {
        fullConfig = { ...registryConfig, ...config };
      } else {
        fullConfig = { ...getLLMConfigFromEnv(), ...config };
      }
    } catch {
      // 中台不可用时回退到环境变量
      fullConfig = { ...getLLMConfigFromEnv(), ...config };
    }
  }

  return new LLMClient(fullConfig);
}

export default LLMClient;
