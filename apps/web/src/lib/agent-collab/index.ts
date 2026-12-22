// AgentCollab Framework - Core Export

// Types
export * from "./types";

// MessageBus
export { MessageBus, getMessageBus, resetMessageBus } from "./MessageBus";

// Memory
export { Memory, getMemory, resetMemory } from "./Memory";

// ToolRegistry
export {
  ToolRegistry,
  getToolRegistry,
  resetToolRegistry,
} from "./ToolRegistry";
export type { ToolRuntimeContext, ToolCallRecord } from "./ToolRegistry";

// Tool call parsing
export {
  parseToolCalls,
  stripToolCallBlocks,
  ToolCallStreamFilter,
} from "./ToolCallParser";
export type { ParsedToolCall } from "./ToolCallParser";

// Base Agents
export {
  BaseAgent,
  PlannerAgent,
  ExecutorAgent,
  ReviewerAgent,
  CoordinatorAgent,
} from "./BaseAgent";

// Coordinator
export { Coordinator } from "./Coordinator";
export type { ToolExecutionOutcome } from "./Coordinator";

// Helper function to create a complete framework instance
import { MessageBus } from "./MessageBus";
import { Memory } from "./Memory";
import { ToolRegistry, ToolRuntimeContext } from "./ToolRegistry";
import { Coordinator } from "./Coordinator";
import { IAgent } from "./types";

export interface AgentCollabFramework {
  messageBus: MessageBus;
  memory: Memory;
  toolRegistry: ToolRegistry;
  coordinator: Coordinator;
}

/**
 * 创建AgentCollab框架实例
 *
 * @param context 工具运行时上下文（baseUrl 等），用于让注册的工具
 *                能够真实访问站内搜索 / 知识库接口
 */
export function createAgentCollabFramework(
  context?: Partial<ToolRuntimeContext>
): AgentCollabFramework {
  const messageBus = new MessageBus();
  const memory = new Memory();
  const toolRegistry = new ToolRegistry(
    context ? ({ baseUrl: "", ...context } as ToolRuntimeContext) : undefined
  );
  const coordinator = new Coordinator(messageBus, memory, toolRegistry);

  return {
    messageBus,
    memory,
    toolRegistry,
    coordinator,
  };
}

/**
 * 使用框架执行任务
 */
export async function executeTaskWithFramework(
  agents: IAgent[],
  task: any
): Promise<any> {
  const framework = createAgentCollabFramework();

  // 注册所有Agent
  for (const agent of agents) {
    framework.coordinator.registerAgent(agent);
  }

  // 执行任务
  return await framework.coordinator.executeTask(task);
}
