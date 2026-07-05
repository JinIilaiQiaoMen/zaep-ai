/**
 * 统一 LLM 客户端 - 替代 Coze SDK
 *
 * 支持多种 LLM 后端：
 * - Ollama (本地)
 * - DeepSeek
 * - OpenAI 兼容 API
 * - 其他 OpenAI 兼容服务
 */

export interface LLMConfig {
  endpoint: string;
  apiKey?: string;
  model: string;
  authType?: "bearer_token" | "api_key" | "none";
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
  private isOllama: boolean;

  constructor(config: LLMConfig) {
    this.config = config;
    this.isOllama = config.endpoint.includes("localhost:11434") ||
                   config.endpoint.includes("ollama");
  }

  getModel(): string {
    return this.config.model;
  }

  async chat(messages: LLMMessage[]): Promise<LLMResponse> {
    const apiUrl = this.isOllama && !this.config.endpoint.endsWith("/api/chat")
      ? `${this.config.endpoint}/api/chat`
      : this.config.endpoint;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (!this.isOllama && this.config.apiKey) {
      const authValue = this.config.authType === "api_key"
        ? this.config.apiKey
        : this.config.apiKey;
      headers["Authorization"] = `Bearer ${authValue}`;
    }

    const requestBody: any = {
      model: this.config.model,
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      stream: false,
    };

    const response = await fetch(apiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw new Error(`LLM API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    const content = data.choices?.[0]?.message?.content ||
                   data.message?.content ||
                   data.content ||
                   "";

    return {
      content,
      usage: data.usage ? {
        promptTokens: data.usage.prompt_tokens || 0,
        completionTokens: data.usage.completion_tokens || 0,
        totalTokens: data.usage.total_tokens || 0,
      } : undefined,
      finishReason: data.choices?.[0]?.finish_reason,
    };
  }

  async *chatStream(messages: LLMMessage[]): AsyncGenerator<StreamChunk> {
    const apiUrl = this.isOllama && !this.config.endpoint.endsWith("/api/chat")
      ? `${this.config.endpoint}/api/chat`
      : this.config.endpoint;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (!this.isOllama && this.config.apiKey) {
      headers["Authorization"] = `Bearer ${this.config.apiKey}`;
    }

    const requestBody: any = {
      model: this.config.model,
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      stream: true,
    };

    const response = await fetch(apiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
    });

    if (!response.ok || !response.body) {
      throw new Error(`LLM API error: ${response.status} ${response.statusText}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split("\n");

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6);
          if (data === "[DONE]") {
            yield { content: "", done: true };
            return;
          }

          try {
            const parsed = JSON.parse(data);

            if (this.isOllama) {
              if (parsed.message?.content) {
                yield { content: parsed.message.content, done: false };
              }
              if (parsed.done) {
                yield { content: "", done: true };
                return;
              }
            } else {
              if (parsed.choices?.[0]?.delta?.content) {
                yield { content: parsed.choices[0].delta.content, done: false };
              }
              if (parsed.choices?.[0]?.finish_reason) {
                yield { content: "", done: true };
                return;
              }
            }
          } catch (e) {
            // 忽略解析错误
          }
        }
      }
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
  };
}

/**
 * 创建 LLM 客户端
 * 优先从模型注册中心获取活跃模型配置，其次使用传入的 config，最后回退到环境变量
 */
export function createLLMClient(config?: Partial<LLMConfig>): LLMClient {
  let fullConfig: LLMConfig;

  if (config && config.endpoint && config.apiKey) {
    // 如果传入了完整配置（含 apiKey），直接使用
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
