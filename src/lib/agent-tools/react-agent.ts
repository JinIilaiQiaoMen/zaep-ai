/**
 * ReAct Agent - 思考-行动-观察 循环推理模式
 * 
 * 实现了 ReAct (Reasoning + Acting) 模式，
 * Agent 可以自主思考、调用工具、观察结果、继续推理，直到得出答案。
 */

import { ToolRegistry } from "./registry";
import {
  ReActStep,
  ReActResult,
  ChatMessage,
  ContextWindowConfig,
  ContextStats,
  ToolCallRequest,
} from "./types";

export interface ReActAgentConfig {
  /** 最大迭代次数 */
  maxIterations?: number;
  /** 最大 Token 数 */
  maxTokens?: number;
  /** 系统提示词 */
  systemPrompt?: string;
  /** 温度参数 */
  temperature?: number;
  /** 是否流式输出 */
  stream?: boolean;
  /** 上下文窗口配置 */
  contextConfig?: Partial<ContextWindowConfig>;
  /** 调试模式 */
  debug?: boolean;
}

export interface LLMClient {
  chat(messages: ChatMessage[], options?: any): Promise<{
    content: string;
    tool_calls?: ToolCallRequest[];
    totalTokens?: number;
  }>;
  chatStream?(messages: ChatMessage[], options?: any): AsyncGenerator<string>;
}

/**
 * ReAct Agent 类
 * 
 * 使用方法：
 * 1. 创建 LLM 客户端
 * 2. 创建 ToolRegistry 并注册工具
 * 3. 创建 ReActAgent
 * 4. 调用 run() 方法执行任务
 */
export class ReActAgent {
  private llmClient: LLMClient;
  private toolRegistry: ToolRegistry;
  private config: Omit<Required<ReActAgentConfig>, "contextConfig"> & { contextConfig: ContextWindowConfig };
  private steps: ReActStep[] = [];
  private messages: ChatMessage[] = [];
  private totalTokens: number = 0;
  private toolsUsed: Set<string> = new Set();

  constructor(
    llmClient: LLMClient,
    toolRegistry: ToolRegistry,
    config?: ReActAgentConfig
  ) {
    this.llmClient = llmClient;
    this.toolRegistry = toolRegistry;
    this.config = {
      maxIterations: config?.maxIterations ?? 10,
      maxTokens: config?.maxTokens ?? 8000,
      systemPrompt: config?.systemPrompt ?? this.getDefaultSystemPrompt(),
      temperature: config?.temperature ?? 0.7,
      stream: config?.stream ?? false,
      contextConfig: {
        maxTokens: config?.contextConfig?.maxTokens ?? 6000,
        strategy: config?.contextConfig?.strategy ?? "sliding_window",
        keepSystemPrompt: config?.contextConfig?.keepSystemPrompt ?? true,
        keepRecentMessages: config?.contextConfig?.keepRecentMessages ?? 10,
        summarizeThreshold: config?.contextConfig?.summarizeThreshold ?? 0.8,
      },
      debug: config?.debug ?? false,
    };
  }

  /**
   * 运行 Agent，执行任务
   */
  async run(query: string): Promise<ReActResult> {
    const startTime = Date.now();
    this.steps = [];
    this.toolsUsed = new Set();
    this.totalTokens = 0;

    try {
      // 初始化消息
      this.messages = [
        { role: "system", content: this.config.systemPrompt },
        { role: "user", content: query },
      ];

      // ReAct 循环
      for (let i = 0; i < this.config.maxIterations; i++) {
        const stepStartTime = Date.now();

        // 检查上下文窗口
        this.checkAndCompressContext();

        // 第 1 步：思考（Thought）
        if (this.config.debug) {
          console.log(`[ReAct] Step ${i + 1}: Thinking...`);
        }

        const thought = await this.think();

        if (this.config.debug) {
          console.log(`[ReAct] Thought: ${thought.substring(0, 100)}...`);
        }

        // 第 2 步：判断是否需要调用工具
        const action = this.parseAction(thought);

        if (!action) {
          // 不需要工具，直接给出答案
          const finalAnswer = this.extractFinalAnswer(thought);

          this.steps.push({
            step: i + 1,
            thought: thought,
            observation: finalAnswer,
            timestamp: Date.now(),
            duration: Date.now() - stepStartTime,
          });

          return {
            success: true,
            answer: finalAnswer,
            steps: this.steps,
            totalTime: Date.now() - startTime,
            totalTokens: this.totalTokens,
            toolsUsed: Array.from(this.toolsUsed),
          };
        }

        // 第 3 步：行动（Action）- 调用工具
        if (this.config.debug) {
          console.log(`[ReAct] Action: ${action.tool} with input`, action.input);
        }

        this.steps.push({
          step: i + 1,
          thought: thought,
          action: action,
          timestamp: Date.now(),
        });

        // 第 4 步：观察（Observation）- 获取工具结果
        const observation = await this.observe(action.tool, action.input);

        if (this.config.debug) {
          console.log(`[ReAct] Observation: ${JSON.stringify(observation).substring(0, 100)}...`);
        }

        // 更新当前步骤
        this.steps[i].observation = JSON.stringify(observation);
        this.steps[i].duration = Date.now() - stepStartTime;

        // 记录使用的工具
        this.toolsUsed.add(action.tool);

        // 将工具结果添加到消息历史
        this.messages.push({
          role: "assistant",
          content: thought,
        });

        this.messages.push({
          role: "tool",
          content: JSON.stringify(observation),
          name: action.tool,
        });
      }

      // 达到最大迭代次数，强制结束
      return {
        success: false,
        answer: "抱歉，我无法在规定的步骤内完成任务。请尝试简化问题或提供更多信息。",
        steps: this.steps,
        totalTime: Date.now() - startTime,
        totalTokens: this.totalTokens,
        toolsUsed: Array.from(this.toolsUsed),
        error: "Maximum iterations reached",
      };
    } catch (error) {
      return {
        success: false,
        answer: `执行出错：${(error as Error).message}`,
        steps: this.steps,
        totalTime: Date.now() - startTime,
        totalTokens: this.totalTokens,
        toolsUsed: Array.from(this.toolsUsed),
        error: (error as Error).message,
      };
    }
  }

  /**
   * 流式运行
   */
  async *runStream(query: string): AsyncGenerator<string> {
    // 简化版流式实现，后续可以完善
    const result = await this.run(query);
    yield result.answer;
  }

  /**
   * 获取执行步骤
   */
  getSteps(): ReActStep[] {
    return this.steps;
  }

  /**
   * 获取使用的工具
   */
  getToolsUsed(): string[] {
    return Array.from(this.toolsUsed);
  }

  /**
   * 获取消息历史
   */
  getMessages(): ChatMessage[] {
    return [...this.messages];
  }

  /**
   * 获取上下文统计
   */
  getContextStats(): ContextStats {
    // 简化实现，后续可以完善
    return {
      totalMessages: this.messages.length,
      totalTokens: this.totalTokens,
      systemTokens: 0,
      conversationTokens: 0,
      toolResultTokens: 0,
      isCompressed: false,
    };
  }

  /**
   * 重置 Agent
   */
  reset(): void {
    this.steps = [];
    this.messages = [];
    this.totalTokens = 0;
    this.toolsUsed = new Set();
  }

  // ==================== 私有方法 ====================

  /**
   * 默认系统提示词
   */
  private getDefaultSystemPrompt(): string {
    const toolDescriptions = this.toolRegistry.getToolDescriptions();

    return `你是一个专业的 AI 助手，擅长通过思考和使用工具来解决问题。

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

  /**
   * 思考 - 调用 LLM 生成思考
   */
  private async think(): Promise<string> {
    const response = await this.llmClient.chat(this.messages, {
      temperature: this.config.temperature,
    });

    if (response.totalTokens) {
      this.totalTokens += response.totalTokens;
    }

    return response.content;
  }

  /**
   * 解析行动 - 从思考中提取工具调用
   */
  private parseAction(thought: string): { tool: string; input: Record<string, any> } | null {
    // 尝试匹配 Action 和 Action Input 格式
    const actionMatch = thought.match(/Action\s*[:：]\s*(\w+)/i);
    const inputMatch = thought.match(/Action\s*Input\s*[:：]\s*(\{[\s\S]*?\})/i);

    if (actionMatch) {
      const toolName = actionMatch[1].trim();

      // 检查工具是否存在
      if (!this.toolRegistry.has(toolName)) {
        return null;
      }

      // 解析参数
      let input: Record<string, any> = {};
      if (inputMatch) {
        try {
          input = JSON.parse(inputMatch[1]);
        } catch {
          // JSON 解析失败，尝试其他方式
          input = { raw: inputMatch[1] };
        }
      }

      return { tool: toolName, input };
    }

    // 检查是否有 Final Answer
    const finalAnswerMatch = thought.match(/Final\s*Answer\s*[:：]\s*([\s\S]*)/i);
    if (finalAnswerMatch) {
      return null; // 有最终答案，不需要工具
    }

    return null;
  }

  /**
   * 提取最终答案
   */
  private extractFinalAnswer(thought: string): string {
    const finalAnswerMatch = thought.match(/Final\s*Answer\s*[:：]\s*([\s\S]*)/i);
    if (finalAnswerMatch) {
      return finalAnswerMatch[1].trim();
    }

    // 如果没有明确的 Final Answer，就返回整个思考作为答案
    return thought.trim();
  }

  /**
   * 观察 - 执行工具并返回结果
   */
  private async observe(toolName: string, input: Record<string, any>): Promise<any> {
    const result = await this.toolRegistry.execute(toolName, input);

    if (!result.success) {
      return {
        error: result.error,
        errorType: result.errorType,
        message: `工具 ${toolName} 执行失败：${result.error}`,
      };
    }

    return result.data;
  }

  /**
   * 检查并压缩上下文
   */
  private checkAndCompressContext(): void {
    // 简化实现，后续可以完善
    // 目前只做简单的滑动窗口
    const maxMessages = this.config.contextConfig!.keepRecentMessages + 2;

    if (this.messages.length > maxMessages) {
      // 保留 system prompt 和最近的 N 条消息
      const systemMsg = this.messages[0];
      const recentMessages = this.messages.slice(-maxMessages + 1);
      this.messages = [systemMsg, ...recentMessages];
    }
  }
}

export default ReActAgent;
