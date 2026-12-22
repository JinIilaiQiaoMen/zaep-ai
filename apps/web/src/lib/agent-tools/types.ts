/**
 * Agent 工具系统 - 类型定义
 * 
 * 兼容 OpenAI Function Calling 格式
 */

// ==================== 工具定义类型 ====================

/**
 * JSON Schema 参数类型
 */
export type JSONSchemaType = "string" | "number" | "integer" | "boolean" | "object" | "array" | "null";

/**
 * JSON Schema 属性定义
 */
export interface JSONSchemaProperty {
  type: JSONSchemaType;
  description?: string;
  enum?: (string | number)[];
  default?: any;
  properties?: Record<string, JSONSchemaProperty>;
  items?: JSONSchemaProperty;
  required?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

/**
 * 工具参数定义（JSON Schema）
 */
export interface ToolParameters {
  type: "object";
  properties: Record<string, JSONSchemaProperty>;
  required?: string[];
}

/**
 * 工具定义（兼容 OpenAI function calling 格式）
 */
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolParameters;
}

/**
 * 工具执行结果
 */
export interface ToolResult {
  success: boolean;
  data?: any;
  error?: string;
  errorType?: "timeout" | "not_found" | "invalid_params" | "execution_error" | "rate_limit" | "unknown";
  metadata?: {
    executionTime?: number;
    toolName?: string;
    retryCount?: number;
    tokenUsage?: number;
  };
}

/**
 * 工具执行函数
 */
export type ToolExecuteFunction = (params: Record<string, any>) => Promise<ToolResult>;

/**
 * 完整的工具定义
 */
export interface Tool {
  definition: ToolDefinition;
  execute: ToolExecuteFunction;
  category?: string;
  tags?: string[];
  version?: string;
  enabled?: boolean;
  timeout?: number;  // 毫秒
  maxRetries?: number;
}

// ==================== 工具调用相关类型 ====================

/**
 * 工具调用请求（来自 LLM）
 */
export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: Record<string, any>;
}

/**
 * 工具调用结果
 */
export interface ToolCallResult {
  id: string;
  name: string;
  result: ToolResult;
}

// ==================== ReAct 相关类型 ====================

/**
 * ReAct 思考步骤
 */
export interface ReActStep {
  step: number;
  thought: string;
  action?: {
    tool: string;
    input: Record<string, any>;
  };
  observation?: string;
  timestamp: number;
  duration?: number;
}

/**
 * ReAct 执行结果
 */
export interface ReActResult {
  success: boolean;
  answer: string;
  steps: ReActStep[];
  totalTime: number;
  totalTokens?: number;
  toolsUsed: string[];
  error?: string;
}

// ==================== 上下文管理相关类型 ====================

/**
 * 消息角色
 */
export type MessageRole = "system" | "user" | "assistant" | "tool";

/**
 * 聊天消息
 */
export interface ChatMessage {
  role: MessageRole;
  content: string;
  tool_calls?: ToolCallRequest[];
  tool_call_id?: string;
  name?: string;
  timestamp?: number;
  tokens?: number;
}

/**
 * 上下文窗口配置
 */
export interface ContextWindowConfig {
  maxTokens: number;
  strategy: "sliding_window" | "summarize" | "hybrid";
  keepSystemPrompt: boolean;
  keepRecentMessages: number;
  summarizeThreshold: number;
}

/**
 * 上下文统计信息
 */
export interface ContextStats {
  totalMessages: number;
  totalTokens: number;
  systemTokens: number;
  conversationTokens: number;
  toolResultTokens: number;
  isCompressed: boolean;
  compressionRatio?: number;
}

// ==================== 工具注册表相关类型 ====================

/**
 * 工具注册表配置
 */
export interface ToolRegistryConfig {
  autoRegisterDefaults: boolean;
  enableCache: boolean;
  cacheTTL: number;  // 毫秒
  defaultTimeout: number;
  defaultMaxRetries: number;
}

/**
 * 工具注册选项
 */
export interface RegisterToolOptions {
  override?: boolean;
  enabled?: boolean;
  category?: string;
  tags?: string[];
}

/**
 * 工具执行选项
 */
export interface ExecuteToolOptions {
  timeout?: number;
  maxRetries?: number;
  retryDelay?: number;
  useCache?: boolean;
}
