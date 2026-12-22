/**
 * 模型接入层 · 类型定义
 *
 * 设计目标（对齐 WorkBuddy 模型接入手册）：
 *   1. 统一走「外部 API 接入」，不在系统内置任何平台自带模型；
 *   2. 接入一个模型只需三步：选提供商 → 自动填充 URL/模型/能力 → 填 API Key；
 *   3. 协议差异（OpenAI 兼容 / Anthropic / Ollama 原生）收敛到适配器里，
 *      新增一种协议 = 新增一个适配器，不动调用方代码。
 */

/** 支持的接入协议 */
export type ProtocolId =
  | "openai-compatible" // OpenAI 兼容协议（绝大多数厂商与中转服务）
  | "anthropic"         // Anthropic 原生 Messages 协议
  | "ollama"            // Ollama 原生 /api/chat 协议
  | "raw";              // 自定义协议：完全按用户填写的 URL 发起请求

/** 认证方式 */
export type AuthType =
  | "bearer_token"   // Authorization: Bearer <key>
  | "api_key"        // 原样放入自定义 Header
  | "custom_header"  // 自定义 Header 名 + 值
  | "none";          // 无需认证（本地模型）

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** 接入配置：描述「怎么连上一个外部模型」 */
export interface AccessConfig {
  /** 基础地址。启用自定义协议时，这里就是最终完整地址 */
  baseUrl: string;
  /** 认证方式 */
  authType: AuthType;
  /** API Key */
  apiKey?: string;
  /** 自定义认证头名称（authType 为 custom_header/api_key 时生效） */
  authHeaderName?: string;
  /** 协议标识。缺省时按 openai-compatible 处理 */
  protocol?: ProtocolId;
  /**
   * 自定义协议开关（对应手册「自定义协议」）。
   * - false（默认）：使用协议标准路径，自动校验并补全接口地址
   * - true：直接使用填写的地址发起请求，跳过路径校验与补全
   */
  customProtocol?: boolean;
  /** 额外配置（如 Anthropic 的 anthropic-version、组织 ID 等） */
  extraConfig?: Record<string, any>;
}

/** 一次解析完成后可以直接发起请求的产物 */
export interface ResolvedRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
  /** 便于排查：说明 URL 是怎么算出来的 */
  resolvedBy: "custom-protocol" | "protocol-path" | "as-is";
  protocol: ProtocolId;
}

/** 统一解析后的响应 */
export interface ParsedResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason?: string;
}

/** 流式解析的单行结果 */
export interface ParsedChunk {
  content?: string;
  done?: boolean;
  /** 部分厂商在流末尾返回的用量统计（需请求 stream_options.include_usage） */
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * 协议适配器：把「不同厂商的协议差异」封装成统一动作。
 * 新增一种协议只需实现这个接口并注册进 PROTOCOLS。
 */
export interface ProtocolAdapter {
  id: ProtocolId;
  name: string;
  description: string;
  /** 流式时使用的请求参数 / 头差异也在 buildBody/buildHeaders 里处理 */

  /** 计算最终请求地址 */
  resolveUrl(baseUrl: string, customProtocol?: boolean): {
    url: string;
    resolvedBy: ResolvedRequest["resolvedBy"];
  };

  /** 构建请求头 */
  buildHeaders(config: AccessConfig): Record<string, string>;

  /** 构建请求体 */
  buildBody(input: {
    model: string;
    messages: LLMMessage[];
    stream: boolean;
    maxTokens?: number;
    temperature?: number;
  }): Record<string, any>;

  /** 解析非流式响应 */
  parseResponse(json: any): ParsedResponse;

  /**
   * 解析流式数据的一行。
   * 返回 null 表示该行无有效内容（心跳等），调用方忽略即可。
   */
  parseStreamLine(rawLine: string): ParsedChunk | null;
}

/** Provider 预设：手册里「选提供商 → 自动填充」的那份目录 */
export interface ProviderPreset {
  /** 提供商标识，如 deepseek / anthropic / ollama */
  id: string;
  /** 展示名 */
  name: string;
  description: string;
  website: string;
  docsUrl: string;
  /** 该提供商使用的协议 */
  protocol: ProtocolId;
  /** 默认基础地址 */
  defaultBaseUrl: string;
  authType: AuthType;
  authHeaderName?: string;
  requiresApiKey: boolean;
  /** API Key 输入框提示 */
  apiKeyPlaceholder: string;
  apiKeyHelp: string;
  /** Key 前缀，用于格式校验 */
  apiKeyPrefix?: string;
  /** 该提供商可选模型（接入时自动带出） */
  models: PresetModel[];
  /** 是否本地部署（如 Ollama），本地部署可不填 Key */
  local?: boolean;
}

/** 预设里的单个模型条目 */
export interface PresetModel {
  /** 调用时真正发给厂商的模型名 */
  modelName: string;
  /** 展示名 */
  displayName: string;
  description?: string;
  contextWindow: number;
  maxTokens: number;
  costPer1kInput: number;
  costPer1kOutput: number;
  speed: "fast" | "medium" | "slow";
  capabilities: {
    chat: boolean;
    streaming: boolean;
    functionCalling: boolean;
    vision: boolean;
    codeGeneration: boolean;
    longContext: boolean;
    reasoning: boolean;
    jsonMode: boolean;
  };
}
