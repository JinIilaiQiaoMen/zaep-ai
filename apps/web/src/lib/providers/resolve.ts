/**
 * 接入解析：把「用户填的配置」变成「可以直接发出的请求」
 *
 * 这里是全系统唯一的地址计算入口——此前 model-registry 与 llm-client 各有一套
 * 补全逻辑且互相打架（把已完整的 /v1/chat/completions 再拼一次后缀导致 404），
 * 现在统一收敛到协议适配器。
 */

import { getProtocol, normalizeAuthType } from "./protocols";
import type { AccessConfig, LLMMessage, ParsedChunk, ParsedResponse, ResolvedRequest } from "./types";

export interface BuildRequestInput {
  model: string;
  messages: LLMMessage[];
  stream: boolean;
  maxTokens?: number;
  temperature?: number;
}

/** 计算最终请求地址（不拼请求体，供 UI 预览与连通性检查用） */
export function resolveUrl(config: AccessConfig): { url: string; resolvedBy: ResolvedRequest["resolvedBy"]; protocol: string } {
  // 显式声明 raw 协议 = 永久自定义协议
  const protocolId = config.protocol === "raw" ? "raw" : config.protocol;
  const adapter = getProtocol(protocolId);
  const result = adapter.resolveUrl(config.baseUrl, config.customProtocol);
  return { ...result, protocol: adapter.id };
}

/** 构建完整请求（地址 + 头 + 体） */
export function buildRequest(config: AccessConfig, input: BuildRequestInput): ResolvedRequest {
  const protocolId = config.protocol === "raw" ? "raw" : config.protocol;
  const adapter = getProtocol(protocolId);
  const { url, resolvedBy } = adapter.resolveUrl(config.baseUrl, config.customProtocol);

  return {
    url,
    headers: adapter.buildHeaders({
      ...config,
      authType: normalizeAuthType(config.authType),
    }),
    body: JSON.stringify(adapter.buildBody(input)),
    resolvedBy,
    protocol: adapter.id,
  };
}

/** 解析非流式响应 */
export function parseResponse(config: AccessConfig, json: any): ParsedResponse {
  return getProtocol(config.protocol).parseResponse(json);
}

/** 解析流式单行 */
export function parseStreamLine(config: AccessConfig, rawLine: string): ParsedChunk | null {
  return getProtocol(config.protocol).parseStreamLine(rawLine);
}

/**
 * 把持久化的模型配置字段收敛成 AccessConfig。
 * 兼容历史数据：没有 protocol 字段的老配置按 openai-compatible 处理。
 */
export function toAccessConfig(model: {
  endpoint: string;
  authType?: string;
  apiKey?: string;
  authHeader?: string;
  protocol?: string;
  customProtocol?: boolean;
  extraConfig?: Record<string, any>;
}): AccessConfig {
  return {
    baseUrl: model.endpoint || "",
    authType: normalizeAuthType(model.authType),
    apiKey: model.apiKey,
    authHeaderName: model.authHeader || undefined,
    protocol: (model.protocol as AccessConfig["protocol"]) || "openai-compatible",
    customProtocol: model.customProtocol === true,
    extraConfig: model.extraConfig,
  };
}

/** 校验 API Key 格式（只做前缀提示，不做联网验证） */
export function validateKeyFormat(preset: { apiKeyPrefix?: string }, apiKey: string): { valid: boolean; message: string } {
  if (!apiKey || !apiKey.trim()) {
    return { valid: false, message: "请输入 API Key" };
  }
  const prefix = preset.apiKeyPrefix;
  if (prefix && !apiKey.trim().startsWith(prefix)) {
    return {
      valid: false,
      message: `API Key 格式看起来不对，${prefix} 开头的 Key 才对（如果你的 Key 确实可用，可忽略此提示）`,
    };
  }
  return { valid: true, message: "API Key 格式校验通过" };
}
