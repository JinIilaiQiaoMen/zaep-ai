/**
 * AI 调用日志记录工具
 * 用于记录所有 AI 模型调用的用量和成本数据
 */

import { aiModelCallLogManager } from '@/storage/database';
import type { InsertAiModelCallLog } from '@/storage/database';

/**
 * 模型成本配置（每 1k token 的成本，单位：元）
 */
export const MODEL_COSTS: Record<string, { input: number; output: number; provider: string }> = {
  // 豆包模型
  'doubao-pro-32k': { input: 0.0008, output: 0.002, provider: 'doubao' },
  'doubao-pro-128k': { input: 0.005, output: 0.009, provider: 'doubao' },
  'doubao-lite-32k': { input: 0.0003, output: 0.0006, provider: 'doubao' },
  'doubao-lite-128k': { input: 0.0008, output: 0.001, provider: 'doubao' },
  'doubao-seed-1.6': { input: 0, output: 0, provider: 'doubao' },
  'doubao-seed-2.0-code': { input: 0, output: 0, provider: 'doubao' },
  
  // DeepSeek 模型
  'deepseek-chat': { input: 0.001, output: 0.002, provider: 'deepseek' },
  'deepseek-coder': { input: 0.001, output: 0.002, provider: 'deepseek' },
  'deepseek-reasoner': { input: 0.002, output: 0.008, provider: 'deepseek' },
  
  // Kimi 模型
  'moonshot-v1-8k': { input: 0.012, output: 0.012, provider: 'kimi' },
  'moonshot-v1-32k': { input: 0.024, output: 0.024, provider: 'kimi' },
  'moonshot-v1-128k': { input: 0.06, output: 0.06, provider: 'kimi' },
  'kimi-k2.5': { input: 0.004, output: 0.016, provider: 'kimi' },
  
  // 通义千问模型
  'qwen-turbo': { input: 0.002, output: 0.006, provider: 'qwen' },
  'qwen-plus': { input: 0.004, output: 0.012, provider: 'qwen' },
  'qwen-max': { input: 0.02, output: 0.06, provider: 'qwen' },
  
  // 智谱模型
  'glm-4': { input: 0.1, output: 0.1, provider: 'zhipu' },
  'glm-4-flash': { input: 0.001, output: 0.001, provider: 'zhipu' },
  'glm-5': { input: 0.05, output: 0.05, provider: 'zhipu' },
  'glm-4.7': { input: 0.03, output: 0.03, provider: 'zhipu' },
  
  // OpenAI 模型
  'gpt-4o': { input: 0.0025, output: 0.01, provider: 'openai' },
  'gpt-4o-mini': { input: 0.00015, output: 0.0006, provider: 'openai' },
  'gpt-4-turbo': { input: 0.01, output: 0.03, provider: 'openai' },
  'gpt-3.5-turbo': { input: 0.0005, output: 0.0015, provider: 'openai' },
  
  // Anthropic 模型
  'claude-3-opus': { input: 0.015, output: 0.075, provider: 'anthropic' },
  'claude-3-sonnet': { input: 0.003, output: 0.015, provider: 'anthropic' },
  'claude-3-haiku': { input: 0.00025, output: 0.00125, provider: 'anthropic' },
  'claude-3.5-sonnet': { input: 0.003, output: 0.015, provider: 'anthropic' },
  
  // Google 模型
  'gemini-pro': { input: 0.00025, output: 0.0005, provider: 'google' },
  'gemini-1.5-pro': { input: 0.00125, output: 0.005, provider: 'google' },
  'gemini-1.5-flash': { input: 0.000075, output: 0.0003, provider: 'google' },
  
  // MiniMax 模型
  'minimax-m2.5': { input: 0.004, output: 0.016, provider: 'minimax' },
  'minimax-m2.7': { input: 0.006, output: 0.02, provider: 'minimax' },
  
  // Ollama 本地模型（免费）
  'llama3': { input: 0, output: 0, provider: 'ollama' },
  'qwen2': { input: 0, output: 0, provider: 'ollama' },
};

/**
 * 获取模型成本配置
 */
export function getModelCost(modelId: string): { input: number; output: number; provider: string } {
  // 尝试精确匹配
  if (MODEL_COSTS[modelId]) {
    return MODEL_COSTS[modelId];
  }
  
  // 尝试模糊匹配
  const lowerModelId = modelId.toLowerCase();
  for (const [key, value] of Object.entries(MODEL_COSTS)) {
    if (lowerModelId.includes(key) || key.includes(lowerModelId)) {
      return value;
    }
  }
  
  // 默认成本（未知模型）
  return { input: 0.001, output: 0.002, provider: 'unknown' };
}

/**
 * AI 调用日志记录选项
 */
export interface AiCallLogOptions {
  modelId: string;
  modelName: string;
  inputTokens: number;
  outputTokens: number;
  latency: number;
  timeToFirstToken?: number;
  success: boolean;
  errorMessage?: string;
  cacheHit?: boolean;
  cachedTokens?: number;
  agentId?: string;
  conversationId?: string;
  sessionId?: string;
  taskId?: string;
  userId?: string;
  requestType?: 'chat' | 'completion' | 'embedding' | 'image';
  streaming?: boolean;
  metadata?: Record<string, any>;
}

/**
 * 计算成本
 */
export function calculateCost(
  inputTokens: number,
  outputTokens: number,
  modelId: string
): { inputCost: number; outputCost: number; totalCost: number; costSaved: number; cachedTokens: number } {
  const costConfig = getModelCost(modelId);
  
  const inputCost = (inputTokens / 1000) * costConfig.input;
  const outputCost = (outputTokens / 1000) * costConfig.output;
  
  return {
    inputCost,
    outputCost,
    totalCost: inputCost + outputCost,
    costSaved: 0,
    cachedTokens: 0,
  };
}

/**
 * 记录 AI 调用日志
 */
export async function logAiCall(options: AiCallLogOptions): Promise<void> {
  try {
    const costConfig = getModelCost(options.modelId);
    const costs = calculateCost(
      options.inputTokens,
      options.outputTokens,
      options.modelId
    );
    
    // 如果有缓存命中，计算节省的成本
    let costSaved = 0;
    const cachedTokens = options.cachedTokens || 0;
    if (options.cacheHit && cachedTokens > 0) {
      costSaved = (cachedTokens / 1000) * costConfig.input;
    }
    
    const logData: InsertAiModelCallLog = {
      modelId: options.modelId,
      modelName: options.modelName,
      provider: costConfig.provider,
      modelType: options.requestType === 'embedding' ? 'embedding' : 
                 options.requestType === 'image' ? 'image' : 'chat',
      inputTokens: options.inputTokens,
      outputTokens: options.outputTokens,
      totalTokens: options.inputTokens + options.outputTokens,
      costPer1kInput: costConfig.input.toString(),
      costPer1kOutput: costConfig.output.toString(),
      inputCost: costs.inputCost.toString(),
      outputCost: costs.outputCost.toString(),
      totalCost: costs.totalCost.toString(),
      cacheHit: options.cacheHit || false,
      cachedTokens: cachedTokens,
      costSaved: costSaved.toString(),
      latency: options.latency,
      timeToFirstToken: options.timeToFirstToken,
      agentId: options.agentId,
      conversationId: options.conversationId,
      sessionId: options.sessionId,
      taskId: options.taskId,
      userId: options.userId,
      requestType: options.requestType || 'chat',
      streaming: options.streaming || false,
      success: options.success,
      errorMessage: options.errorMessage,
      metadata: options.metadata,
    };
    
    // 异步写入日志，不阻塞主流程
    aiModelCallLogManager.createLog(logData).catch(err => {
      console.error('Failed to log AI call:', err);
    });
  } catch (error) {
    console.error('Error in logAiCall:', error);
  }
}

/**
 * 创建带日志记录的 AI 调用包装器
 */
export function createLoggedAiCall<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  options: {
    getModelId: (args: Parameters<T>) => string;
    getModelName: (args: Parameters<T>) => string;
    extractTokens: (result: Awaited<ReturnType<T>>) => { input: number; output: number };
    getRequestType?: (args: Parameters<T>) => 'chat' | 'completion' | 'embedding' | 'image';
    getAgentId?: (args: Parameters<T>) => string | undefined;
    getConversationId?: (args: Parameters<T>) => string | undefined;
    getUserId?: (args: Parameters<T>) => string | undefined;
  }
): T {
  return (async (...args: Parameters<T>) => {
    const startTime = Date.now();
    let success = true;
    let errorMessage: string | undefined;
    let result: Awaited<ReturnType<T>> | undefined;
    
    try {
      result = await fn(...args);
      return result;
    } catch (error: any) {
      success = false;
      errorMessage = error.message;
      throw error;
    } finally {
      const latency = Date.now() - startTime;
      const modelId = options.getModelId(args);
      const modelName = options.getModelName(args);
      
      let inputTokens = 0;
      let outputTokens = 0;
      
      if (success && result) {
        const tokens = options.extractTokens(result);
        inputTokens = tokens.input;
        outputTokens = tokens.output;
      }
      
      // 异步记录日志
      logAiCall({
        modelId,
        modelName,
        inputTokens,
        outputTokens,
        latency,
        success,
        errorMessage,
        requestType: options.getRequestType?.(args) || 'chat',
        agentId: options.getAgentId?.(args),
        conversationId: options.getConversationId?.(args),
        userId: options.getUserId?.(args),
      }).catch(console.error);
    }
  }) as T;
}
