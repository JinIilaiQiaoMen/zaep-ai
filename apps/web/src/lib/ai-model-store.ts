/**
 * AI 模型持久化存储
 *
 * 权威存储：PostgreSQL app_state_records（collection = ai.model.configs, record = catalog）。
 * 历史实现以 data/ai-models.json 为权威存储并同步 fs 读写，已移除；进程内只保留
 * 只读缓存（由 hydrateAiModelStore 从 PG 水合），写入一律 async 落 PG。
 *
 * 兼容性：model-registry 等同步调用方仍使用 loadModels()/getActiveModel() 等同步读取器，
 * 它们读缓存并在首次调用时触发一次异步水合；写操作（add/update/delete/save/demote）已异步化。
 */

import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";

export interface AIModel {
  id: string;
  name: string;
  provider: string;
  providerName: string;
  type: "chat" | "completion" | "embedding" | "image" | "audio" | "video";
  modelName: string;
  speed: "fast" | "medium" | "slow";
  costPer1kInput: number;
  costPer1kOutput: number;
  maxTokens: number;
  contextWindow: number;
  status: "active" | "standby" | "disabled";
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
  /**
   * API Key 的环境变量名（推荐方式）。
   * 内置/预置模型只在此处保存变量名（如 "LLM_API_KEY"），
   * 明文密钥通过 .env.local 注入，仓库与镜像中不含密钥。
   * 解析优先级：apiKeyEnv 指向的环境变量 > apiKey 明文。
   */
  apiKeyEnv?: string;
  extraConfig?: Record<string, any>;
  templateId?: string;
  /**
   * 接入协议：openai-compatible / anthropic / ollama / raw
   * 缺省（历史数据）按 openai-compatible 处理。
   */
  protocol?: string;
  /**
   * 自定义协议开关。
   * false（默认）→ 按协议标准路径校验并补全地址
   * true → 直接使用填写的地址，跳过补全（用于网关/代理封装的非标准地址）
   */
  customProtocol?: boolean;
  createdAt: string;
  updatedAt: string;
}

const COLLECTION = APP_STATE_COLLECTIONS.AI_MODEL_CONFIGS;
const RECORD_ID = "catalog";

// 进程内只读缓存（权威数据在 PostgreSQL）
let cache: AIModel[] | null = null;
let hydratePromise: Promise<AIModel[]> | null = null;

// 默认预置模型（首次初始化时写入）
//
// 说明：按接入策略，系统不预置任何"平台内置模型"，
// 全部走外部 API 接入。下面这条是外部厂商（DeepSeek）的接入示例，
// 不是内置模型——它同样需要用户填自己的 API Key 才能调用。
const DEFAULT_MODELS: AIModel[] = [
  {
    id: "model-deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    provider: "deepseek",
    providerName: "DeepSeek",
    type: "chat",
    modelName: "deepseek-v4-pro",
    speed: "fast",
    costPer1kInput: 0.001,
    costPer1kOutput: 0.002,
    maxTokens: 8192,
    contextWindow: 128000,
    status: "active",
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
    endpoint: "https://api.deepseek.com",
    authType: "bearer_token",
    authHeader: "Authorization",
    apiKeyEnv: "LLM_API_KEY",
    templateId: "deepseek-chat",
    protocol: "openai-compatible",
    customProtocol: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function cloneModels(models: AIModel[]): AIModel[] {
  return models.map((model) => ({ ...model, capabilities: { ...model.capabilities } }));
}

/**
 * 历史数据迁移：为缺少接入协议字段的旧模型补默认值。
 * 不改动已有 endpoint，只补 protocol / customProtocol，保证老配置继续可用。
 */
function migrateProtocols(models: AIModel[]): boolean {
  let changed = false;
  for (const model of models) {
    if (!model.protocol) {
      model.protocol =
        model.provider === "ollama" ? "ollama"
          : model.provider === "anthropic" ? "anthropic"
            : "openai-compatible";
      changed = true;
    }
    if (typeof model.customProtocol !== "boolean") {
      model.customProtocol = false;
      changed = true;
    }
  }
  return changed;
}

/**
 * 解析模型实际可用的 API Key。
 * 优先级：apiKeyEnv 指向的环境变量 > 模型自身的 apiKey 明文。
 */
export function resolveApiKey(
  model: Pick<AIModel, "apiKey" | "apiKeyEnv"> | null | undefined,
): string | undefined {
  if (!model) return undefined;
  const envName = model.apiKeyEnv;
  if (envName) {
    const fromEnv = process.env[envName];
    if (fromEnv) return fromEnv;
  }
  return model.apiKey || undefined;
}

/** 从 PostgreSQL 水合模型列表（权威数据）；无记录时返回默认模型（不写库、不写文件） */
export async function hydrateAiModelStore(force = false): Promise<AIModel[]> {
  if (cache && !force) return cache;
  if (hydratePromise && !force) return hydratePromise;

  hydratePromise = (async () => {
    const stored = await getAppState<{ models: AIModel[] }>(COLLECTION, RECORD_ID);
    if (!stored || !Array.isArray(stored.payload?.models)) {
      // 注意：这里不写 cache。数据库瞬时读不到记录时，若把默认模型缓存下来，
      // 整个进程会一直用默认配置（本地 Ollama）直到重启，表现为对话随机报 ECONNREFUSED。
      return cloneModels(DEFAULT_MODELS);
    }
    const models = stored.payload.models.map((model) => ({
      ...model,
      capabilities: { ...model.capabilities },
    }));
    const changed = migrateProtocols(models);
    cache = models;
    if (changed) await saveModels(models);
    return cache;
  })();

  try {
    return await hydratePromise;
  } finally {
    hydratePromise = null;
  }
}

/** 保存模型列表到 PostgreSQL（唯一权威写入口） */
export async function saveModels(models: AIModel[]): Promise<void> {
  await putAppState(COLLECTION, RECORD_ID, { models });
  cache = cloneModels(models);
}

/** 添加新模型 */
export async function addModel(model: AIModel): Promise<AIModel> {
  const models = await hydrateAiModelStore();
  await saveModels([...models, model]);
  return model;
}

/** 更新模型 */
export async function updateModel(id: string, updates: Partial<AIModel>): Promise<AIModel | null> {
  const models = await hydrateAiModelStore();
  const index = models.findIndex((model) => model.id === id);
  if (index === -1) return null;

  const updated: AIModel = {
    ...models[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const next = models.map((model, position) => (position === index ? updated : model));
  await saveModels(next);
  return updated;
}

/** 删除模型 */
export async function deleteModel(id: string): Promise<AIModel | null> {
  const models = await hydrateAiModelStore();
  const index = models.findIndex((model) => model.id === id);
  if (index === -1) return null;

  const deleted = models[index];
  await saveModels(models.filter((model) => model.id !== id));
  return deleted;
}

/** 根据 ID 获取模型（同步读缓存；未水合时返回默认模型并触发异步水合） */
export function getModelById(id: string): AIModel | null {
  return loadModels().find((model) => model.id === id) || null;
}

/** 获取第一个活跃状态的模型（用于默认 AI 调用） */
export function getActiveModel(): AIModel | null {
  const models = loadModels();
  // 历史数据可能同时存在多个 active（早期切换状态时未互斥）。
  // 此时取最近一次更新的那个，保证“用户最后启用的模型”就是实际生效的模型。
  const actives = models.filter((model) => model.status === "active");
  if (actives.length <= 1) return actives[0] || null;
  return actives.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))[0];
}

/** 单活约束：把除 keepId 之外的 active 模型降级为 standby。 */
export async function demoteOtherActiveModels(keepId: string): Promise<void> {
  const models = await hydrateAiModelStore();
  let changed = false;
  for (const model of models) {
    if (model.id !== keepId && model.status === "active") {
      model.status = "standby";
      changed = true;
    }
  }
  if (changed) await saveModels(models);
}

/** 获取所有活跃状态的模型 */
export function getActiveModels(): AIModel[] {
  return loadModels().filter((model) => model.status === "active");
}

/** 获取模型统计信息 */
export function getModelStats() {
  const models = loadModels();
  return {
    total: models.length,
    active: models.filter((model) => model.status === "active").length,
    standby: models.filter((model) => model.status === "standby").length,
    disabled: models.filter((model) => model.status === "disabled").length,
  };
}

/**
 * 从缓存加载所有模型（同步）。
 * 首次调用会触发一次异步水合；在水合完成前的同一调用栈返回默认模型（与历史首次启动行为一致）。
 */
export function loadModels(): AIModel[] {
  if (cache !== null) return cache;
  void hydrateAiModelStore().catch((error) => {
    console.error("[ai-model-store] 从 PostgreSQL 水合模型失败:", error);
  });
  return cloneModels(DEFAULT_MODELS);
}
