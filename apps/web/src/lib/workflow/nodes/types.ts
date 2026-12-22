/**
 * 工作流节点 - 类型定义
 * 
 * 定义各种工作流节点的类型和配置
 */

import type { WorkflowContext } from "../types";

// ==================== 节点类型枚举 ====================

/**
 * 节点类型
 */
export type NodeType =
  | "start"        // 开始节点
  | "end"          // 结束节点
  | "llm"          // LLM 节点
  | "tool"         // 工具调用节点
  | "knowledge"    // 知识库检索节点
  | "http"         // HTTP 请求节点
  | "condition"    // 条件判断节点
  | "loop"         // 循环节点
  | "parallel"     // 并行节点
  | "wait"         // 等待节点
  | "code"         // 代码执行节点
  | "variable"     // 变量设置节点
  | "template"     // 模板渲染节点
  | "subworkflow"; // 子工作流节点

// ==================== 节点基础接口 ====================

/**
 * 节点基础配置
 */
export interface BaseNodeConfig {
  /** 节点 ID */
  id: string;
  /** 节点名称 */
  name: string;
  /** 节点类型 */
  type: NodeType;
  /** 节点描述 */
  description?: string;
  /** 输入变量映射 */
  inputs?: Record<string, string>;
  /** 输出变量名 */
  outputVar?: string;
  /** 错误处理 */
  onError?: {
    /** 重试次数 */
    retryCount?: number;
    /** 重试间隔（毫秒） */
    retryDelay?: number;
    /** 失败后跳转到的节点 */
    fallbackNode?: string;
    /** 失败策略：continue 继续 / stop 停止 / fallback 回退 */
    strategy?: "continue" | "stop" | "fallback";
  };
  /** 超时时间（毫秒） */
  timeout?: number;
}

// ==================== 各类型节点配置 ====================

/**
 * LLM 节点配置
 */
export interface LLMNodeConfig extends BaseNodeConfig {
  type: "llm";
  /** 模型名称 */
  model: string;
  /** 系统提示词 */
  systemPrompt?: string;
  /** 用户提示词模板 */
  promptTemplate: string;
  /** 温度参数 */
  temperature?: number;
  /** 最大 Token 数 */
  maxTokens?: number;
  /** 是否流式输出 */
  stream?: boolean;
  /** 输出格式：text / json */
  outputFormat?: "text" | "json";
}

/**
 * 工具调用节点配置
 */
export interface ToolNodeConfig extends BaseNodeConfig {
  type: "tool";
  /** 工具名称 */
  toolName: string;
  /** 工具参数 */
  toolParams: Record<string, any>;
  /** 是否使用 ReAct 模式 */
  useReAct?: boolean;
  /** ReAct 最大迭代次数 */
  maxIterations?: number;
}

/**
 * 知识库检索节点配置
 */
export interface KnowledgeNodeConfig extends BaseNodeConfig {
  type: "knowledge";
  /** 知识库 ID */
  knowledgeBaseId?: string;
  /** 查询文本模板 */
  queryTemplate: string;
  /** 返回结果数量 */
  topK?: number;
  /** 最小相似度分数 */
  minScore?: number;
  /** 是否使用混合搜索 */
  hybridSearch?: boolean;
  /** 输出格式：text / list / full */
  outputFormat?: "text" | "list" | "full";
}

/**
 * HTTP 请求节点配置
 */
export interface HTTPNodeConfig extends BaseNodeConfig {
  type: "http";
  /** 请求 URL */
  url: string;
  /** 请求方法 */
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  /** 请求头 */
  headers?: Record<string, string>;
  /** 请求体模板 */
  bodyTemplate?: string;
  /** 查询参数 */
  params?: Record<string, string>;
  /** 超时时间 */
  timeout?: number;
  /** 响应格式：json / text */
  responseFormat?: "json" | "text";
}

/**
 * 条件判断节点配置
 */
export interface ConditionNodeConfig extends BaseNodeConfig {
  type: "condition";
  /** 条件表达式 */
  condition: string;
  /** 条件为真时的下一个节点 */
  trueNode?: string;
  /** 条件为假时的下一个节点 */
  falseNode?: string;
  /** 分支配置（多分支） */
  branches?: Array<{
    condition: string;
    nodeId: string;
  }>;
}

/**
 * 循环节点配置
 */
export interface LoopNodeConfig extends BaseNodeConfig {
  type: "loop";
  /** 循环类型 */
  loopType: "for" | "while" | "forEach";
  /** 循环次数（for 循环） */
  iterations?: number;
  /** 循环条件（while 循环） */
  whileCondition?: string;
  /** 迭代变量名（forEach 循环） */
  iteratorVar?: string;
  /** 迭代数组变量名（forEach 循环） */
  arrayVar?: string;
  /** 循环体节点 ID */
  bodyNode: string;
  /** 最大迭代次数（防止死循环） */
  maxIterations?: number;
}

/**
 * 并行节点配置
 */
export interface ParallelNodeConfig extends BaseNodeConfig {
  type: "parallel";
  /** 并行执行的节点 ID 列表 */
  parallelNodes: string[];
  /** 是否等待所有节点完成 */
  waitForAll?: boolean;
  /** 成功阈值（多少个成功就算成功） */
  successThreshold?: number;
}

/**
 * 等待节点配置
 */
export interface WaitNodeConfig extends BaseNodeConfig {
  type: "wait";
  /** 等待类型 */
  waitType: "duration" | "until" | "event";
  /** 等待时长（毫秒） */
  duration?: number;
  /** 等待到的时间 */
  untilTime?: string;
  /** 等待的事件名 */
  eventName?: string;
}

/**
 * 代码执行节点配置
 */
export interface CodeNodeConfig extends BaseNodeConfig {
  type: "code";
  /** 代码语言 */
  language: "javascript" | "python";
  /** 代码内容 */
  code: string;
  /** 输入变量名列表 */
  inputVars?: string[];
  /** 输出变量名 */
  outputVar?: string;
}

/**
 * 变量设置节点配置
 */
export interface VariableNodeConfig extends BaseNodeConfig {
  type: "variable";
  /** 操作类型 */
  operation: "set" | "append" | "remove" | "clear";
  /** 变量名 */
  varName: string;
  /** 变量值模板 */
  valueTemplate?: string;
  /** 变量值（固定值） */
  value?: any;
}

/**
 * 模板渲染节点配置
 */
export interface TemplateNodeConfig extends BaseNodeConfig {
  type: "template";
  /** 模板内容 */
  template: string;
  /** 模板引擎：handlebars / mustache / simple */
  engine?: "handlebars" | "mustache" | "simple";
  /** 输出变量名 */
  outputVar: string;
}

/**
 * 子工作流节点配置
 */
export interface SubWorkflowNodeConfig extends BaseNodeConfig {
  type: "subworkflow";
  /** 子工作流 ID */
  workflowId: string;
  /** 输入映射 */
  inputMapping?: Record<string, string>;
  /** 输出映射 */
  outputMapping?: Record<string, string>;
}

// ==================== 节点执行结果 ====================

/**
 * 节点执行结果
 */
export interface NodeExecutionResult {
  /** 节点 ID */
  nodeId: string;
  /** 节点名称 */
  nodeName: string;
  /** 节点类型 */
  nodeType: NodeType;
  /** 执行状态 */
  status: "success" | "failed" | "skipped" | "timeout";
  /** 输出数据 */
  output?: any;
  /** 错误信息 */
  error?: string;
  /** 开始时间 */
  startTime: string;
  /** 结束时间 */
  endTime: string;
  /** 执行时长（毫秒） */
  duration: number;
  /** 重试次数 */
  retryCount?: number;
  /** 下一个节点 ID */
  nextNodeId?: string;
  /** 元数据 */
  metadata?: Record<string, any>;
}

// ==================== 节点执行器接口 ====================

/**
 * 节点执行器接口
 */
export interface INodeExecutor {
  /** 支持的节点类型 */
  supportedTypes: NodeType[];

  /**
   * 执行节点
   */
  execute(
    config: BaseNodeConfig,
    context: WorkflowContext,
    options?: NodeExecutionOptions
  ): Promise<NodeExecutionResult>;
}

/**
 * 节点执行选项
 */
export interface NodeExecutionOptions {
  /** 变量解析器 */
  resolveVariables?: (template: string, context: WorkflowContext) => string;
  /** LLM 客户端 */
  llmClient?: any;
  /** 工具注册表 */
  toolRegistry?: any;
  /** RAG 引擎 */
  ragEngine?: any;
  /** 超时时间 */
  timeout?: number;
}
