/**
 * 多 Agent 协作统一入口
 * 
 * 第三阶段：三层内容架构的完整实现
 * 
 * 三层架构：
 * ┌─────────────────────────────────────────┐
 * │  顶层：用户对话层（CEO/调度 Agent）       │
 * │  - 接收用户需求                           │
 * │  - 任务拆解与分发                         │
 * │  - 结果汇总与统一输出                      │
 * │  - 面向用户的 Markdown 报告               │
 * └─────────────────────────────────────────┘
 *                    ↓
 * ┌─────────────────────────────────────────┐
 * │  中层：子任务执行层（专业 Agent）         │
 * │  - 客户分析 Agent                         │
 * │  - 同比测算 Agent                         │
 * │  - 预测建模 Agent                         │
 * │  - 输出标准 JSON 结构化数据               │
 * └─────────────────────────────────────────┘
 *                    ↓
 * ┌─────────────────────────────────────────┐
 * │  底层：工具/存储层（数据工具）            │
 * │  - 外贸数据工具                           │
 * │  - 营销数据工具                           │
 * │  - 文件/数据库操作                        │
 * │  - 原始数据查询与计算                     │
 * └─────────────────────────────────────────┘
 */

import {
  getAllSpecialistAgents,
  getSpecialistAgent,
  SpecialistAgentType,
  SpecialistAgentConfig,
  findAgentsByCapability,
} from "./specialist-agents";
import {
  executeSpecialistAgent,
  executeAgentPipeline,
  AgentExecutionResult,
} from "./specialist-agent-executor";
import {
  orchestrateAnalysis,
  decomposeTask,
  assembleReport,
  OrchestratorResult,
  TaskDecomposition,
  SubTask,
} from "./orchestrator-agent";
import {
  AgentStructuredOutput,
  StructuredDataMeta,
  renderAnalysisReport,
  AnalysisReport,
  formatAgentOutput,
} from "./output-formatting";

// ================================================================
// 协作模式枚举
// ================================================================

export type CollaborationMode =
  | "auto"
  | "single_agent"
  | "specialist_pipeline"
  | "full_collaboration";

// ================================================================
// 协作请求参数
// ================================================================

export interface CollaborationRequest {
  query: string;
  mode?: CollaborationMode;
  region?: string;
  userId?: string;
  conversationId?: string;
  context?: Record<string, any>;
}

// ================================================================
// 协作响应
// ================================================================

export interface CollaborationResponse {
  success: boolean;
  mode: CollaborationMode;
  taskDescription: string;
  report: string;
  subtasks?: SubTask[];
  internalData?: {
    task_id: string;
    source: string;
    subtasks?: SubTask[];
    raw_results?: AgentExecutionResult[];
    generated_at: number;
  };
  error?: string;
}

// ================================================================
// 协作管理器
// ================================================================

export class CollaborationManager {
  private static instance: CollaborationManager;

  private constructor() {}

  static getInstance(): CollaborationManager {
    if (!CollaborationManager.instance) {
      CollaborationManager.instance = new CollaborationManager();
    }
    return CollaborationManager.instance;
  }

  /**
   * 执行协作任务
   */
  async execute(request: CollaborationRequest): Promise<CollaborationResponse> {
    const { query, mode = "auto", region, context } = request;

    try {
      const resolvedMode = mode === "auto"
        ? this.detectOptimalMode(query)
        : mode;

      switch (resolvedMode) {
        case "specialist_pipeline":
        case "full_collaboration":
          return this.executeOrchestrated(query, resolvedMode, region);

        case "single_agent":
        default:
          return this.executeSingleAgent(query, region);
      }
    } catch (error: any) {
      return {
        success: false,
        mode: request.mode || "auto",
        taskDescription: query,
        report: "",
        error: error.message || String(error),
      };
    }
  }

  /**
   * 检测最优协作模式
   */
  private detectOptimalMode(query: string): CollaborationMode {
    const lower = query.toLowerCase();

    const analysisKeywords = ["分析", "对比", "预测", "规划", "评估", "报告"];
    const tradeKeywords = ["外贸", "客户", "营收", "订单", "销售", "业务"];

    const hasAnalysis = analysisKeywords.some(k => lower.includes(k));
    const hasTrade = tradeKeywords.some(k => lower.includes(k));
    const hasMultipleDimensions = 
      (lower.includes("客户") && lower.includes("同比")) ||
      (lower.includes("营收") && lower.includes("预测")) ||
      (lower.includes("分析") && lower.includes("对比")) ||
      lower.includes("q4") || lower.includes("季度");

    if (hasAnalysis && hasTrade && hasMultipleDimensions) {
      return "specialist_pipeline";
    }

    if (hasAnalysis && hasTrade) {
      return "specialist_pipeline";
    }

    return "single_agent";
  }

  /**
   * 执行顶层调度模式（多专业 Agent 协作）
   */
  private async executeOrchestrated(
    query: string,
    mode: CollaborationMode,
    region?: string
  ): Promise<CollaborationResponse> {
    const result = await orchestrateAnalysis(query, {
      region,
      parallel: mode === "full_collaboration",
    });

    return {
      success: result.success,
      mode,
      taskDescription: result.taskDescription,
      report: result.report,
      subtasks: result.subtasks,
      internalData: result.internalData,
    };
  }

  /**
   * 执行单 Agent 模式（回退到普通 LLM 对话）
   */
  private async executeSingleAgent(
    query: string,
    region?: string
  ): Promise<CollaborationResponse> {
    return {
      success: true,
      mode: "single_agent",
      taskDescription: query,
      report: "",
      internalData: {
        task_id: `task_${Date.now()}`,
        source: "single_agent",
        generated_at: Date.now(),
      },
    };
  }

  /**
   * 获取所有可用的专业 Agent
   */
  getAvailableAgents(): SpecialistAgentConfig[] {
    return getAllSpecialistAgents();
  }

  /**
   * 获取指定专业 Agent 的配置
   */
  getAgentConfig(agentId: SpecialistAgentType): SpecialistAgentConfig | undefined {
    return getSpecialistAgent(agentId);
  }

  /**
   * 执行单个专业 Agent
   */
  async executeAgent(
    agentId: SpecialistAgentType,
    params: Record<string, any> = {}
  ): Promise<AgentExecutionResult> {
    return executeSpecialistAgent(agentId, params);
  }

  /**
   * 执行 Agent 管道
   */
  async executePipeline(
    agentIds: SpecialistAgentType[],
    params: Record<string, any> = {}
  ): Promise<AgentExecutionResult[]> {
    return executeAgentPipeline(agentIds, params);
  }

  /**
   * 拆解任务
   */
  decomposeTask(query: string, region?: string): TaskDecomposition {
    return decomposeTask(query, region);
  }

  /**
   * 组装报告
   */
  assembleReport(
    query: string,
    results: AgentExecutionResult[],
    region?: string
  ): string {
    return assembleReport(query, results, region);
  }
}

// ================================================================
// 导出单例
// ================================================================

export const collaborationManager = CollaborationManager.getInstance();

export default collaborationManager;

// ================================================================
// 便捷函数
// ================================================================

export async function runCollaboration(
  query: string,
  options: {
    mode?: CollaborationMode;
    region?: string;
    context?: Record<string, any>;
  } = {}
): Promise<CollaborationResponse> {
  return collaborationManager.execute({
    query,
    ...options,
  });
}

export function formatOutput(content: string): string {
  return formatAgentOutput(content);
}

export { renderAnalysisReport };
export type { AnalysisReport };

// ================================================================
// 与通用协作引擎的桥接（可选，用于更复杂的协作场景）
// ================================================================

import { CollaborationEngine, type AgentInstance as EngineAgentInstance } from './collaboration-engine';
import type { SubTaskExecutionContext, SubTaskResult } from './collaboration-engine';

/**
 * 将专业 Agent 适配为通用协作引擎可用的 Agent 实例
 */
export function adaptSpecialistAgentToEngine(
  agentId: SpecialistAgentType,
  agentConfig: SpecialistAgentConfig
): EngineAgentInstance {
  return {
    id: agentId,
    name: agentConfig.name,
    role: agentConfig.domain,
    capabilities: agentConfig.capabilities,
    execute: async (context: SubTaskExecutionContext): Promise<SubTaskResult> => {
      const startTime = Date.now();
      try {
        const params = { ...context };
        delete (params as any).subtaskId;
        delete (params as any).title;
        const result = await executeSpecialistAgent(agentId, params);

        return {
          subtaskId: context.subtaskId,
          status: result.success ? 'success' : 'failed',
          output: result.output ? JSON.stringify(result.output) : result.error || '',
          metadata: {
            executionTime: Date.now() - startTime,
          },
          error: result.success ? undefined : result.error,
        };
      } catch (error: any) {
        return {
          subtaskId: context.subtaskId,
          status: 'failed',
          output: '',
          metadata: {
            executionTime: Date.now() - startTime,
          },
          error: error.message || String(error),
        };
      }
    },
  };
}

/**
 * 创建外贸业务专用的协作引擎实例
 * 
 * 这是第三阶段的高级功能，将专业 Agent 体系与通用协作引擎结合，
 * 支持更复杂的多 Agent 协作场景（如带评审、迭代的完整协作流程）
 */
export function createTradeCollaborationEngine(
  options: {
    llmClient: any;
    toolRegistry: any;
    memory: any;
  }
): CollaborationEngine {
  const specialistAgents = getAllSpecialistAgents();
  const agentMap = new Map<string, EngineAgentInstance>();

  for (const agent of specialistAgents) {
    const adapted = adaptSpecialistAgentToEngine(agent.id, agent);
    agentMap.set(agent.id, adapted);
  }

  const engine = new CollaborationEngine({
    llmClient: options.llmClient,
    toolRegistry: options.toolRegistry,
    memory: options.memory,
    agentProvider: async (role: string, capabilities: string[]) => {
      const matched = findAgentsByCapability(
        capabilities.join(' ') || role
      );
      if (matched.length > 0) {
        return agentMap.get(matched[0].id)!;
      }
      const fallback = agentMap.values().next().value;
      if (!fallback) {
        throw new Error('No available specialist agents');
      }
      return fallback;
    },
  });

  return engine;
}
