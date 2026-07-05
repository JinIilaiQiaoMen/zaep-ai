/**
 * ReActAgentExecutor - ReAct 智能体执行器
 *
 * 封装 ReActAgent，集成到 agent-collab 体系中，
 * 提供标准化的任务执行接口，支持角色专属工具绑定和进度回调。
 */

import { ReActAgent, ReActAgentConfig, LLMClient } from "../agent-tools/react-agent";
import { ToolRegistry } from "../agent-tools/registry";
import type { ReActResult, ReActStep } from "../agent-tools/types";

// ==================== 类型定义 ====================

/**
 * Agent 角色类型
 */
export type AgentRole =
  | "product_planner"
  | "tech_developer"
  | "data_analyst"
  | "marketing_promoter"
  | "operations_customer_service";

/**
 * 进度回调函数
 */
export type ProgressCallback = (progress: number, message: string) => void;

/**
 * Agent 执行结果（标准化输出格式）
 */
export interface AgentResult {
  /** 是否成功 */
  success: boolean;
  /** 最终答案/输出内容 */
  answer: string;
  /** 执行步骤详情 */
  steps: ReActStep[];
  /** 总执行时间（毫秒） */
  totalTime: number;
  /** 总 Token 消耗 */
  totalTokens?: number;
  /** 使用的工具列表 */
  toolsUsed: string[];
  /** 错误信息（失败时） */
  error?: string;
  /** 角色信息 */
  role?: AgentRole;
  /** 元数据 */
  metadata?: Record<string, unknown>;
}

/**
 * 任务执行上下文
 */
export interface TaskExecutionContext {
  /** 会话 ID */
  sessionId?: string;
  /** 工作流 ID */
  workflowId?: string;
  /** 任务 ID */
  taskId?: string;
  /** 历史消息 */
  history?: Array<{ role: string; content: string }>;
  /** 附加上下文数据 */
  data?: Record<string, unknown>;
}

/**
 * Agent 配置
 */
export interface ReActExecutorConfig {
  /** Agent 角色 */
  role?: AgentRole;
  /** Agent 名称 */
  name?: string;
  /** ReAct 配置 */
  reactConfig?: Partial<ReActAgentConfig>;
  /** 自定义系统提示词 */
  systemPrompt?: string;
  /** 是否自动绑定角色工具 */
  autoBindRoleTools?: boolean;
}

// ==================== 角色-工具映射 ====================

/**
 * 角色到工具集的映射
 *
 * 产品/策划: text-process, file-operations, knowledge-search, http-request
 * 技术/开发: code-tools, text-process, file-operations, http-request
 * 数据/分析: data-tools, calculator, knowledge-search, text-process
 * 营销/推广: content-tools, http-request, data-tools, text-process
 * 运营/客服: text-process, knowledge-search, office-tools, datetime
 */
const ROLE_TOOL_MAP: Record<AgentRole, string[]> = {
  product_planner: [
    "text_process",
    "file_operations",
    "knowledge_search",
    "http_request",
  ],
  tech_developer: [
    "code_generate",
    "code_execute",
    "code_review",
    "code_explain",
    "text_process",
    "file_operations",
    "http_request",
  ],
  data_analyst: [
    "sql_query",
    "data_filter",
    "data_aggregate",
    "data_sort",
    "calculator",
    "knowledge_search",
    "text_process",
  ],
  marketing_promoter: [
    "content_tools",
    "http_request",
    "data_tools",
    "text_process",
  ],
  operations_customer_service: [
    "text_process",
    "knowledge_search",
    "office_tools",
    "get_current_time",
  ],
};

/**
 * 角色描述映射（用于构建系统提示词）
 */
const ROLE_DESCRIPTION_MAP: Record<AgentRole, string> = {
  product_planner: `你是一个专业的产品策划师，擅长：
- 分析用户需求和市场趋势
- 规划产品功能和用户体验
- 撰写产品需求文档（PRD）
- 设计产品原型和交互流程
- 协调研发、设计、运营等各方资源`,

  tech_developer: `你是一个资深的技术开发工程师，擅长：
- 系统架构设计和技术选型
- 编写高质量、可维护的代码
- 代码审查和质量保证
- 问题排查和性能优化
- 技术方案文档编写`,

  data_analyst: `你是一个专业的数据分析师，擅长：
- 数据采集、清洗和预处理
- 统计分析和数据建模
- 数据可视化和报表制作
- 业务洞察和趋势预测
- 数据驱动的决策支持`,

  marketing_promoter: `你是一个经验丰富的营销推广专家，擅长：
- 市场调研和竞品分析
- 内容策划和文案创作
- 推广渠道规划和执行
- 用户增长和转化优化
- 营销数据分析和效果评估`,

  operations_customer_service: `你是一个专业的运营客服专家，擅长：
- 客户咨询解答和问题处理
- 运营数据分析和报告撰写
- 用户反馈收集和整理
- 办公文档处理和日程管理
- 服务流程优化和质量提升`,
};

// ==================== ReActAgentExecutor 类 ====================

/**
 * ReActAgentExecutor - 可执行的智能体执行器
 *
 * 封装 ReActAgent，提供标准化的任务执行接口，
 * 支持角色专属工具绑定、进度回调和流式输出。
 */
export class ReActAgentExecutor {
  private agentConfig: ReActExecutorConfig;
  private llmClient: LLMClient;
  private toolRegistry: ToolRegistry;
  private reactAgent: ReActAgent | null = null;
  private onProgress: ProgressCallback | null = null;

  constructor(
    agentConfig: ReActExecutorConfig,
    llmClient: LLMClient,
    toolRegistry: ToolRegistry
  ) {
    this.agentConfig = agentConfig;
    this.llmClient = llmClient;
    this.toolRegistry = toolRegistry;

    if (agentConfig.autoBindRoleTools !== false && agentConfig.role) {
      this.bindRoleTools(agentConfig.role);
    }

    this.initializeAgent();
  }

  /**
   * 初始化 ReActAgent
   */
  private initializeAgent(): void {
    const systemPrompt = this.buildSystemPrompt();

    this.reactAgent = new ReActAgent(
      this.llmClient,
      this.toolRegistry,
      {
        ...this.agentConfig.reactConfig,
        systemPrompt,
      }
    );
  }

  /**
   * 构建系统提示词
   */
  private buildSystemPrompt(): string {
    const role = this.agentConfig.role;
    const customPrompt = this.agentConfig.systemPrompt;

    if (customPrompt) {
      return customPrompt;
    }

    if (role && ROLE_DESCRIPTION_MAP[role]) {
      const roleDescription = ROLE_DESCRIPTION_MAP[role];
      const toolDescriptions = this.toolRegistry.getToolDescriptions();

      return `你是一个专业的 AI 助手，擅长通过思考和使用工具来解决问题。

## 角色定位
${roleDescription}

## 工作方式
你采用"思考-行动-观察"的循环模式来解决问题：
1. **思考**：分析问题，决定下一步该做什么
2. **行动**：如果需要，调用合适的工具
3. **观察**：查看工具返回的结果
4. 重复以上步骤，直到找到答案

## 可用工具
${toolDescriptions}

## 回答格式
请使用以下格式进行思考和行动：

\`\`\`
Thought: 你的思考过程，分析问题，决定下一步
Action: 工具名称
Action Input: {"参数名": "参数值"}
\`\`\`

或者，如果你已经有了最终答案：

\`\`\`
Thought: 我已经有了足够的信息来回答问题
Final Answer: 你的最终答案
\`\`\`

## 注意事项
1. 每次只调用一个工具
2. 仔细观察工具返回的结果
3. 如果工具返回错误，尝试其他方法或工具
4. 不要编造信息，只使用工具返回的结果
5. 回答要简洁明了，直接回答问题
6. 如果多次尝试都失败，请诚实说明`;
    }

    return "";
  }

  /**
   * 绑定角色专属工具集
   *
   * 根据 Agent 角色自动启用/禁用对应的工具，
   * 确保 Agent 只能访问与其角色相关的工具。
   */
  bindRoleTools(role: AgentRole): void {
    const allowedTools = ROLE_TOOL_MAP[role] || [];

    const allTools = this.toolRegistry.getAll(true);
    for (const tool of allTools) {
      const toolName = tool.definition.name;
      if (allowedTools.includes(toolName)) {
        this.toolRegistry.enable(toolName);
      } else {
        this.toolRegistry.disable(toolName);
      }
    }
  }

  /**
   * 设置进度回调
   */
  setProgressCallback(callback: ProgressCallback | null): void {
    this.onProgress = callback;
  }

  /**
   * 触发进度更新
   */
  private reportProgress(progress: number, message: string): void {
    if (this.onProgress) {
      try {
        this.onProgress(progress, message);
      } catch {
        // 忽略回调错误
      }
    }
  }

  /**
   * 执行任务（非流式）
   *
   * @param task - 任务描述
   * @param context - 执行上下文
   * @returns 标准化的 Agent 执行结果
   */
  async executeTask(
    task: string,
    context?: TaskExecutionContext
  ): Promise<AgentResult> {
    if (!this.reactAgent) {
      return {
        success: false,
        answer: "",
        steps: [],
        totalTime: 0,
        toolsUsed: [],
        error: "Agent not initialized",
        role: this.agentConfig.role,
      };
    }

    this.reportProgress(0, "开始执行任务...");

    const startTime = Date.now();

    try {
      const query = this.buildQuery(task, context);

      this.reportProgress(10, "正在思考任务...");

      const result: ReActResult = await this.reactAgent.run(query);

      this.reportProgress(90, "整理执行结果...");

      const agentResult: AgentResult = {
        success: result.success,
        answer: result.answer,
        steps: result.steps,
        totalTime: result.totalTime,
        totalTokens: result.totalTokens,
        toolsUsed: result.toolsUsed,
        error: result.error,
        role: this.agentConfig.role,
        metadata: {
          sessionId: context?.sessionId,
          workflowId: context?.workflowId,
          taskId: context?.taskId,
          executionTime: Date.now() - startTime,
        },
      };

      this.reportProgress(100, result.success ? "任务执行完成" : "任务执行失败");

      return agentResult;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";

      this.reportProgress(100, `任务执行出错: ${errorMessage}`);

      return {
        success: false,
        answer: "",
        steps: this.reactAgent?.getSteps() || [],
        totalTime: Date.now() - startTime,
        toolsUsed: this.reactAgent?.getToolsUsed() || [],
        error: errorMessage,
        role: this.agentConfig.role,
        metadata: {
          sessionId: context?.sessionId,
          workflowId: context?.workflowId,
          taskId: context?.taskId,
        },
      };
    }
  }

  /**
   * 流式执行任务
   *
   * @param task - 任务描述
   * @param context - 执行上下文
   * @yields 逐步输出的文本内容
   */
  async *executeTaskStream(
    task: string,
    context?: TaskExecutionContext
  ): AsyncGenerator<string> {
    if (!this.reactAgent) {
      yield JSON.stringify({
        type: "error",
        message: "Agent not initialized",
      });
      return;
    }

    this.reportProgress(0, "开始执行任务...");

    try {
      const query = this.buildQuery(task, context);

      this.reportProgress(10, "正在思考任务...");

      const stream = this.reactAgent.runStream(query);

      let isFirstChunk = true;
      for await (const chunk of stream) {
        if (isFirstChunk) {
          this.reportProgress(50, "正在生成结果...");
          isFirstChunk = false;
        }

        yield chunk;
      }

      this.reportProgress(100, "任务执行完成");
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      this.reportProgress(100, `任务执行出错: ${errorMessage}`);

      yield JSON.stringify({
        type: "error",
        message: errorMessage,
      });
    }
  }

  /**
   * 构建查询语句（包含上下文信息）
   */
  private buildQuery(task: string, context?: TaskExecutionContext): string {
    if (!context || (!context.history && !context.data)) {
      return task;
    }

    const parts: string[] = [];

    if (context.history && context.history.length > 0) {
      parts.push("## 历史对话");
      for (const msg of context.history) {
        parts.push(`${msg.role}: ${msg.content}`);
      }
      parts.push("");
    }

    if (context.data) {
      parts.push("## 上下文数据");
      parts.push(JSON.stringify(context.data, null, 2));
      parts.push("");
    }

    parts.push("## 当前任务");
    parts.push(task);

    return parts.join("\n");
  }

  /**
   * 获取当前 Agent 角色
   */
  getRole(): AgentRole | undefined {
    return this.agentConfig.role;
  }

  /**
   * 获取 Agent 名称
   */
  getName(): string | undefined {
    return this.agentConfig.name;
  }

  /**
   * 获取可用工具列表
   */
  getAvailableTools(): string[] {
    return this.toolRegistry
      .getAll()
      .map((t) => t.definition.name);
  }

  /**
   * 重置 Agent 状态
   */
  reset(): void {
    if (this.reactAgent) {
      this.reactAgent.reset();
    }
  }

  /**
   * 获取角色对应的工具列表
   */
  static getRoleTools(role: AgentRole): string[] {
    return ROLE_TOOL_MAP[role] || [];
  }

  /**
   * 获取所有支持的角色
   */
  static getSupportedRoles(): AgentRole[] {
    return Object.keys(ROLE_TOOL_MAP) as AgentRole[];
  }
}

export default ReActAgentExecutor;
