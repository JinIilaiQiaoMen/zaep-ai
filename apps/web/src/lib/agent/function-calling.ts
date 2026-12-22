/**
 * Function Calling 执行引擎
 *
 * 实现 OpenAI 兼容的 Function Calling 协议，支持：
 *  - 工具定义格式转换（JSON Schema）
 *  - 工具调用解析与执行
 *  - ReAct 执行循环
 *  - 错误处理与重试
 *  - 降级模式（基于提示词的工具调用）
 */

import { ToolRegistry } from "../agent-tools/registry";
import { ToolDefinition, ToolCallRequest } from "../agent-tools/types";

export interface FunctionCall {
  name: string;
  arguments: Record<string, any>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: FunctionCall;
  }>;
  tool_call_id?: string;
}

export interface ReActConfig {
  maxIterations: number;
  toolRegistry: ToolRegistry;
  enableFallbackMode?: boolean;
  verbose?: boolean;
}

export interface ReActResult {
  success: boolean;
  answer: string;
  iterations: number;
  toolCalls: Array<{
    name: string;
    arguments: Record<string, any>;
    result: any;
    success: boolean;
  }>;
  error?: string;
}

export class FunctionCallingEngine {
  private toolRegistry: ToolRegistry;
  private enableFallbackMode: boolean;

  constructor(toolRegistry: ToolRegistry, enableFallbackMode = true) {
    this.toolRegistry = toolRegistry;
    this.enableFallbackMode = enableFallbackMode;
  }

  getToolDefinitions(): ToolDefinition[] {
    return this.toolRegistry.getToolDefinitions();
  }

  getToolsForOpenAI(): Array<{
    type: "function";
    function: ToolDefinition;
  }> {
    return this.getToolDefinitions().map((def) => ({
      type: "function",
      function: def,
    }));
  }

  parseToolCalls(
    response: any,
    content: string
  ): Array<{ id: string; name: string; arguments: Record<string, any> }> {
    if (response.tool_calls && Array.isArray(response.tool_calls)) {
      return response.tool_calls.map((tc: any) => ({
        id: tc.id || `call_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        name: tc.function?.name || "",
        arguments: this.safeParseJSON(tc.function?.arguments || "{}"),
      }));
    }

    if (this.enableFallbackMode) {
      return this.parseToolCallsFromText(content);
    }

    return [];
  }

  private parseToolCallsFromText(
    content: string
  ): Array<{ id: string; name: string; arguments: Record<string, any> }> {
    const results: Array<{ id: string; name: string; arguments: Record<string, any> }> = [];

    const regex = /<tool_call>\s*(\{[\s\S]*?\})\s*<\/tool_call>/g;
    let match;

    while ((match = regex.exec(content)) !== null) {
      try {
        const parsed = JSON.parse(match[1]);
        if (parsed.name) {
          results.push({
            id: `call_${Date.now()}_${results.length}`,
            name: parsed.name,
            arguments: parsed.arguments || {},
          });
        }
      } catch (e) {
        // ignore
      }
    }

    if (results.length > 0) return results;

    const fnRegex = /\[\s*TOOL:\s*(\w+)\s*\(([^)]*)\)\s*\]/g;
    let fnMatch;
    while ((fnMatch = fnRegex.exec(content)) !== null) {
      const name = fnMatch[1];
      const argsStr = fnMatch[2];
      const args: Record<string, any> = {};

      const argRegex = /(\w+)\s*=\s*["']([^"']*)["']/g;
      let argMatch;
      while ((argMatch = argRegex.exec(argsStr)) !== null) {
        args[argMatch[1]] = argMatch[2];
      }

      results.push({
        id: `call_${Date.now()}_${results.length}`,
        name,
        arguments: args,
      });
    }

    return results;
  }

  private safeParseJSON(text: string): Record<string, any> {
    try {
      return JSON.parse(text);
    } catch {
      try {
        const fixed = text
          .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?\s*:/g, '"$2":')
          .replace(/'/g, '"');
        return JSON.parse(fixed);
      } catch {
        return {};
      }
    }
  }

  async executeToolCalls(
    toolCalls: Array<{ id: string; name: string; arguments: Record<string, any> }>
  ): Promise<Array<{ id: string; name: string; result: any; success: boolean }>> {
    const results = [];

    for (const tc of toolCalls) {
      try {
        const result = await this.toolRegistry.execute(tc.name, tc.arguments);
        results.push({
          id: tc.id,
          name: tc.name,
          result: result.success ? result.data : result.error,
          success: result.success,
        });
      } catch (error) {
        results.push({
          id: tc.id,
          name: tc.name,
          result: (error as Error).message,
          success: false,
        });
      }
    }

    return results;
  }
}

export class ReActAgent {
  private engine: FunctionCallingEngine;
  private config: ReActConfig;
  private llmClient: any;

  constructor(
    llmClient: any,
    config: Omit<ReActConfig, "maxIterations" | "enableFallbackMode" | "verbose"> &
      Partial<Pick<ReActConfig, "maxIterations" | "enableFallbackMode" | "verbose">>
  ) {
    this.llmClient = llmClient;
    const defaults = {
      maxIterations: 5,
      enableFallbackMode: true,
      verbose: false,
    };
    this.config = {
      ...defaults,
      ...config,
    } as ReActConfig;
    this.engine = new FunctionCallingEngine(
      config.toolRegistry,
      config.enableFallbackMode ?? defaults.enableFallbackMode
    );
  }

  async run(query: string, systemPrompt?: string): Promise<ReActResult> {
    const messages: ChatMessage[] = [];

    let fullSystemPrompt = systemPrompt || "";
    fullSystemPrompt += this.getReActSystemPrompt();

    messages.push({ role: "system", content: fullSystemPrompt });
    messages.push({ role: "user", content: query });

    const toolCallsMade: Array<{
      name: string;
      arguments: Record<string, any>;
      result: any;
      success: boolean;
    }> = [];

    let finalAnswer = "";

    for (let iteration = 0; iteration < this.config.maxIterations; iteration++) {
      if (this.config.verbose) {
        console.log(`[ReAct] Iteration ${iteration + 1}/${this.config.maxIterations}`);
      }

      try {
        const tools = this.engine.getToolsForOpenAI();

        const response = await this.llmChatWithTools(messages, tools);

        const content = response.content || "";
        const toolCalls = this.engine.parseToolCalls(response, content);

        if (toolCalls.length === 0) {
          finalAnswer = content;
          return {
            success: true,
            answer: finalAnswer,
            iterations: iteration + 1,
            toolCalls: toolCallsMade,
          };
        }

        if (this.config.verbose) {
          console.log(`[ReAct] Tool calls: ${toolCalls.map((t) => t.name).join(", ")}`);
        }

        messages.push({
          role: "assistant",
          content,
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: "function",
            function: {
              name: tc.name,
              arguments: tc.arguments,
            },
          })),
        });

        const toolResults = await this.engine.executeToolCalls(toolCalls);

        for (const tr of toolResults) {
          toolCallsMade.push({
            name: tr.name,
            arguments: toolCalls.find((tc) => tc.id === tr.id)?.arguments || {},
            result: tr.result,
            success: tr.success,
          });

          messages.push({
            role: "tool",
            tool_call_id: tr.id,
            name: tr.name,
            content: typeof tr.result === "string" ? tr.result : JSON.stringify(tr.result),
          });
        }
      } catch (error) {
        return {
          success: false,
          answer: finalAnswer,
          iterations: iteration + 1,
          toolCalls: toolCallsMade,
          error: (error as Error).message,
        };
      }
    }

    return {
      success: true,
      answer: finalAnswer || "已达到最大迭代次数，未能生成最终答案",
      iterations: this.config.maxIterations,
      toolCalls: toolCallsMade,
    };
  }

  private async llmChatWithTools(
    messages: ChatMessage[],
    tools: Array<{ type: string; function: ToolDefinition }>
  ): Promise<{ content: string; tool_calls?: any[] }> {
    // 依赖注入路径：客户端自带 chatWithTools 时直接使用（便于 mock 与自定义协议）
    if (typeof this.llmClient?.chatWithTools === "function") {
      return await this.llmClient.chatWithTools(messages, tools);
    }

    try {
      const body: any = {
        model: this.llmClient.getModel?.() || "gpt-3.5-turbo",
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.name ? { name: m.name } : {}),
          ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
          ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
        })),
        tools,
        tool_choice: "auto",
      };

      const apiUrl = this.llmClient.getApiUrl?.() || "https://api.openai.com/v1";
      const apiKey = this.llmClient.getApiKey?.() || process.env.OPENAI_API_KEY;

      const response = await fetch(`${apiUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error(`LLM API error: ${response.status}`);
      }

      const data = await response.json();
      const choice = data.choices?.[0];

      return {
        content: choice?.message?.content || "",
        tool_calls: choice?.message?.tool_calls,
      };
    } catch (error) {
      console.warn("[ReAct] Native function calling failed, using fallback:", error);
      return await this.fallbackChat(messages);
    }
  }

  private async fallbackChat(messages: ChatMessage[]): Promise<{ content: string }> {
    try {
      if (this.llmClient.chat) {
        const plainMessages = messages.map((m) => ({
          role: m.role,
          content: m.content,
        }));
        const result = await this.llmClient.chat(plainMessages);
        return { content: result.content || result };
      }

      let fullContent = "";
      for await (const chunk of this.llmClient.chatStream?.(messages) || []) {
        fullContent += chunk.content || "";
      }
      return { content: fullContent };
    } catch (error) {
      throw error;
    }
  }

  private getReActSystemPrompt(): string {
    const tools = this.engine.getToolDefinitions();
    const toolDescriptions = tools
      .map(
        (t) =>
          `- ${t.name}: ${t.description}\n  参数: ${JSON.stringify(t.parameters.properties)}`
      )
      .join("\n");

    return `

你是一个能够使用工具的 AI 助手。你可以使用以下工具来帮助回答问题：

可用工具：
${toolDescriptions}

使用工具的格式：
- 如果你需要调用工具，请使用 <tool_call>{"name": "工具名", "arguments": {"参数名": "参数值"}}</tool_call> 的格式
- 你可以在一次回复中调用多个工具
- 调用工具后，我会返回工具执行结果
- 当你有足够的信息回答问题时，请直接给出最终答案，不需要再调用工具

请按照以下步骤思考：
1. 思考：分析用户的问题，确定是否需要使用工具
2. 行动：如果需要工具，调用合适的工具
3. 观察：查看工具返回的结果
4. 回答：基于工具结果给出最终答案

请用中文回答问题。
`;
  }
}

export default FunctionCallingEngine;
