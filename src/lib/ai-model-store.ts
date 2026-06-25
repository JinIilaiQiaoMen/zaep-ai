/**
 * AI 模型持久化存储
 * 
 * 使用 JSON 文件存储模型配置，确保服务器重启后数据不丢失。
 * 存储路径: data/ai-models.json
 */

import fs from 'fs';
import path from 'path';

export interface AIModel {
  id: string;
  name: string;
  provider: string;
  providerName: string;
  type: 'chat' | 'completion' | 'embedding' | 'image' | 'audio' | 'video';
  modelName: string;
  speed: 'fast' | 'medium' | 'slow';
  costPer1kInput: number;
  costPer1kOutput: number;
  maxTokens: number;
  contextWindow: number;
  status: 'active' | 'standby' | 'disabled';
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
  endpoint: string;
  authType: string;
  authHeader: string;
  apiKey?: string;
  extraConfig?: Record<string, any>;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
}

// 存储文件路径
const STORE_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(STORE_DIR, 'ai-models.json');

// 内存缓存
let cache: AIModel[] | null = null;

// 默认预置模型（首次初始化时写入）
const DEFAULT_MODELS: AIModel[] = [
  {
    id: 'model-deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    provider: 'deepseek',
    providerName: 'DeepSeek',
    type: 'chat',
    modelName: 'deepseek-v4-pro',
    speed: 'fast',
    costPer1kInput: 0.001,
    costPer1kOutput: 0.002,
    maxTokens: 8192,
    contextWindow: 128000,
    status: 'active',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    authType: 'bearer_token',
    authHeader: 'Authorization',
    apiKey: '', // 请在环境变量或管理后台配置 API Key
    templateId: 'deepseek-chat',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

/**
 * 确保存储目录和文件存在
 */
function ensureStore(): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_MODELS, null, 2), 'utf-8');
    cache = [...DEFAULT_MODELS];
  }
}

/**
 * 从文件加载所有模型
 */
export function loadModels(): AIModel[] {
  if (cache !== null) return cache;
  
  ensureStore();
  
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    cache = JSON.parse(raw);
    return cache!;
  } catch (error) {
    console.error('[ai-model-store] 加载模型失败，使用默认模型:', error);
    cache = [...DEFAULT_MODELS];
    fs.writeFileSync(STORE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
    return cache;
  }
}

/**
 * 保存模型列表到文件
 */
export function saveModels(models: AIModel[]): void {
  ensureStore();
  fs.writeFileSync(STORE_FILE, JSON.stringify(models, null, 2), 'utf-8');
  cache = [...models];
}

/**
 * 添加新模型
 */
export function addModel(model: AIModel): AIModel {
  const models = loadModels();
  models.push(model);
  saveModels(models);
  return model;
}

/**
 * 更新模型
 */
export function updateModel(id: string, updates: Partial<AIModel>): AIModel | null {
  const models = loadModels();
  const index = models.findIndex(m => m.id === id);
  if (index === -1) return null;
  
  models[index] = {
    ...models[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  saveModels(models);
  return models[index];
}

/**
 * 删除模型
 */
export function deleteModel(id: string): AIModel | null {
  const models = loadModels();
  const index = models.findIndex(m => m.id === id);
  if (index === -1) return null;
  
  const deleted = models.splice(index, 1)[0];
  saveModels(models);
  return deleted;
}

/**
 * 根据 ID 获取模型
 */
export function getModelById(id: string): AIModel | null {
  const models = loadModels();
  return models.find(m => m.id === id) || null;
}

/**
 * 获取第一个活跃状态的模型（用于默认 AI 调用）
 */
export function getActiveModel(): AIModel | null {
  const models = loadModels();
  return models.find(m => m.status === 'active') || null;
}

/**
 * 获取所有活跃状态的模型
 */
export function getActiveModels(): AIModel[] {
  const models = loadModels();
  return models.filter(m => m.status === 'active');
}

/**
 * 获取模型统计信息
 */
export function getModelStats() {
  const models = loadModels();
  return {
    total: models.length,
    active: models.filter(m => m.status === 'active').length,
    standby: models.filter(m => m.status === 'standby').length,
    disabled: models.filter(m => m.status === 'disabled').length,
  };
}
