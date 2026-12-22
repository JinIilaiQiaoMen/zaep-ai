/**
 * ZAEP 核心能力模块 - 统一导出入口
 * 
 * 包含：Agent 工具系统、RAG 知识库引擎、工作流执行引擎
 */

// ========== Agent 工具系统 ==========
export * from "./agent-tools/types";
export { ToolRegistry } from "./agent-tools/registry";
export { ReActAgent } from "./agent-tools/react-agent";
export { ContextManager } from "./agent-tools/context-manager";

// 工具
export { textProcessTool as TextProcessTool } from "./agent-tools/tools/text-process";
export { httpRequestTool as HTTPRequestTool } from "./agent-tools/tools/http-request";
export { FileTool } from "./agent-tools/tools/file-operations";
export { CalculatorTool } from "./agent-tools/tools/calculator";
export { DateTimeTool } from "./agent-tools/tools/datetime";

// ========== RAG 知识库引擎 ==========
export * from "./rag/types";
export { RAGEngine } from "./rag/engine";
export { TextChunker } from "./rag/text-chunker";
export { VectorStore } from "./rag/vector-store";
export { EmbeddingClient } from "./rag/embedding-client";
export { DocumentParser } from "./rag/document-parser";

// ========== 工作流执行引擎 ==========
export * from "./workflow/types";
export * from "./workflow/nodes/types";
export { EnhancedWorkflowExecutor } from "./workflow/enhanced-executor";

// ========== 快捷创建函数 ==========

/**
 * 创建带默认工具的工具注册表
 */
export function createToolRegistryWithDefaults() {
  const { ToolRegistry } = require("./agent-tools/registry");
  const { TextProcessTool } = require("./agent-tools/tools/text-process");
  const { HTTPRequestTool } = require("./agent-tools/tools/http-request");
  const { FileTool } = require("./agent-tools/tools/file-operations");
  const { CalculatorTool } = require("./agent-tools/tools/calculator");
  const { DateTimeTool } = require("./agent-tools/tools/datetime");

  const registry = new ToolRegistry();

  // 注册默认工具
  registry.register(new TextProcessTool());
  registry.register(new HTTPRequestTool());
  registry.register(new FileTool());
  registry.register(new CalculatorTool());
  registry.register(new DateTimeTool());

  return registry;
}

/**
 * 创建 ReAct Agent
 */
export function createReActAgent(options?: {
  llmClient?: any;
  toolRegistry?: any;
  maxIterations?: number;
  temperature?: number;
  debug?: boolean;
}) {
  const { ReActAgent } = require("./agent-tools/react-agent");

  return new ReActAgent({
    llmClient: options?.llmClient,
    toolRegistry: options?.toolRegistry || createToolRegistryWithDefaults(),
    maxIterations: options?.maxIterations ?? 10,
    temperature: options?.temperature ?? 0.7,
    debug: options?.debug ?? false,
  });
}

/**
 * 创建 RAG 引擎
 */
export function createRAGEngine(config?: {
  chunkSize?: number;
  chunkOverlap?: number;
  chunkStrategy?: "fixed" | "semantic" | "sentence" | "paragraph" | "recursive";
  embeddingProvider?: "openai" | "ollama" | "coze" | "custom";
  embeddingModel?: string;
  embeddingApiUrl?: string;
  embeddingApiKey?: string;
  topK?: number;
  minScore?: number;
  hybridSearch?: boolean;
}) {
  const { RAGEngine } = require("./rag/engine");

  return new RAGEngine({
    chunkConfig: {
      strategy: config?.chunkStrategy ?? "recursive",
      chunkSize: config?.chunkSize ?? 1000,
      chunkOverlap: config?.chunkOverlap ?? 200,
    },
    embeddingConfig: {
      provider: config?.embeddingProvider ?? "ollama",
      model: config?.embeddingModel ?? "nomic-embed-text",
      apiUrl: config?.embeddingApiUrl,
      apiKey: config?.embeddingApiKey,
    },
    topK: config?.topK ?? 5,
    minScore: config?.minScore ?? 0.0,
    hybridSearch: {
      enabled: config?.hybridSearch ?? false,
    },
  });
}

/**
 * 创建增强版工作流执行器
 */
export function createWorkflowExecutor(options?: {
  llmClient?: any;
  toolRegistry?: any;
  ragEngine?: any;
}) {
  const { EnhancedWorkflowExecutor } = require("./workflow/enhanced-executor");

  return new EnhancedWorkflowExecutor({
    llmClient: options?.llmClient,
    toolRegistry: options?.toolRegistry,
    ragEngine: options?.ragEngine,
  });
}
