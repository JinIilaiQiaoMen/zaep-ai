/**
 * 协议适配器注册表
 *
 * 这是「接入结构清晰、便于扩展」的关键：
 * 不同厂商的协议差异（路径、认证头、请求体、流式格式）全部收敛在这里。
 * 增加一种新协议 = 在这里加一个适配器，调用方（LLMClient）无需改动。
 */

import type {
  AccessConfig,
  AuthType,
  LLMMessage,
  ParsedChunk,
  ParsedResponse,
  ProtocolAdapter,
  ProtocolId,
} from "./types";

/** 去掉末尾多余斜杠 */
function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

/** 判断地址是否已指向会话类接口（说明用户已填完整路径） */
function isChatEndpoint(url: string): boolean {
  return /\/(chat\/completions|api\/chat|messages)$/i.test(trimSlash(url));
}

function bearerHeaders(config: AccessConfig): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!config.apiKey) return headers;

  if (config.authType === "custom_header" || config.authType === "api_key") {
    headers[config.authHeaderName || "Authorization"] = config.apiKey;
  } else if (config.authType === "bearer_token") {
    headers["Authorization"] = `Bearer ${config.apiKey}`;
  }
  return headers;
}

/** SSE 与裸 JSON 通用的取 payload 逻辑 */
function extractPayload(rawLine: string): string | null {
  const line = rawLine.trim();
  if (!line) return null;
  // OpenAI 兼容：data: {...}
  if (line.startsWith("data:")) return line.slice(5).trim();
  // Ollama 原生：整行就是 JSON
  if (line.startsWith("{")) return line;
  return null;
}

// ==================== OpenAI 兼容协议 ====================
/**
 * 覆盖绝大多数厂商与中转服务。
 * 标准路径：{base}/v1/chat/completions
 */
const openaiCompatible: ProtocolAdapter = {
  id: "openai-compatible",
  name: "OpenAI 兼容",
  description: "标准 /v1/chat/completions 接口，覆盖绝大多数厂商与中转服务",

  resolveUrl(baseUrl, customProtocol) {
    // 自定义协议：直接用填写的地址，不做任何补全
    if (customProtocol) return { url: trimSlash(baseUrl), resolvedBy: "custom-protocol" };

    const base = trimSlash(baseUrl);
    // 已填完整会话路径：原样使用，绝不再追加
    if (isChatEndpoint(base)) return { url: base, resolvedBy: "as-is" };
    // 已带 /v1：只补 /chat/completions
    if (/\/v\d+$/i.test(base)) return { url: `${base}/chat/completions`, resolvedBy: "protocol-path" };
    return { url: `${base}/v1/chat/completions`, resolvedBy: "protocol-path" };
  },

  buildHeaders: bearerHeaders,

  buildBody({ model, messages, stream, maxTokens, temperature }) {
    return {
      model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      stream,
      // 流式请求显式索要用量统计：OpenAI 兼容厂商默认不返回 usage，
      // 拿不到 usage 就无法按任务核算 token 成本
      ...(stream ? { stream_options: { include_usage: true } } : {}),
      ...(typeof maxTokens === "number" ? { max_tokens: maxTokens } : {}),
      ...(typeof temperature === "number" ? { temperature } : {}),
    };
  },

  parseResponse(json) {
    return {
      content: json?.choices?.[0]?.message?.content ?? json?.content ?? "",
      usage: json?.usage
        ? {
            promptTokens: json.usage.prompt_tokens ?? 0,
            completionTokens: json.usage.completion_tokens ?? 0,
            totalTokens: json.usage.total_tokens ?? 0,
          }
        : undefined,
      finishReason: json?.choices?.[0]?.finish_reason,
    };
  },

  parseStreamLine(rawLine) {
    const payload = extractPayload(rawLine);
    if (!payload || payload === "[DONE]") {
      return payload === "[DONE]" ? { done: true } : null;
    }
    let parsed: any;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return null;
    }
    const delta = parsed?.choices?.[0]?.delta?.content;
    const chunk: ParsedChunk = {};
    if (typeof delta === "string" && delta) chunk.content = delta;
    if (parsed?.choices?.[0]?.finish_reason) chunk.done = true;
    if (parsed?.usage) {
      chunk.usage = {
        promptTokens: parsed.usage.prompt_tokens ?? 0,
        completionTokens: parsed.usage.completion_tokens ?? 0,
        totalTokens: parsed.usage.total_tokens ?? 0,
      };
    }
    return chunk.content || chunk.done || chunk.usage ? chunk : null;
  },
};

// ==================== Anthropic 原生协议 ====================
/**
 * 路径：{base}/messages
 * 认证：x-api-key + anthropic-version
 * 响应：content[].text，system 走顶层字段而非 messages
 */
const anthropic: ProtocolAdapter = {
  id: "anthropic",
  name: "Anthropic Messages",
  description: "Anthropic 原生 /messages 接口，使用 x-api-key 与 anthropic-version 头",

  resolveUrl(baseUrl, customProtocol) {
    if (customProtocol) return { url: trimSlash(baseUrl), resolvedBy: "custom-protocol" };

    const base = trimSlash(baseUrl);
    if (isChatEndpoint(base)) return { url: base, resolvedBy: "as-is" };
    if (/\/v\d+$/i.test(base)) return { url: `${base}/messages`, resolvedBy: "protocol-path" };
    return { url: `${base}/v1/messages`, resolvedBy: "protocol-path" };
  },

  buildHeaders(config) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "anthropic-version": config.extraConfig?.apiVersion || "2023-06-01",
    };
    if (config.apiKey) {
      headers[config.authHeaderName || "x-api-key"] = config.apiKey;
    }
    return headers;
  },

  buildBody({ model, messages, stream, maxTokens, temperature }) {
    // Anthropic 的 system 是顶层字段，不能混进 messages
    const systemParts = messages.filter(m => m.role === "system").map(m => m.content);
    const rest = messages
      .filter(m => m.role !== "system")
      .map(m => ({ role: m.role, content: m.content }));

    return {
      model,
      messages: rest.length ? rest : [{ role: "user", content: " " }],
      stream,
      max_tokens: maxTokens ?? 4096,
      ...(systemParts.length ? { system: systemParts.join("\n\n") } : {}),
      ...(typeof temperature === "number" ? { temperature } : {}),
    };
  },

  parseResponse(json) {
    const blocks = json?.content;
    let content = "";
    if (Array.isArray(blocks)) {
      content = blocks
        .filter((b: any) => b?.type === "text")
        .map((b: any) => b?.text ?? "")
        .join("");
    } else if (typeof json?.content === "string") {
      content = json.content;
    }
    return {
      content,
      usage: json?.usage
        ? {
            promptTokens: json.usage.input_tokens ?? 0,
            completionTokens: json.usage.output_tokens ?? 0,
            totalTokens: (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0),
          }
        : undefined,
      finishReason: json?.stop_reason,
    };
  },

  parseStreamLine(rawLine) {
    const payload = extractPayload(rawLine);
    if (!payload) return null;
    let parsed: any;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return null;
    }

    const chunk: ParsedChunk = {};
    // content_block_delta: 增量文本
    if (parsed?.type === "content_block_delta" && typeof parsed?.delta?.text === "string") {
      chunk.content = parsed.delta.text;
    }
    // message_delta 带 stop_reason，表示结束
    if (parsed?.type === "message_delta" || parsed?.type === "message_stop") {
      chunk.done = true;
    }
    if (parsed?.stop_reason) chunk.done = true;

    return chunk.content || chunk.done ? chunk : null;
  },
};

// ==================== Ollama 原生协议 ====================
/**
 * 路径：{base}/api/chat
 * 无需认证；流式是每行一个裸 JSON（没有 data: 前缀）
 */
const ollama: ProtocolAdapter = {
  id: "ollama",
  name: "Ollama 原生",
  description: "Ollama 本地服务 /api/chat 接口，无需认证，流式为裸 JSON 行",

  resolveUrl(baseUrl, customProtocol) {
    if (customProtocol) return { url: trimSlash(baseUrl), resolvedBy: "custom-protocol" };

    const base = trimSlash(baseUrl);
    if (isChatEndpoint(base)) return { url: base, resolvedBy: "as-is" };
    return { url: `${base}/api/chat`, resolvedBy: "protocol-path" };
  },

  buildHeaders() {
    return { "Content-Type": "application/json" };
  },

  buildBody({ model, messages, stream, temperature }) {
    return {
      model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      stream,
      ...(typeof temperature === "number" ? { options: { temperature } } : {}),
    };
  },

  parseResponse(json) {
    return {
      content: json?.message?.content ?? json?.response ?? "",
      usage: json?.prompt_eval_count != null
        ? {
            promptTokens: json.prompt_eval_count ?? 0,
            completionTokens: json.eval_count ?? 0,
            totalTokens: (json.prompt_eval_count ?? 0) + (json.eval_count ?? 0),
          }
        : undefined,
      finishReason: json?.done_reason,
    };
  },

  parseStreamLine(rawLine) {
    const payload = extractPayload(rawLine);
    if (!payload) return null;
    let parsed: any;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return null;
    }

    const chunk: ParsedChunk = {};
    const delta = parsed?.message?.content;
    if (typeof delta === "string" && delta) chunk.content = delta;
    if (parsed?.done) chunk.done = true;

    return chunk.content || chunk.done ? chunk : null;
  },
};

// ==================== 自定义协议（raw） ====================
/**
 * 始终按用户填写的地址发起请求，不补全、不校验路径。
 * 适用于经过网关/代理封装的非标准地址。
 * 请求体与解析沿用 OpenAI 兼容格式（绝大多数网关都转发这种格式）。
 */
const raw: ProtocolAdapter = {
  id: "raw",
  name: "自定义协议",
  description: "完全按填写的地址发起请求，跳过路径校验与补全",

  resolveUrl(baseUrl) {
    return { url: trimSlash(baseUrl), resolvedBy: "custom-protocol" };
  },

  buildHeaders: bearerHeaders,

  buildBody: openaiCompatible.buildBody,
  parseResponse: openaiCompatible.parseResponse,
  parseStreamLine: openaiCompatible.parseStreamLine,
};

/** 协议注册表：新增协议在这里登记 */
export const PROTOCOLS: Record<ProtocolId, ProtocolAdapter> = {
  "openai-compatible": openaiCompatible,
  anthropic,
  ollama,
  raw,
};

/** 取适配器，未知协议回退到 OpenAI 兼容 */
export function getProtocol(id?: string): ProtocolAdapter {
  return PROTOCOLS[(id as ProtocolId) || "openai-compatible"] || openaiCompatible;
}

/** 供 UI 展示的协议列表 */
export function listProtocols(): Array<{
  id: ProtocolId;
  name: string;
  description: string;
}> {
  return Object.values(PROTOCOLS).map(p => ({ id: p.id, name: p.name, description: p.description }));
}

/** 归一化认证类型，兼容历史配置里的各种写法 */
export function normalizeAuthType(raw?: string): AuthType {
  switch (raw) {
    case "api_key":
    case "custom_header":
    case "none":
      return raw;
    case "bearer_token":
    default:
      return "bearer_token";
  }
}
