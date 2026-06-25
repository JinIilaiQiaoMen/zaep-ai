/**
 * AI 模型模板库
 * 支持市面上主流模型，用户只需选择模板并填写 API Key
 */

/**
 * 提供商标识
 */
export type ModelProvider = 
  // 国内模型
  | 'doubao'      // 豆包 (字节跳动)
  | 'deepseek'    // DeepSeek
  | 'kimi'        // Kimi (月之暗面)
  | 'qwen'        // 通义千问 (阿里)
  | 'wenxin'      // 文心一言 (百度)
  | 'zhipu'       // 智谱 AI
  | 'baichuan'    // 百川
  | 'minimax'     // MiniMax
  | 'yi'          // 零一万物
  | 'moonshot'    // Moonshot
  // 国际模型
  | 'openai'      // OpenAI
  | 'anthropic'   // Anthropic Claude
  | 'google'      // Google Gemini
  | 'meta'        // Meta Llama
  | 'mistral'     // Mistral AI
  | 'cohere'      // Cohere
  | 'xai'         // xAI Grok
  // 第三方平台
  | 'ollama'      // Ollama (本地)
  | 'nvidia'      // NVIDIA NIM
  | 'azure'       // Azure OpenAI
  | 'aws'         // AWS Bedrock
  | 'together'    // Together AI
  | 'replicate'   // Replicate
  | 'groq'        // Groq
  | 'siliconflow' // SiliconFlow
  | 'deepinfra'   // DeepInfra
  | 'openrouter'; // OpenRouter

/**
 * 模型类型
 */
export type ModelType = 
  | 'chat'        // 对话模型
  | 'completion'  // 补全模型
  | 'embedding'   // 嵌入模型
  | 'image'       // 图像生成
  | 'audio'       // 语音模型
  | 'video';      // 视频模型

/**
 * 认证方式
 */
export type AuthType = 
  | 'api_key'           // 标准 API Key
  | 'bearer_token'      // Bearer Token
  | 'oauth'             // OAuth
  | 'custom_header'     // 自定义 Header
  | 'none';             // 无需认证 (如 Ollama 本地)

/**
 * 模型能力
 */
export interface ModelCapabilities {
  chat: boolean;
  streaming: boolean;
  functionCalling: boolean;
  vision: boolean;
  codeGeneration: boolean;
  longContext: boolean;
  reasoning: boolean;
  jsonMode: boolean;
}

/**
 * API 端点配置
 */
export interface ApiEndpoint {
  baseUrl: string;
  chatPath: string;
  embeddingsPath?: string;
  modelsPath?: string;
}

/**
 * 模型模板
 */
export interface ModelTemplate {
  id: string;
  name: string;
  provider: ModelProvider;
  providerName: string;
  type: ModelType;
  modelName: string;  // 实际调用的模型名称
  description: string;
  maxTokens: number;
  contextWindow: number;
  costPer1kInput: number;
  costPer1kOutput: number;
  speed: 'fast' | 'medium' | 'slow';
  capabilities: ModelCapabilities;
  endpoint: ApiEndpoint;
  authType: AuthType;
  authHeaderName?: string;  // 自定义认证头名称
  requiresApiKey: boolean;
  apiKeyPlaceholder: string;
  apiKeyHelp: string;
  apiKeyPrefix?: string;  // API Key 前缀 (用于识别)
  extraConfig?: Record<string, any>;
  tags: string[];
}

/**
 * 提供商信息
 */
export interface ProviderInfo {
  id: ModelProvider;
  name: string;
  logo?: string;
  description: string;
  website: string;
  docsUrl: string;
  authType: AuthType;
  authHeaderName?: string;
  defaultEndpoint: string;
  requiresApiKey: boolean;
}

// ==================== 提供商配置 ====================

export const PROVIDERS: Record<ModelProvider, ProviderInfo> = {
  // 国内模型
  doubao: {
    id: 'doubao',
    name: '豆包',
    description: '字节跳动旗下 AI 模型服务',
    website: 'https://www.volcengine.com/product/doubao',
    docsUrl: 'https://www.volcengine.com/docs/82379/1298454',
    authType: 'bearer_token',
    defaultEndpoint: 'https://ark.cn-beijing.volces.com/api/v3',
    requiresApiKey: true,
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: '深度求索 AI 模型',
    website: 'https://www.deepseek.com',
    docsUrl: 'https://platform.deepseek.com/api-docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.deepseek.com',
    requiresApiKey: true,
  },
  kimi: {
    id: 'kimi',
    name: 'Kimi',
    description: '月之暗面长文本模型',
    website: 'https://kimi.moonshot.cn',
    docsUrl: 'https://platform.moonshot.cn/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.moonshot.cn/v1',
    requiresApiKey: true,
  },
  qwen: {
    id: 'qwen',
    name: '通义千问',
    description: '阿里云通义千问大模型',
    website: 'https://tongyi.aliyun.com',
    docsUrl: 'https://help.aliyun.com/zh/dashscope/',
    authType: 'custom_header',
    authHeaderName: 'Authorization',
    defaultEndpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    requiresApiKey: true,
  },
  wenxin: {
    id: 'wenxin',
    name: '文心一言',
    description: '百度文心大模型',
    website: 'https://yiyan.baidu.com',
    docsUrl: 'https://cloud.baidu.com/doc/WENXINWORKSHOP/index.html',
    authType: 'custom_header',
    authHeaderName: 'Authorization',
    defaultEndpoint: 'https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop',
    requiresApiKey: true,
  },
  zhipu: {
    id: 'zhipu',
    name: '智谱 AI',
    description: '智谱清言大模型',
    website: 'https://open.bigmodel.cn',
    docsUrl: 'https://open.bigmodel.cn/dev/api',
    authType: 'bearer_token',
    defaultEndpoint: 'https://open.bigmodel.cn/api/paas/v4',
    requiresApiKey: true,
  },
  baichuan: {
    id: 'baichuan',
    name: '百川',
    description: '百川大模型',
    website: 'https://www.baichuan-ai.com',
    docsUrl: 'https://platform.baichuan-ai.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.baichuan-ai.com/v1',
    requiresApiKey: true,
  },
  minimax: {
    id: 'minimax',
    name: 'MiniMax',
    description: 'MiniMax 大模型',
    website: 'https://www.minimaxi.com',
    docsUrl: 'https://www.minimaxi.com/document',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.minimax.chat/v1',
    requiresApiKey: true,
  },
  yi: {
    id: 'yi',
    name: '零一万物',
    description: '零一万物大模型',
    website: 'https://www.lingyiwanwu.com',
    docsUrl: 'https://platform.lingyiwanwu.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.lingyiwanwu.com/v1',
    requiresApiKey: true,
  },
  moonshot: {
    id: 'moonshot',
    name: 'Moonshot',
    description: 'Moonshot AI 大模型',
    website: 'https://moonshot.ai',
    docsUrl: 'https://platform.moonshot.cn/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.moonshot.cn/v1',
    requiresApiKey: true,
  },
  
  // 国际模型
  openai: {
    id: 'openai',
    name: 'OpenAI',
    description: 'OpenAI GPT 系列模型',
    website: 'https://openai.com',
    docsUrl: 'https://platform.openai.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.openai.com/v1',
    requiresApiKey: true,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    description: 'Claude 系列模型',
    website: 'https://www.anthropic.com',
    docsUrl: 'https://docs.anthropic.com',
    authType: 'custom_header',
    authHeaderName: 'x-api-key',
    defaultEndpoint: 'https://api.anthropic.com/v1',
    requiresApiKey: true,
  },
  google: {
    id: 'google',
    name: 'Google',
    description: 'Google Gemini 模型',
    website: 'https://ai.google.dev',
    docsUrl: 'https://ai.google.dev/docs',
    authType: 'api_key',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta',
    requiresApiKey: true,
  },
  meta: {
    id: 'meta',
    name: 'Meta',
    description: 'Meta Llama 开源模型',
    website: 'https://llama.meta.com',
    docsUrl: 'https://llama.meta.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.meta.ai/v1',
    requiresApiKey: true,
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    description: 'Mistral 开源模型',
    website: 'https://mistral.ai',
    docsUrl: 'https://docs.mistral.ai',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.mistral.ai/v1',
    requiresApiKey: true,
  },
  cohere: {
    id: 'cohere',
    name: 'Cohere',
    description: 'Cohere 企业级 AI',
    website: 'https://cohere.com',
    docsUrl: 'https://docs.cohere.com',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.cohere.ai/v1',
    requiresApiKey: true,
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    description: 'xAI Grok 模型',
    website: 'https://x.ai',
    docsUrl: 'https://docs.x.ai',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.x.ai/v1',
    requiresApiKey: true,
  },
  
  // 第三方平台
  ollama: {
    id: 'ollama',
    name: 'Ollama',
    description: '本地模型运行平台',
    website: 'https://ollama.ai',
    docsUrl: 'https://github.com/ollama/ollama/blob/main/docs/api.md',
    authType: 'none',
    defaultEndpoint: 'http://localhost:11434',
    requiresApiKey: false,
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    description: 'NVIDIA 推理微服务',
    website: 'https://build.nvidia.com',
    docsUrl: 'https://docs.nvidia.com/nim',
    authType: 'bearer_token',
    defaultEndpoint: 'https://integrate.api.nvidia.com/v1',
    requiresApiKey: true,
  },
  azure: {
    id: 'azure',
    name: 'Azure OpenAI',
    description: '微软 Azure OpenAI 服务',
    website: 'https://azure.microsoft.com/openai',
    docsUrl: 'https://learn.microsoft.com/azure/ai-services/openai',
    authType: 'api_key',
    defaultEndpoint: 'https://YOUR_RESOURCE.openai.azure.com',
    requiresApiKey: true,
  },
  aws: {
    id: 'aws',
    name: 'AWS Bedrock',
    description: 'AWS 基础模型服务',
    website: 'https://aws.amazon.com/bedrock',
    docsUrl: 'https://docs.aws.amazon.com/bedrock',
    authType: 'custom_header',
    defaultEndpoint: 'https://bedrock-runtime.{region}.amazonaws.com',
    requiresApiKey: true,
  },
  together: {
    id: 'together',
    name: 'Together AI',
    description: '开源模型云端服务',
    website: 'https://together.ai',
    docsUrl: 'https://docs.together.ai',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.together.xyz/v1',
    requiresApiKey: true,
  },
  replicate: {
    id: 'replicate',
    name: 'Replicate',
    description: '云端模型运行平台',
    website: 'https://replicate.com',
    docsUrl: 'https://replicate.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.replicate.com/v1',
    requiresApiKey: true,
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    description: '超快速 LLM 推理',
    website: 'https://groq.com',
    docsUrl: 'https://console.groq.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
  },
  siliconflow: {
    id: 'siliconflow',
    name: 'SiliconFlow',
    description: '硅基流动模型服务',
    website: 'https://siliconflow.cn',
    docsUrl: 'https://docs.siliconflow.cn',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.siliconflow.cn/v1',
    requiresApiKey: true,
  },
  deepinfra: {
    id: 'deepinfra',
    name: 'DeepInfra',
    description: '低成本模型服务',
    website: 'https://deepinfra.com',
    docsUrl: 'https://deepinfra.com/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://api.deepinfra.com/v1/openai',
    requiresApiKey: true,
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    description: '统一 AI 模型网关',
    website: 'https://openrouter.ai',
    docsUrl: 'https://openrouter.ai/docs',
    authType: 'bearer_token',
    defaultEndpoint: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
  },
};

// ==================== 模型模板 ====================

export const MODEL_TEMPLATES: ModelTemplate[] = [
  // ============ 豆包 ============
  {
    id: 'doubao-pro-256k',
    name: '豆包 Pro 256K',
    provider: 'doubao',
    providerName: '豆包',
    type: 'chat',
    modelName: 'doubao-pro-256k',
    description: '豆包旗舰模型，支持 256K 上下文，适合复杂推理',
    maxTokens: 4096,
    contextWindow: 262144,
    costPer1kInput: 0.012,
    costPer1kOutput: 0.012,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从火山引擎控制台获取 API Key',
    tags: ['对话', '推理', '代码', '长文本'],
  },
  {
    id: 'doubao-lite-32k',
    name: '豆包 Lite 32K',
    provider: 'doubao',
    providerName: '豆包',
    type: 'chat',
    modelName: 'doubao-lite-32k',
    description: '轻量级模型，适合简单对话和快速响应',
    maxTokens: 2048,
    contextWindow: 32768,
    costPer1kInput: 0.006,
    costPer1kOutput: 0.006,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: false,
      longContext: false,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从火山引擎控制台获取 API Key',
    tags: ['对话', '快速'],
  },
  {
    id: 'doubao-seed-2.0-code',
    name: 'Doubao Seed 2.0 Code',
    provider: 'doubao',
    providerName: '豆包',
    type: 'chat',
    modelName: 'doubao-seed-2.0-code',
    description: '豆包代码专用模型，针对代码生成和理解优化',
    maxTokens: 8192,
    contextWindow: 128000,
    costPer1kInput: 0.008,
    costPer1kOutput: 0.008,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从火山引擎控制台获取 API Key',
    tags: ['对话', '代码', '推理', '编程'],
  },

  // ============ DeepSeek ============
  {
    id: 'deepseek-chat',
    name: 'DeepSeek Chat',
    provider: 'deepseek',
    providerName: 'DeepSeek',
    type: 'chat',
    modelName: 'deepseek-chat',
    description: 'DeepSeek 对话模型，高性价比',
    maxTokens: 4096,
    contextWindow: 64000,
    costPer1kInput: 0.001,
    costPer1kOutput: 0.002,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.deepseek.com',
      chatPath: '/v1/chat/completions',
      modelsPath: '/v1/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 DeepSeek 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '代码', '高性价比'],
  },
  {
    id: 'deepseek-reasoner',
    name: 'DeepSeek R1',
    provider: 'deepseek',
    providerName: 'DeepSeek',
    type: 'chat',
    modelName: 'deepseek-reasoner',
    description: 'DeepSeek 推理模型，深度思考能力',
    maxTokens: 8192,
    contextWindow: 64000,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.008,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.deepseek.com',
      chatPath: '/v1/chat/completions',
      modelsPath: '/v1/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 DeepSeek 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['推理', '思考', '数学', '代码'],
  },

  // ============ Kimi ============
  {
    id: 'kimi-moonshot-v1-128k',
    name: 'Kimi 128K',
    provider: 'kimi',
    providerName: 'Kimi',
    type: 'chat',
    modelName: 'moonshot-v1-128k',
    description: 'Kimi 长文本模型，支持 128K 上下文',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.012,
    costPer1kOutput: 0.012,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: false,
      longContext: true,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.moonshot.cn/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从月之暗面平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '长文本', '文档理解'],
  },
  {
    id: 'kimi-k2.5',
    name: 'Kimi K2.5',
    provider: 'kimi',
    providerName: 'Kimi',
    type: 'chat',
    modelName: 'kimi-k2.5',
    description: 'Kimi 最新一代模型，全面增强的推理和代码能力',
    maxTokens: 8192,
    contextWindow: 262144,
    costPer1kInput: 0.015,
    costPer1kOutput: 0.015,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.moonshot.cn/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从月之暗面平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '代码', '长文本', '最新'],
  },

  // ============ 通义千问 ============
  {
    id: 'qwen-turbo',
    name: '通义千问 Turbo',
    provider: 'qwen',
    providerName: '通义千问',
    type: 'chat',
    modelName: 'qwen-turbo-latest',
    description: '阿里通义千问快速模型',
    maxTokens: 2048,
    contextWindow: 131072,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.006,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从阿里云 DashScope 获取 API Key',
    tags: ['对话', '快速', '多模态'],
  },
  {
    id: 'qwen-max',
    name: '通义千问 Max',
    provider: 'qwen',
    providerName: '通义千问',
    type: 'chat',
    modelName: 'qwen-max-latest',
    description: '阿里通义千问旗舰模型',
    maxTokens: 8192,
    contextWindow: 32768,
    costPer1kInput: 0.02,
    costPer1kOutput: 0.06,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从阿里云 DashScope 获取 API Key',
    tags: ['对话', '推理', '多模态', '代码'],
  },

  // ============ 智谱 AI ============
  {
    id: 'zhipu-glm-4',
    name: 'GLM-4',
    provider: 'zhipu',
    providerName: '智谱 AI',
    type: 'chat',
    modelName: 'glm-4',
    description: '智谱 GLM-4 旗舰模型',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.014,
    costPer1kOutput: 0.014,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxx.xxxxxxxx',
    apiKeyHelp: '从智谱 AI 平台获取 API Key',
    tags: ['对话', '推理', '多模态', '代码'],
  },
  {
    id: 'zhipu-glm-4.7',
    name: 'GLM 4.7',
    provider: 'zhipu',
    providerName: '智谱 AI',
    type: 'chat',
    modelName: 'glm-4.7',
    description: '智谱 GLM-4.7 新一代模型，性能更强',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0.016,
    costPer1kOutput: 0.016,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxx.xxxxxxxx',
    apiKeyHelp: '从智谱 AI 平台获取 API Key',
    tags: ['对话', '推理', '多模态', '代码', '最新'],
  },
  {
    id: 'zhipu-glm-5',
    name: 'GLM 5',
    provider: 'zhipu',
    providerName: '智谱 AI',
    type: 'chat',
    modelName: 'glm-5',
    description: '智谱 GLM-5 旗舰模型，最新一代',
    maxTokens: 8192,
    contextWindow: 262144,
    costPer1kInput: 0.02,
    costPer1kOutput: 0.02,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxx.xxxxxxxx',
    apiKeyHelp: '从智谱 AI 平台获取 API Key',
    tags: ['对话', '推理', '多模态', '代码', '最新', '旗舰'],
  },

  // ============ 百川 ============
  {
    id: 'baichuan4',
    name: '百川 4',
    provider: 'baichuan',
    providerName: '百川',
    type: 'chat',
    modelName: 'Baichuan4',
    description: '百川旗舰模型',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.012,
    costPer1kOutput: 0.012,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.baichuan-ai.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从百川平台获取 API Key',
    tags: ['对话', '推理', '代码'],
  },

  // ============ MiniMax ============
  {
    id: 'minimax-abab6.5',
    name: 'MiniMax abab6.5',
    provider: 'minimax',
    providerName: 'MiniMax',
    type: 'chat',
    modelName: 'abab6.5-chat',
    description: 'MiniMax 对话模型',
    maxTokens: 4096,
    contextWindow: 245000,
    costPer1kInput: 0.01,
    costPer1kOutput: 0.01,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.minimax.chat/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从 MiniMax 平台获取 API Key',
    tags: ['对话', '推理', '长文本'],
  },
  {
    id: 'minimax-m2.5',
    name: 'MiniMax M2.5',
    provider: 'minimax',
    providerName: 'MiniMax',
    type: 'chat',
    modelName: 'MiniMax-Text-M2.5',
    description: 'MiniMax M2.5 新一代模型，性能全面提升',
    maxTokens: 8192,
    contextWindow: 245000,
    costPer1kInput: 0.012,
    costPer1kOutput: 0.012,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.minimax.chat/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从 MiniMax 平台获取 API Key',
    tags: ['对话', '推理', '代码', '最新'],
  },
  {
    id: 'minimax-m2.7',
    name: 'MiniMax M2.7',
    provider: 'minimax',
    providerName: 'MiniMax',
    type: 'chat',
    modelName: 'MiniMax-Text-M2.7',
    description: 'MiniMax M2.7 最新旗舰模型，最强性能',
    maxTokens: 16384,
    contextWindow: 500000,
    costPer1kInput: 0.018,
    costPer1kOutput: 0.018,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.minimax.chat/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从 MiniMax 平台获取 API Key',
    tags: ['对话', '推理', '代码', '多模态', '最新', '旗舰'],
  },

  // ============ 零一万物 ============
  {
    id: 'yi-large',
    name: 'Yi Large',
    provider: 'yi',
    providerName: '零一万物',
    type: 'chat',
    modelName: 'yi-large',
    description: '零一万物旗舰模型',
    maxTokens: 4096,
    contextWindow: 32768,
    costPer1kInput: 0.012,
    costPer1kOutput: 0.012,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.lingyiwanwu.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从零一万物平台获取 API Key',
    tags: ['对话', '推理', '代码'],
  },

  // ============ OpenAI ============
  {
    id: 'openai-gpt-4o',
    name: 'GPT-4o',
    provider: 'openai',
    providerName: 'OpenAI',
    type: 'chat',
    modelName: 'gpt-4o',
    description: 'OpenAI 最强多模态模型',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.005,
    costPer1kOutput: 0.015,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.openai.com/v1',
      chatPath: '/chat/completions',
      embeddingsPath: '/embeddings',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenAI 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '多模态', '代码'],
  },
  {
    id: 'openai-gpt-4o-mini',
    name: 'GPT-4o Mini',
    provider: 'openai',
    providerName: 'OpenAI',
    type: 'chat',
    modelName: 'gpt-4o-mini',
    description: 'OpenAI 轻量级快速模型',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.00015,
    costPer1kOutput: 0.0006,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.openai.com/v1',
      chatPath: '/chat/completions',
      embeddingsPath: '/embeddings',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenAI 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '快速', '多模态'],
  },
  {
    id: 'openai-o1',
    name: 'OpenAI o1',
    provider: 'openai',
    providerName: 'OpenAI',
    type: 'chat',
    modelName: 'o1',
    description: 'OpenAI 推理模型，深度思考',
    maxTokens: 100000,
    contextWindow: 200000,
    costPer1kInput: 0.015,
    costPer1kOutput: 0.06,
    speed: 'slow',
    capabilities: {
      chat: true,
      streaming: false,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: false,
    },
    endpoint: {
      baseUrl: 'https://api.openai.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenAI 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['推理', '思考', '数学', '代码'],
  },

  // ============ Anthropic ============
  {
    id: 'anthropic-claude-3.7-sonnet',
    name: 'Claude 3.7 Sonnet',
    provider: 'anthropic',
    providerName: 'Anthropic',
    type: 'chat',
    modelName: 'claude-3-7-sonnet-20250219',
    description: 'Anthropic 最新旗舰模型',
    maxTokens: 8192,
    contextWindow: 200000,
    costPer1kInput: 0.003,
    costPer1kOutput: 0.015,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.anthropic.com/v1',
      chatPath: '/messages',
      modelsPath: '/models',
    },
    authType: 'custom_header',
    authHeaderName: 'x-api-key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-ant-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Anthropic 平台获取 API Key',
    apiKeyPrefix: 'sk-ant-',
    extraConfig: {
      apiVersion: '2023-06-01',
    },
    tags: ['对话', '推理', '多模态', '代码'],
  },
  {
    id: 'anthropic-claude-3.5-haiku',
    name: 'Claude 3.5 Haiku',
    provider: 'anthropic',
    providerName: 'Anthropic',
    type: 'chat',
    modelName: 'claude-3-5-haiku-20241022',
    description: 'Anthropic 快速轻量模型',
    maxTokens: 8192,
    contextWindow: 200000,
    costPer1kInput: 0.001,
    costPer1kOutput: 0.005,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.anthropic.com/v1',
      chatPath: '/messages',
      modelsPath: '/models',
    },
    authType: 'custom_header',
    authHeaderName: 'x-api-key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-ant-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Anthropic 平台获取 API Key',
    apiKeyPrefix: 'sk-ant-',
    extraConfig: {
      apiVersion: '2023-06-01',
    },
    tags: ['对话', '快速', '多模态'],
  },

  // ============ Google ============
  {
    id: 'google-gemini-2.0-flash',
    name: 'Gemini 2.0 Flash',
    provider: 'google',
    providerName: 'Google',
    type: 'chat',
    modelName: 'gemini-2.0-flash',
    description: 'Google 最新快速模型',
    maxTokens: 8192,
    contextWindow: 1048576,
    costPer1kInput: 0.0001,
    costPer1kOutput: 0.0004,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      chatPath: '/models/{model}:generateContent',
      embeddingsPath: '/models/text-embedding-004:embedContent',
      modelsPath: '/models',
    },
    authType: 'api_key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'AIzaxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Google AI Studio 获取 API Key',
    apiKeyPrefix: 'AIza',
    tags: ['对话', '推理', '多模态', '超长文本'],
  },
  {
    id: 'google-gemini-1.5-pro',
    name: 'Gemini 1.5 Pro',
    provider: 'google',
    providerName: 'Google',
    type: 'chat',
    modelName: 'gemini-1.5-pro',
    description: 'Google 长上下文旗舰模型',
    maxTokens: 8192,
    contextWindow: 2097152,
    costPer1kInput: 0.00125,
    costPer1kOutput: 0.005,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      chatPath: '/models/{model}:generateContent',
      modelsPath: '/models',
    },
    authType: 'api_key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'AIzaxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Google AI Studio 获取 API Key',
    apiKeyPrefix: 'AIza',
    tags: ['对话', '推理', '多模态', '超长文本'],
  },

  // ============ Mistral ============
  {
    id: 'mistral-large',
    name: 'Mistral Large',
    provider: 'mistral',
    providerName: 'Mistral AI',
    type: 'chat',
    modelName: 'mistral-large-latest',
    description: 'Mistral 旗舰模型',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.006,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.mistral.ai/v1',
      chatPath: '/chat/completions',
      embeddingsPath: '/embeddings',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Mistral 平台获取 API Key',
    tags: ['对话', '推理', '代码'],
  },

  // ============ xAI ============
  {
    id: 'xai-grok-2',
    name: 'Grok 2',
    provider: 'xai',
    providerName: 'xAI',
    type: 'chat',
    modelName: 'grok-2-latest',
    description: 'xAI Grok 模型',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.01,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.x.ai/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xai-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 xAI 平台获取 API Key',
    apiKeyPrefix: 'xai-',
    tags: ['对话', '推理', '多模态', '代码'],
  },

  // ============ Ollama (本地) ============
  {
    id: 'ollama-qwen2.5-3b',
    name: 'Qwen 2.5 3B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'qwen2.5:3b',
    description: '通义千问 2.5 轻量版，低配置可用，中文优化',
    maxTokens: 4096,
    contextWindow: 32768,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull qwen2.5:3b',
    tags: ['对话', '中文', '轻量', '免费', '本地'],
  },
  {
    id: 'ollama-qwen2.5-7b',
    name: 'Qwen 2.5 7B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'qwen2.5:7b',
    description: '通义千问 2.5 主力版，中文能力最强，推荐',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull qwen2.5:7b',
    tags: ['对话', '中文', '推理', '代码', '免费', '本地', '推荐'],
  },
  {
    id: 'ollama-deepseek-r1-7b',
    name: 'DeepSeek R1 7B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'deepseek-r1:7b',
    description: 'DeepSeek 推理模型，深度思考能力',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull deepseek-r1:7b',
    tags: ['推理', '思考', '数学', '免费', '本地'],
  },
  {
    id: 'ollama-llama3.2-3b',
    name: 'Llama 3.2 3B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'llama3.2:3b',
    description: 'Meta Llama 3.2 轻量版，英文能力强',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull llama3.2:3b',
    tags: ['对话', '英文', '轻量', '免费', '本地'],
  },
  {
    id: 'ollama-nomic-embed-text',
    name: 'Nomic Embed Text (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'embedding',
    modelName: 'nomic-embed-text',
    description: 'Nomic 向量模型，用于文本嵌入和语义搜索',
    maxTokens: 8192,
    contextWindow: 8192,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'fast',
    capabilities: {
      chat: false,
      streaming: false,
      functionCalling: false,
      vision: false,
      codeGeneration: false,
      longContext: false,
      reasoning: false,
      jsonMode: false,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: '用于语义搜索。使用前先运行: ollama pull nomic-embed-text',
    tags: ['嵌入', '向量', '语义搜索', '免费', '本地'],
  },
  {
    id: 'ollama-custom',
    name: '自定义模型 (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: '',
    description: '使用 Ollama 运行任意本地模型',
    maxTokens: 4096,
    contextWindow: 8192,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: false,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，需先 ollama pull <model-name>',
    tags: ['自定义', '免费', '本地'],
  },

  // ============ NVIDIA NIM ============
  {
    id: 'nvidia-llama3.3-70b',
    name: 'Llama 3.3 70B (NVIDIA)',
    provider: 'nvidia',
    providerName: 'NVIDIA NIM',
    type: 'chat',
    modelName: 'meta/llama-3.3-70b-instruct',
    description: 'NVIDIA 托管的 Llama 3.3',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.00088,
    costPer1kOutput: 0.00088,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'nvapi-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 NVIDIA NIM 平台获取 API Key',
    apiKeyPrefix: 'nvapi-',
    tags: ['对话', '推理', '代码', '高性能'],
  },
  {
    id: 'nvidia-deepseek-r1',
    name: 'DeepSeek R1 (NVIDIA)',
    provider: 'nvidia',
    providerName: 'NVIDIA NIM',
    type: 'chat',
    modelName: 'deepseek-ai/deepseek-r1',
    description: 'NVIDIA 托管的 DeepSeek R1',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0.001,
    costPer1kOutput: 0.003,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'nvapi-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 NVIDIA NIM 平台获取 API Key',
    apiKeyPrefix: 'nvapi-',
    tags: ['推理', '思考', '高性能'],
  },

  // ============ Azure OpenAI ============
  {
    id: 'azure-gpt-4o',
    name: 'Azure GPT-4o',
    provider: 'azure',
    providerName: 'Azure OpenAI',
    type: 'chat',
    modelName: 'gpt-4o',
    description: 'Azure 托管的 GPT-4o',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.005,
    costPer1kOutput: 0.015,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://YOUR_RESOURCE.openai.azure.com',
      chatPath: '/deployments/{deployment-id}/chat/completions',
      embeddingsPath: '/deployments/{deployment-id}/embeddings',
      modelsPath: '/deployments',
    },
    authType: 'api_key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Azure Portal 获取 API Key，并填写完整的资源端点',
    extraConfig: {
      apiVersion: '2024-02-15-preview',
      requiresDeployment: true,
    },
    tags: ['对话', '推理', '多模态', '企业'],
  },

  // ============ Groq ============
  {
    id: 'groq-llama3.3',
    name: 'Llama 3.3 (Groq)',
    provider: 'groq',
    providerName: 'Groq',
    type: 'chat',
    modelName: 'llama-3.3-70b-versatile',
    description: 'Groq 超快推理的 Llama 3.3',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.00059,
    costPer1kOutput: 0.00079,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.groq.com/openai/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'gsk_xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Groq 平台获取 API Key',
    apiKeyPrefix: 'gsk_',
    tags: ['对话', '推理', '代码', '超快'],
  },
  {
    id: 'groq-deepseek-r1',
    name: 'DeepSeek R1 (Groq)',
    provider: 'groq',
    providerName: 'Groq',
    type: 'chat',
    modelName: 'deepseek-r1-distill-llama-70b',
    description: 'Groq 超快推理的 DeepSeek R1',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0.00075,
    costPer1kOutput: 0.00099,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.groq.com/openai/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'gsk_xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Groq 平台获取 API Key',
    apiKeyPrefix: 'gsk_',
    tags: ['推理', '思考', '超快'],
  },

  // ============ SiliconFlow ============
  {
    id: 'siliconflow-deepseek-r1',
    name: 'DeepSeek R1 (SiliconFlow)',
    provider: 'siliconflow',
    providerName: 'SiliconFlow',
    type: 'chat',
    modelName: 'deepseek-ai/DeepSeek-R1',
    description: '硅基流动托管的 DeepSeek R1',
    maxTokens: 8192,
    contextWindow: 65536,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.006,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.siliconflow.cn/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 SiliconFlow 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['推理', '思考', '国产'],
  },
  {
    id: 'siliconflow-qwen2.5',
    name: 'Qwen 2.5 (SiliconFlow)',
    provider: 'siliconflow',
    providerName: 'SiliconFlow',
    type: 'chat',
    modelName: 'Qwen/Qwen2.5-72B-Instruct',
    description: '硅基流动托管的 Qwen 2.5',
    maxTokens: 4096,
    contextWindow: 32768,
    costPer1kInput: 0.0004,
    costPer1kOutput: 0.0004,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.siliconflow.cn/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 SiliconFlow 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '代码', '国产'],
  },

  // ============ OpenRouter ============
  {
    id: 'openrouter-auto',
    name: 'OpenRouter Auto',
    provider: 'openrouter',
    providerName: 'OpenRouter',
    type: 'chat',
    modelName: 'openrouter/auto',
    description: 'OpenRouter 自动选择最优模型',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.002,
    costPer1kOutput: 0.002,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://openrouter.ai/api/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-or-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenRouter 平台获取 API Key',
    apiKeyPrefix: 'sk-or-',
    tags: ['对话', '推理', '代码', '多模型'],
  },

  // ============ Together AI ============
  {
    id: 'together-llama3.3',
    name: 'Llama 3.3 (Together)',
    provider: 'together',
    providerName: 'Together AI',
    type: 'chat',
    modelName: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    description: 'Together AI 托管的 Llama 3.3',
    maxTokens: 4096,
    contextWindow: 131072,
    costPer1kInput: 0.00088,
    costPer1kOutput: 0.00088,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.together.xyz/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Together AI 平台获取 API Key',
    tags: ['对话', '推理', '代码', '开源'],
  },

  // ============ DeepInfra ============
  {
    id: 'deepinfra-llama3.3',
    name: 'Llama 3.3 (DeepInfra)',
    provider: 'deepinfra',
    providerName: 'DeepInfra',
    type: 'chat',
    modelName: 'meta-llama/Meta-Llama-3-70B-Instruct',
    description: 'DeepInfra 低成本 Llama',
    maxTokens: 4096,
    contextWindow: 8192,
    costPer1kInput: 0.00059,
    costPer1kOutput: 0.00079,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.deepinfra.com/v1/openai',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
    apiKeyHelp: '从 DeepInfra 平台获取 API Key',
    tags: ['对话', '推理', '代码', '低成本'],
  },

  // ============ 新增国内模型 ============
  // 豆包更新
  {
    id: 'doubao-seed-3',
    name: 'Doubao Seed 3',
    provider: 'doubao',
    providerName: '豆包',
    type: 'chat',
    modelName: 'doubao-seed-3',
    description: '字节跳动最新一代模型，性能显著提升',
    maxTokens: 8192,
    contextWindow: 262144,
    costPer1kInput: 0.015,
    costPer1kOutput: 0.015,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'API Key',
    apiKeyHelp: '从火山引擎控制台获取 API Key',
    tags: ['对话', '推理', '代码', '多模态', '最新', '旗舰'],
  },

  // 通义千问更新
  {
    id: 'qwen3-max',
    name: 'Qwen 3 Max',
    provider: 'qwen',
    providerName: '通义千问',
    type: 'chat',
    modelName: 'qwen3-max',
    description: '阿里巴巴 Qwen 3 旗舰模型，推理能力大幅提升',
    maxTokens: 8192,
    contextWindow: 262144,
    costPer1kInput: 0.025,
    costPer1kOutput: 0.075,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从阿里云 DashScope 获取 API Key',
    tags: ['对话', '推理', '多模态', '代码', '最新', '旗舰'],
  },

  // DeepSeek 更新
  {
    id: 'deepseek-v3',
    name: 'DeepSeek V3',
    provider: 'deepseek',
    providerName: 'DeepSeek',
    type: 'chat',
    modelName: 'deepseek-chat',
    description: 'DeepSeek 最新 V3 模型，性能更强',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0.0015,
    costPer1kOutput: 0.003,
    speed: 'fast',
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
    endpoint: {
      baseUrl: 'https://api.deepseek.com',
      chatPath: '/v1/chat/completions',
      modelsPath: '/v1/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 DeepSeek 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '代码', '高性价比', '最新'],
  },

  // ============ 新增国际模型 ============
  // OpenAI 更新
  {
    id: 'openai-o1-pro',
    name: 'OpenAI o1 Pro',
    provider: 'openai',
    providerName: 'OpenAI',
    type: 'chat',
    modelName: 'o1-pro',
    description: 'OpenAI 最强推理模型，深度思考能力',
    maxTokens: 100000,
    contextWindow: 200000,
    costPer1kInput: 0.06,
    costPer1kOutput: 0.24,
    speed: 'slow',
    capabilities: {
      chat: true,
      streaming: false,
      functionCalling: false,
      vision: false,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: false,
    },
    endpoint: {
      baseUrl: 'https://api.openai.com/v1',
      chatPath: '/chat/completions',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenAI 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['推理', '思考', '数学', '代码', '旗舰', '最新'],
  },
  {
    id: 'openai-gpt-4.5',
    name: 'GPT-4.5',
    provider: 'openai',
    providerName: 'OpenAI',
    type: 'chat',
    modelName: 'gpt-4.5-turbo',
    description: 'OpenAI GPT-4.5 最新模型，性能平衡',
    maxTokens: 4096,
    contextWindow: 128000,
    costPer1kInput: 0.0075,
    costPer1kOutput: 0.03,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.openai.com/v1',
      chatPath: '/chat/completions',
      embeddingsPath: '/embeddings',
      modelsPath: '/models',
    },
    authType: 'bearer_token',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 OpenAI 平台获取 API Key',
    apiKeyPrefix: 'sk-',
    tags: ['对话', '推理', '多模态', '代码', '最新'],
  },

  // Anthropic 更新
  {
    id: 'anthropic-claude-4',
    name: 'Claude 4',
    provider: 'anthropic',
    providerName: 'Anthropic',
    type: 'chat',
    modelName: 'claude-4-20250514',
    description: 'Anthropic 最新 Claude 4 旗舰模型',
    maxTokens: 8192,
    contextWindow: 200000,
    costPer1kInput: 0.004,
    costPer1kOutput: 0.02,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://api.anthropic.com/v1',
      chatPath: '/messages',
      modelsPath: '/models',
    },
    authType: 'custom_header',
    authHeaderName: 'x-api-key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'sk-ant-xxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Anthropic 平台获取 API Key',
    apiKeyPrefix: 'sk-ant-',
    extraConfig: {
      apiVersion: '2023-06-01',
    },
    tags: ['对话', '推理', '多模态', '代码', '最新', '旗舰'],
  },

  // Google 更新
  {
    id: 'google-gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    provider: 'google',
    providerName: 'Google',
    type: 'chat',
    modelName: 'gemini-2.5-pro-preview',
    description: 'Google 最新 Gemini 2.5 Pro 模型',
    maxTokens: 8192,
    contextWindow: 1048576,
    costPer1kInput: 0.0015,
    costPer1kOutput: 0.006,
    speed: 'medium',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: true,
      codeGeneration: true,
      longContext: true,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      chatPath: '/models/{model}:generateContent',
      embeddingsPath: '/models/text-embedding-004:embedContent',
      modelsPath: '/models',
    },
    authType: 'api_key',
    requiresApiKey: true,
    apiKeyPlaceholder: 'AIzaxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    apiKeyHelp: '从 Google AI Studio 获取 API Key',
    apiKeyPrefix: 'AIza',
    tags: ['对话', '推理', '多模态', '超长文本', '最新'],
  },

  // ============ 新增 Ollama 本地模型 ============
  {
    id: 'ollama-llama3.3-70b',
    name: 'Llama 3.3 70B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'llama3.3:70b',
    description: 'Meta Llama 3.3 旗舰模型，需高性能显卡',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'slow',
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
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull llama3.3:70b',
    tags: ['对话', '推理', '代码', '免费', '本地', '旗舰'],
  },
  {
    id: 'ollama-qwen2.5-32b',
    name: 'Qwen 2.5 32B (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'qwen2.5:32b',
    description: '通义千问 2.5 大型模型，中文能力强',
    maxTokens: 8192,
    contextWindow: 131072,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'medium',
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
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull qwen2.5:32b',
    tags: ['对话', '中文', '推理', '代码', '免费', '本地', '大型'],
  },
  {
    id: 'ollama-phi3',
    name: 'Phi 3 (Ollama)',
    provider: 'ollama',
    providerName: 'Ollama',
    type: 'chat',
    modelName: 'phi3',
    description: 'Microsoft Phi 3 小型但强大的模型，推理快',
    maxTokens: 4096,
    contextWindow: 4096,
    costPer1kInput: 0,
    costPer1kOutput: 0,
    speed: 'fast',
    capabilities: {
      chat: true,
      streaming: true,
      functionCalling: true,
      vision: false,
      codeGeneration: true,
      longContext: false,
      reasoning: true,
      jsonMode: true,
    },
    endpoint: {
      baseUrl: 'http://localhost:11434',
      chatPath: '/api/chat',
      embeddingsPath: '/api/embeddings',
      modelsPath: '/api/tags',
    },
    authType: 'none',
    requiresApiKey: false,
    apiKeyPlaceholder: '无需 API Key',
    apiKeyHelp: 'Ollama 本地运行，无需认证。使用前先运行: ollama pull phi3',
    tags: ['对话', '推理', '代码', '免费', '本地', '轻量'],
  },
];

/**
 * 按提供商分组的模板
 */
export function getTemplatesByProvider(): Record<ModelProvider, ModelTemplate[]> {
  const grouped: Partial<Record<ModelProvider, ModelTemplate[]>> = {};
  
  for (const template of MODEL_TEMPLATES) {
    if (!grouped[template.provider]) {
      grouped[template.provider] = [];
    }
    grouped[template.provider]!.push(template);
  }
  
  return grouped as Record<ModelProvider, ModelTemplate[]>;
}

/**
 * 获取所有提供商列表
 */
export function getProviderList(): ProviderInfo[] {
  return Object.values(PROVIDERS);
}

/**
 * 根据模板 ID 获取模板
 */
export function getTemplateById(id: string): ModelTemplate | undefined {
  return MODEL_TEMPLATES.find(t => t.id === id);
}

/**
 * 根据提供商获取模板
 */
export function getTemplatesByProviderId(provider: ModelProvider): ModelTemplate[] {
  return MODEL_TEMPLATES.filter(t => t.provider === provider);
}

/**
 * 搜索模板
 */
export function searchTemplates(query: string): ModelTemplate[] {
  const lowerQuery = query.toLowerCase();
  return MODEL_TEMPLATES.filter(t => 
    t.name.toLowerCase().includes(lowerQuery) ||
    t.providerName.toLowerCase().includes(lowerQuery) ||
    t.description.toLowerCase().includes(lowerQuery) ||
    t.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
  );
}

/**
 * 验证 API Key 格式
 */
export function validateApiKey(template: ModelTemplate, apiKey: string): { valid: boolean; message: string } {
  if (!template.requiresApiKey) {
    return { valid: true, message: '该模型无需 API Key' };
  }
  
  if (!apiKey || apiKey.trim() === '') {
    return { valid: false, message: '请输入 API Key' };
  }
  
  if (template.apiKeyPrefix && !apiKey.startsWith(template.apiKeyPrefix)) {
    return { 
      valid: false, 
      message: `API Key 格式错误，应以 "${template.apiKeyPrefix}" 开头` 
    };
  }
  
  return { valid: true, message: 'API Key 格式正确' };
}

/**
 * 构建完整的模型配置
 */
export function buildModelConfig(
  template: ModelTemplate,
  apiKey: string,
  customEndpoint?: string,
  customModelName?: string
): {
  id: string;
  name: string;
  provider: string;
  type: ModelType;
  modelName: string;
  endpoint: string;
  authType: AuthType;
  authHeader: string;
  apiKey: string;
  maxTokens: number;
  contextWindow: number;
  costPer1kInput: number;
  costPer1kOutput: number;
  capabilities: ModelCapabilities;
  extraConfig?: Record<string, any>;
} {
  return {
    id: `model-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    name: template.name,
    provider: template.provider,
    type: template.type,
    modelName: customModelName || template.modelName,
    endpoint: customEndpoint || template.endpoint.baseUrl,
    authType: template.authType,
    authHeader: template.authHeaderName || 'Authorization',
    apiKey: apiKey,
    maxTokens: template.maxTokens,
    contextWindow: template.contextWindow,
    costPer1kInput: template.costPer1kInput,
    costPer1kOutput: template.costPer1kOutput,
    capabilities: template.capabilities,
    extraConfig: template.extraConfig,
  };
}
