/**
 * 模型注册中心
 * 
 * 这是模型管理与所有 AI 调用之间的桥梁。
 * 所有需要调用 AI 的模块都通过这里获取当前生效的模型配置。
 */

import { getActiveModel, getModelById, loadModels, resolveApiKey, hydrateAiModelStore, type AIModel } from './ai-model-store';
import { toAccessConfig, resolveUrl } from './providers/resolve';
import type { LLMConfig } from './llm-client';

/**
 * 将 AIModel 转换为 LLMConfig（供 LLMClient 使用）
 *
 * 地址计算统一交给协议层（providers/resolve），不再在这里做字符串嗅探：
 *   - 此前靠 endpoint 里有没有 "localhost:11434"/"ollama" 猜后端，
 *     既猜不准，也会把已写全的 "/v1/chat/completions" 再拼一次后缀造成 404；
 *   - Anthropic 这类非 OpenAI 兼容协议更是完全走不通。
 */
export function modelToLLMConfig(model: AIModel): LLMConfig {
  const access = toAccessConfig(model);
  const { url } = resolveUrl(access);

  return {
    endpoint: url,
    apiKey: resolveApiKey(model),
    model: model.modelName,
    authType: model.authType as 'bearer_token' | 'api_key' | 'none',
    // 显式声明提供方，避免 LLMClient 靠 URL 关键字猜测后端类型
    provider: model.provider,
    // 协议与自定义协议开关透传给客户端，由其选择对应的协议适配器
    protocol: access.protocol,
    customProtocol: access.customProtocol,
    authHeaderName: model.authHeader,
    extraConfig: model.extraConfig,
  };
}

/**
 * 获取当前生效的 LLM 配置
 * 优先从 AI 能力中台获取活跃模型，回退到环境变量
 *
 * 支持无需认证的本地模型（如 Ollama，authType='none'）
 */
export function getActiveLLMConfig(): LLMConfig {
  const model = getActiveModel();
  // 活跃模型有效条件：status=active 且（有可用 apiKey（含环境变量解析）或 authType=none）
  // authType=none 适用于 Ollama 等本地模型，无需 apiKey
  if (model && model.status === 'active') {
    const isNoAuth = model.authType === 'none' || !model.authType;
    if (resolveApiKey(model) || isNoAuth) {
      return modelToLLMConfig(model);
    }
  }

  // 回退到环境变量
  return {
    endpoint: process.env.LLM_API_URL || 'http://localhost:11434',
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || 'qwen2.5:7b',
    authType: (process.env.LLM_AUTH_TYPE as 'bearer_token' | 'api_key' | 'none') || 'none',
  };
}

/**
 * 获取当前生效的模型信息（含完整元数据）
 */
export function getActiveModelInfo(): AIModel | null {
  return getActiveModel();
}

/**
 * 等待模型配置从数据库水合完成后再取生效配置。
 *
 * loadModels() 是同步的，冷启动后第一次调用会先返回 DEFAULT_MODELS：
 * 此时若 apiKey 只配在数据库里（env 未注入），就会掉进 getActiveLLMConfig 的
 * 环境变量兜底分支，指向 http://localhost:11434，云端表现就是 ECONNREFUSED。
 * 异步入口必须先水合，才能拿到用户真正配置的云端模型。
 */
export async function getActiveLLMConfigAsync(): Promise<LLMConfig> {
  // 冷启动/数据库抖动时水合可能失败，重试两次再判定
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await hydrateAiModelStore(attempt > 1);
    } catch (error) {
      console.error(`[model-registry] 模型配置水合失败（第 ${attempt}/2 次）:`, error);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const config = getActiveLLMConfig();
    const isLocalFallback = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(config.endpoint || "");
    if (!isLocalFallback) return config;
  }
  return getActiveLLMConfig();
}

/** 先水合再取当前生效模型（云端首次请求必须走这里） */
export async function getActiveModelInfoAsync(): Promise<AIModel | null> {
  await hydrateAiModelStore().catch(() => []);
  return getActiveModel();
}

/**
 * 根据 ID 获取模型的 LLM 配置
 */
export function getLLMConfigById(modelId: string): LLMConfig | null {
  const model = getModelById(modelId);
  if (!model) return null;
  return modelToLLMConfig(model);
}

/**
 * 获取所有可用模型列表（供前端选择）
 */
export function listAvailableModels() {
  const models = loadModels();
  return models.map(m => ({
    id: m.id,
    name: m.name,
    provider: m.provider,
    providerName: m.providerName,
    modelName: m.modelName,
    status: m.status,
    type: m.type,
    hasApiKey: !!resolveApiKey(m),
  }));
}

/**
 * 检查是否有可用的 AI 模型
 */
export function hasAvailableModel(): boolean {
  const model = getActiveModel();
  if (!model || model.status !== 'active') return false;
  const isNoAuth = model.authType === 'none' || !model.authType;
  return !!(resolveApiKey(model) || isNoAuth);
}
