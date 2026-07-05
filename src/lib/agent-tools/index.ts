/**
 * Agent 工具系统 - 统一导出入口
 * 
 * 提供完整的 Agent 工具调用和 ReAct 推理能力
 */

// 类型
export * from "./types";

// 工具注册表
export { ToolRegistry, getToolRegistry, resetToolRegistry } from "./registry";

// ReAct Agent
export { ReActAgent } from "./react-agent";
export type { ReActAgentConfig, LLMClient } from "./react-agent";

// 基础工具
export { default as textProcessTool } from "./tools/text-process";
export { default as httpRequestTool } from "./tools/http-request";

/**
 * 快速创建一个带默认工具的 ToolRegistry
 */
export function createToolRegistryWithDefaults() {
  const registry = new (require("./registry").ToolRegistry)();

  // 注册额外的工具
  try {
    registry.register(require("./tools/text-process").default);
  } catch (e) {
    // 忽略
  }

  try {
    registry.register(require("./tools/http-request").default);
  } catch (e) {
    // 忽略
  }

  return registry;
}

/**
 * 快速创建一个 ReAct Agent
 */
export function createReActAgent(
  llmClient: any,
  options?: {
    toolRegistry?: any;
    maxIterations?: number;
    systemPrompt?: string;
    temperature?: number;
  }
) {
  const { ReActAgent } = require("./react-agent");
  const toolRegistry = options?.toolRegistry || createToolRegistryWithDefaults();

  return new ReActAgent(llmClient, toolRegistry, {
    maxIterations: options?.maxIterations,
    systemPrompt: options?.systemPrompt,
    temperature: options?.temperature,
  });
}
