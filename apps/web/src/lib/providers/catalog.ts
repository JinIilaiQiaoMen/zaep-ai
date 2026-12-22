/**
 * Provider 预设目录
 *
 * 对应手册「提供商接入」：选中提供商后，URL、模型列表、能力标记自动填充，
 * 用户只需补 API Key。
 *
 * 数据来源策略：
 *   - provider 级元数据（协议、默认地址、认证方式）在本文件显式声明；
 *   - 模型清单从 model-templates.ts 派生，避免两处维护同一份模型数据。
 * 新增一个提供商 = 在 PROVIDER_META 里加一条；无模板的提供商也能直接接入（手填模型名）。
 */

import { MODEL_TEMPLATES, PROVIDERS } from "../model-templates";
import type { AuthType, PresetModel, ProviderPreset, ProtocolId } from "./types";

type ProviderMeta = {
  protocol: ProtocolId;
  /** 分组：国内 / 国际 / 聚合平台 / 本地部署 */
  category: "domestic" | "international" | "platform" | "local";
  /** 覆盖 model-templates 里的默认地址（模板地址不适配协议时用） */
  baseUrl?: string;
  apiKeyPlaceholder?: string;
  apiKeyHelp?: string;
  apiKeyPrefix?: string;
};

/**
 * 提供商 → 接入协议映射。
 * 绝大多数厂商走 OpenAI 兼容，只有少数需要专属协议。
 */
const PROVIDER_META: Record<string, ProviderMeta> = {
  // ---------- 国内 ----------
  deepseek: { protocol: "openai-compatible", category: "domestic", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 DeepSeek 开放平台创建 API Key" },
  kimi: { protocol: "openai-compatible", category: "domestic", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 Moonshot 开放平台创建 API Key" },
  moonshot: { protocol: "openai-compatible", category: "domestic", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 Moonshot 开放平台创建 API Key" },
  qwen: { protocol: "openai-compatible", category: "domestic", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在阿里云百炼控制台创建 API Key" },
  doubao: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在火山方舟控制台创建 API Key" },
  zhipu: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在智谱开放平台创建 API Key" },
  wenxin: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在百度千帆控制台创建 API Key" },
  minimax: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在 MiniMax 开放平台创建 API Key" },
  baichuan: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在百川智能平台创建 API Key" },
  yi: { protocol: "openai-compatible", category: "domestic", apiKeyHelp: "在零一万物平台创建 API Key" },

  // ---------- 国际 ----------
  openai: { protocol: "openai-compatible", category: "international", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 OpenAI 平台创建 API Key" },
  anthropic: { protocol: "anthropic", category: "international", apiKeyPrefix: "sk-ant-", apiKeyPlaceholder: "sk-ant-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 Anthropic Console 创建 API Key" },
  google: { protocol: "openai-compatible", category: "international", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", apiKeyHelp: "在 Google AI Studio 创建 API Key" },
  xai: { protocol: "openai-compatible", category: "international", apiKeyHelp: "在 xAI 控制台创建 API Key" },
  mistral: { protocol: "openai-compatible", category: "international", apiKeyHelp: "在 Mistral 控制台创建 API Key" },
  cohere: { protocol: "openai-compatible", category: "international", apiKeyHelp: "在 Cohere 控制台创建 API Key" },
  meta: { protocol: "openai-compatible", category: "international", apiKeyHelp: "通过聚合平台调用 Llama 系列" },

  // ---------- 聚合平台 / 中转 ----------
  siliconflow: { protocol: "openai-compatible", category: "platform", apiKeyPrefix: "sk-", apiKeyPlaceholder: "sk-xxxxxxxxxxxxxxxx", apiKeyHelp: "在硅基流动控制台创建 API Key" },
  openrouter: { protocol: "openai-compatible", category: "platform", apiKeyPrefix: "sk-or-", apiKeyPlaceholder: "sk-or-v1-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 OpenRouter 创建 API Key" },
  together: { protocol: "openai-compatible", category: "platform", apiKeyHelp: "在 Together AI 创建 API Key" },
  groq: { protocol: "openai-compatible", category: "platform", apiKeyPrefix: "gsk_", apiKeyPlaceholder: "gsk_xxxxxxxxxxxxxxxx", apiKeyHelp: "在 Groq 控制台创建 API Key" },
  deepinfra: { protocol: "openai-compatible", category: "platform", apiKeyHelp: "在 DeepInfra 创建 API Key" },
  nvidia: { protocol: "openai-compatible", category: "platform", apiKeyPrefix: "nvapi-", apiKeyPlaceholder: "nvapi-xxxxxxxxxxxxxxxx", apiKeyHelp: "在 NVIDIA NIM 创建 API Key" },
  replicate: { protocol: "openai-compatible", category: "platform", apiKeyPrefix: "r8_", apiKeyHelp: "在 Replicate 创建 API Token" },
  azure: { protocol: "openai-compatible", category: "platform", apiKeyHelp: "Azure OpenAI 需填写资源端点与部署名" },
  aws: { protocol: "openai-compatible", category: "platform", apiKeyHelp: "AWS Bedrock 需通过兼容层代理" },

  // ---------- 本地部署 ----------
  ollama: { protocol: "ollama", category: "local", baseUrl: "http://localhost:11434", apiKeyHelp: "本地部署无需 API Key" },
};

/** 把 model-templates 的模板转成预设模型条目 */
function toPresetModel(t: (typeof MODEL_TEMPLATES)[number]): PresetModel {
  return {
    modelName: t.modelName,
    displayName: t.name,
    description: t.description,
    contextWindow: t.contextWindow,
    maxTokens: t.maxTokens,
    costPer1kInput: t.costPer1kInput,
    costPer1kOutput: t.costPer1kOutput,
    speed: t.speed,
    capabilities: t.capabilities,
  };
}

/** 完整预设目录（惰性构建并缓存） */
let cache: ProviderPreset[] | null = null;

export function listPresets(): ProviderPreset[] {
  if (cache) return cache;

  const presets: ProviderPreset[] = Object.values(PROVIDERS).map((p: any) => {
    const meta = PROVIDER_META[p.id] || { protocol: "openai-compatible" as ProtocolId, category: "platform" as const };
    const models = MODEL_TEMPLATES.filter(t => t.provider === p.id).map(toPresetModel);
    const firstTpl = MODEL_TEMPLATES.find(t => t.provider === p.id);

    return {
      id: p.id,
      name: p.name,
      description: p.description,
      website: p.website,
      docsUrl: p.docsUrl,
      protocol: meta.protocol,
      defaultBaseUrl: meta.baseUrl || p.defaultEndpoint,
      authType: (p.authType || "bearer_token") as AuthType,
      authHeaderName: p.authHeaderName,
      requiresApiKey: p.requiresApiKey !== false && meta.protocol !== "ollama",
      apiKeyPlaceholder: meta.apiKeyPlaceholder || firstTpl?.apiKeyPlaceholder || "请输入 API Key",
      apiKeyHelp: meta.apiKeyHelp || firstTpl?.apiKeyHelp || `在 ${p.name} 开放平台获取 API Key`,
      apiKeyPrefix: meta.apiKeyPrefix || firstTpl?.apiKeyPrefix,
      models,
      local: meta.protocol === "ollama" || meta.category === "local",
    };
  });

  // 自定义接入：不在任何预设里，完全手填
  presets.push({
    id: "custom",
    name: "自定义 / Custom",
    description: "服务不在列表中时，手动填写地址、API Key 与模型名",
    website: "",
    docsUrl: "",
    protocol: "openai-compatible",
    defaultBaseUrl: "",
    authType: "bearer_token",
    requiresApiKey: true,
    apiKeyPlaceholder: "请输入 API Key",
    apiKeyHelp: "按你的服务商要求填写",
    models: [],
  });

  cache = presets;
  return presets;
}

/** 按分组返回目录（供 UI 分组展示） */
export function listPresetsByCategory(): Record<string, ProviderPreset[]> {
  const grouped: Record<string, ProviderPreset[]> = {
    domestic: [],
    international: [],
    platform: [],
    local: [],
  };
  for (const preset of listPresets()) {
    const meta = PROVIDER_META[preset.id];
    const key = meta?.category || (preset.id === "custom" ? "platform" : "platform");
    grouped[key].push(preset);
  }
  return grouped;
}

/** 取单个预设 */
export function getPreset(id: string): ProviderPreset | undefined {
  return listPresets().find(p => p.id === id);
}

/** 取预设里的某个模型条目 */
export function getPresetModel(providerId: string, modelName: string): PresetModel | undefined {
  return getPreset(providerId)?.models.find(m => m.modelName === modelName);
}
