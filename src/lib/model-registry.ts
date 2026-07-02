/**
 * 模型注册中心
 * 
 * 这是模型管理与所有 AI 调用之间的桥梁。
 * 所有需要调用 AI 的模块都通过这里获取当前生效的模型配置。
 */

import { getActiveModel, getModelById, loadModels, type AIModel } from './ai-model-store';
import type { LLMConfig } from './llm-client';

/**
 * 将 AIModel 转换为 LLMConfig（供 LLMClient 使用）
 */
export function modelToLLMConfig(model: AIModel): LLMConfig {
  let endpoint = model.endpoint;
  
  // 自动补全 OpenAI 兼容 API 的路径
  // 如果 endpoint 不以 /chat/completions 结尾，自动补上
  if (!endpoint.includes('/chat/completions') && !endpoint.includes('/api/chat')) {
    // 移除尾部斜杠
    endpoint = endpoint.replace(/\/+$/, '');
    // 如果已有 /v1，只补 /chat/completions
    if (endpoint.endsWith('/v1')) {
      endpoint = `${endpoint}/chat/completions`;
    } else if (endpoint.includes('localhost:11434') || endpoint.includes('127.0.0.1:11434')) {
      // Ollama 本地服务
      endpoint = `${endpoint}/api/chat`;
    } else {
      // 标准 OpenAI 兼容 API
      endpoint = `${endpoint}/v1/chat/completions`;
    }
  }
  
  return {
    endpoint,
    apiKey: model.apiKey,
    model: model.modelName,
    authType: model.authType as 'bearer_token' | 'api_key' | 'none',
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
  // 活跃模型有效条件：status=active 且（有 apiKey 或 authType=none）
  // authType=none 适用于 Ollama 等本地模型，无需 apiKey
  if (model && model.status === 'active') {
    const isNoAuth = model.authType === 'none' || !model.authType;
    if (model.apiKey || isNoAuth) {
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
    hasApiKey: !!m.apiKey,
  }));
}

/**
 * 检查是否有可用的 AI 模型
 */
export function hasAvailableModel(): boolean {
  const model = getActiveModel();
  if (!model || model.status !== 'active') return false;
  const isNoAuth = model.authType === 'none' || !model.authType;
  return !!(model.apiKey || isNoAuth);
}
