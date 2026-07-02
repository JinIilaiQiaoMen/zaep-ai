/**
 * 增强版工作流执行器
 * 
 * 支持多种节点类型：LLM、工具、知识库、HTTP、条件、循环等
 */

import type {
  WorkflowDefinition,
  WorkflowInstance,
  WorkflowContext,
  WorkflowStatus,
} from "../types";
import type {
  BaseNodeConfig,
  NodeType,
  NodeExecutionResult,
  NodeExecutionOptions,
  LLMNodeConfig,
  ToolNodeConfig,
  KnowledgeNodeConfig,
  HTTPNodeConfig,
  ConditionNodeConfig,
  LoopNodeConfig,
  WaitNodeConfig,
  VariableNodeConfig,
  TemplateNodeConfig,
} from "./types";

/**
 * 增强版工作流执行器
 */
export class EnhancedWorkflowExecutor {
  private instances: Map<string, WorkflowInstance> = new Map();
  private options: NodeExecutionOptions;

  constructor(options?: NodeExecutionOptions) {
    this.options = options || {};
  }

  /**
   * 创建工作流实例
   */
  createInstance(
    definition: WorkflowDefinition,
    input: Record<string, unknown> = {},
    triggeredBy?: string
  ): WorkflowInstance {
    const instance: WorkflowInstance = {
      id: `wf-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      definitionId: definition.id,
      status: "active",
      currentStep: definition.entryStep,
      context: {
        input,
        output: {},
        variables: { ...definition.variables },
        stepOutputs: {},
      },
      history: [],
      startTime: new Date().toISOString(),
      triggeredBy,
    };

    this.instances.set(instance.id, instance);
    return instance;
  }

  /**
   * 获取工作流实例
   */
  getInstance(instanceId: string): WorkflowInstance | undefined {
    return this.instances.get(instanceId);
  }

  /**
   * 获取所有活动实例
   */
  getActiveInstances(): WorkflowInstance[] {
    return Array.from(this.instances.values()).filter(
      (instance) => instance.status === "active" || instance.status === "paused"
    );
  }

  /**
   * 运行工作流
   */
  async runWorkflow(
    definition: WorkflowDefinition,
    input: Record<string, unknown> = {},
    triggeredBy?: string
  ): Promise<WorkflowInstance> {
    const instance = this.createInstance(definition, input, triggeredBy);
    const stepMap = new Map(definition.steps.map((s) => [s.id, s]));

    let currentStepId = definition.entryStep;

    while (currentStepId && instance.status === "active") {
      const step = stepMap.get(currentStepId);
      if (!step) {
        instance.status = "failed";
        instance.endTime = new Date().toISOString();
        break;
      }

      instance.currentStep = currentStepId;

      // 执行节点
      const result = await this.executeNode(step as any, instance.context);
      instance.history.push(result as any);

      // 处理失败情况
      if (result.status === "failed") {
        const onError = (step as any).onError;
        if (onError?.fallbackNode) {
          currentStepId = onError.fallbackNode;
          continue;
        }
        if (onError?.strategy === "continue") {
          currentStepId = (step as any).nextStep || "";
          continue;
        }
        instance.status = "failed";
        instance.endTime = new Date().toISOString();
        break;
      }

      // 确定下一步
      if (result.nextNodeId) {
        currentStepId = result.nextNodeId;
      } else {
        currentStepId = (step as any).nextStep || "";
      }

      // 如果没有下一步，完成工作流
      if (!currentStepId) {
        instance.status = "completed";
        instance.endTime = new Date().toISOString();
      }
    }

    return instance;
  }

  /**
   * 暂停工作流
   */
  pauseWorkflow(instanceId: string): boolean {
    const instance = this.instances.get(instanceId);
    if (instance && instance.status === "active") {
      instance.status = "paused";
      return true;
    }
    return false;
  }

  /**
   * 恢复工作流
   */
  resumeWorkflow(instanceId: string): boolean {
    const instance = this.instances.get(instanceId);
    if (instance && instance.status === "paused") {
      instance.status = "active";
      return true;
    }
    return false;
  }

  /**
   * 取消工作流
   */
  cancelWorkflow(instanceId: string): boolean {
    const instance = this.instances.get(instanceId);
    if (
      instance &&
      (instance.status === "active" || instance.status === "paused")
    ) {
      instance.status = "cancelled";
      instance.endTime = new Date().toISOString();
      return true;
    }
    return false;
  }

  /**
   * 执行节点
   */
  async executeNode(
    config: BaseNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();
    const nodeType = config.type;

    try {
      let result: NodeExecutionResult;

      switch (nodeType) {
        case "llm":
          result = await this.executeLLMNode(config as LLMNodeConfig, context);
          break;
        case "tool":
          result = await this.executeToolNode(config as ToolNodeConfig, context);
          break;
        case "knowledge":
          result = await this.executeKnowledgeNode(config as KnowledgeNodeConfig, context);
          break;
        case "http":
          result = await this.executeHTTPNode(config as HTTPNodeConfig, context);
          break;
        case "condition":
          result = await this.executeConditionNode(config as ConditionNodeConfig, context);
          break;
        case "loop":
          result = await this.executeLoopNode(config as LoopNodeConfig, context);
          break;
        case "wait":
          result = await this.executeWaitNode(config as WaitNodeConfig, context);
          break;
        case "variable":
          result = await this.executeVariableNode(config as VariableNodeConfig, context);
          break;
        case "template":
          result = await this.executeTemplateNode(config as TemplateNodeConfig, context);
          break;
        case "start":
        case "end":
          result = {
            nodeId: config.id,
            nodeName: config.name,
            nodeType: nodeType,
            status: "success",
            output: null,
            startTime: new Date(startTime).toISOString(),
            endTime: new Date().toISOString(),
            duration: Date.now() - startTime,
          };
          break;
        default:
          result = {
            nodeId: config.id,
            nodeName: config.name,
            nodeType: nodeType,
            status: "success",
            output: { message: "Node executed" },
            startTime: new Date(startTime).toISOString(),
            endTime: new Date().toISOString(),
            duration: Date.now() - startTime,
          };
      }

      // 保存输出到上下文
      if (result.status === "success" && config.outputVar) {
        context.variables[config.outputVar] = result.output;
        context.stepOutputs[config.id] = result.output;
      }

      return result;
    } catch (error) {
      return {
        nodeId: config.id,
        nodeName: config.name,
        nodeType: nodeType,
        status: "failed",
        error: error instanceof Error ? error.message : "Unknown error",
        startTime: new Date(startTime).toISOString(),
        endTime: new Date().toISOString(),
        duration: Date.now() - startTime,
      };
    }
  }

  // ==================== 各节点类型执行方法 ====================

  /**
   * 执行 LLM 节点
   */
  private async executeLLMNode(
    config: LLMNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    // 解析提示词模板
    const prompt = this.resolveVariables(config.promptTemplate, context);
    const systemPrompt = config.systemPrompt
      ? this.resolveVariables(config.systemPrompt, context)
      : undefined;

    // 如果有 LLM 客户端，调用它
    if (this.options.llmClient) {
      try {
        const messages: any[] = [];
        if (systemPrompt) {
          messages.push({ role: "system", content: systemPrompt });
        }
        messages.push({ role: "user", content: prompt });

        const response = await this.options.llmClient.chat(messages, {
          temperature: config.temperature ?? 0.7,
          maxTokens: config.maxTokens,
        });

        let output = response.content;

        // 如果需要 JSON 格式，尝试解析
        if (config.outputFormat === "json") {
          try {
            output = JSON.parse(output);
          } catch {
            // 解析失败，保持原样
          }
        }

        return {
          nodeId: config.id,
          nodeName: config.name,
          nodeType: "llm",
          status: "success",
          output,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date().toISOString(),
          duration: Date.now() - startTime,
          metadata: {
            model: config.model,
            tokens: response.totalTokens,
          },
        };
      } catch (error) {
        throw new Error(`LLM call failed: ${(error as Error).message}`);
      }
    }

    // 没有 LLM 客户端，返回模拟结果
    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "llm",
      status: "success",
      output: `[模拟 LLM 响应] 这是对 "${prompt.substring(0, 50)}..." 的响应`,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
      metadata: {
        model: config.model,
        simulated: true,
      },
    };
  }

  /**
   * 执行工具节点
   */
  private async executeToolNode(
    config: ToolNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    // 解析工具参数
    const resolvedParams: Record<string, any> = {};
    for (const [key, value] of Object.entries(config.toolParams)) {
      if (typeof value === "string") {
        resolvedParams[key] = this.resolveVariables(value, context);
      } else {
        resolvedParams[key] = value;
      }
    }

    // 如果有工具注册表，调用工具
    if (this.options.toolRegistry) {
      const result = await this.options.toolRegistry.execute(
        config.toolName,
        resolvedParams
      );

      if (!result.success) {
        throw new Error(`Tool execution failed: ${result.error}`);
      }

      return {
        nodeId: config.id,
        nodeName: config.name,
        nodeType: "tool",
        status: "success",
        output: result.data,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date().toISOString(),
        duration: Date.now() - startTime,
        metadata: {
          toolName: config.toolName,
          retryCount: result.metadata?.retryCount,
        },
      };
    }

    // 没有工具注册表，返回模拟结果
    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "tool",
      status: "success",
      output: {
        simulated: true,
        toolName: config.toolName,
        params: resolvedParams,
        message: "Tool executed successfully (simulated)",
      },
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
      metadata: {
        toolName: config.toolName,
        simulated: true,
      },
    };
  }

  /**
   * 执行知识库节点
   */
  private async executeKnowledgeNode(
    config: KnowledgeNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    // 解析查询模板
    const query = this.resolveVariables(config.queryTemplate, context);

    // 如果有 RAG 引擎，调用它
    if (this.options.ragEngine) {
      const result = await this.options.ragEngine.search(query, {
        topK: config.topK ?? 5,
        minScore: config.minScore ?? 0,
        knowledgeBaseId: config.knowledgeBaseId,
        hybridSearch: config.hybridSearch,
      });

      let output;
      switch (config.outputFormat) {
        case "text":
          output = result.results
            .map((r: any, i: number) => `【来源 ${i + 1}】\n${r.chunk.content}`)
            .join("\n\n---\n\n");
          break;
        case "list":
          output = result.results.map((r: any) => ({
            content: r.chunk.content,
            score: r.score,
            source: r.chunk.metadata.documentName,
          }));
          break;
        default:
          output = result.results;
      }

      return {
        nodeId: config.id,
        nodeName: config.name,
        nodeType: "knowledge",
        status: "success",
        output,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date().toISOString(),
        duration: Date.now() - startTime,
        metadata: {
          totalResults: result.totalCount,
          searchTime: result.searchTime,
        },
      };
    }

    // 没有 RAG 引擎，返回模拟结果
    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "knowledge",
      status: "success",
      output: [
        {
          content: `[模拟知识库结果] 这是关于 "${query}" 的搜索结果 1`,
          score: 0.95,
          source: "文档1",
        },
        {
          content: `[模拟知识库结果] 这是关于 "${query}" 的搜索结果 2`,
          score: 0.88,
          source: "文档2",
        },
      ],
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
      metadata: {
        totalResults: 2,
        simulated: true,
      },
    };
  }

  /**
   * 执行 HTTP 节点
   */
  private async executeHTTPNode(
    config: HTTPNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    // 解析 URL 和参数
    const url = this.resolveVariables(config.url, context);
    const headers: Record<string, string> = {};
    if (config.headers) {
      for (const [key, value] of Object.entries(config.headers)) {
        headers[key] = this.resolveVariables(value, context);
      }
    }

    let body: string | undefined;
    if (config.bodyTemplate) {
      body = this.resolveVariables(config.bodyTemplate, context);
    }

    try {
      const response = await fetch(url, {
        method: config.method,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: config.method !== "GET" && config.method !== "HEAD" ? body : undefined,
        signal: AbortSignal.timeout(config.timeout || 30000),
      });

      const responseText = await response.text();
      let responseData: any = responseText;

      if (config.responseFormat === "json" || response.headers.get("content-type")?.includes("json")) {
        try {
          responseData = JSON.parse(responseText);
        } catch {
          // 解析失败，保持原样
        }
      }

      return {
        nodeId: config.id,
        nodeName: config.name,
        nodeType: "http",
        status: response.ok ? "success" : "failed",
        output: {
          status: response.status,
          statusText: response.statusText,
          headers: Object.fromEntries(response.headers.entries()),
          body: responseData,
        },
        error: response.ok ? undefined : `HTTP ${response.status} ${response.statusText}`,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date().toISOString(),
        duration: Date.now() - startTime,
      };
    } catch (error) {
      throw new Error(`HTTP request failed: ${(error as Error).message}`);
    }
  }

  /**
   * 执行条件判断节点
   */
  private executeConditionNode(
    config: ConditionNodeConfig,
    context: WorkflowContext
  ): NodeExecutionResult {
    const startTime = Date.now();

    // 评估条件
    const conditionResult = this.evaluateCondition(config.condition, context);

    // 确定下一个节点
    let nextNodeId: string | undefined;

    if (config.branches && config.branches.length > 0) {
      // 多分支
      for (const branch of config.branches) {
        if (this.evaluateCondition(branch.condition, context)) {
          nextNodeId = branch.nodeId;
          break;
        }
      }
    } else {
      // 单分支
      nextNodeId = conditionResult ? config.trueNode : config.falseNode;
    }

    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "condition",
      status: "success",
      output: {
        condition: config.condition,
        result: conditionResult,
        nextNodeId,
      },
      nextNodeId,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
    };
  }

  /**
   * 执行循环节点
   */
  private async executeLoopNode(
    config: LoopNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();
    const results: any[] = [];
    const maxIterations = config.maxIterations || 100;

    switch (config.loopType) {
      case "for":
        const iterations = config.iterations || 0;
        for (let i = 0; i < Math.min(iterations, maxIterations); i++) {
          context.variables["loopIndex"] = i;
          context.variables["loopCount"] = i + 1;
          results.push({ index: i, status: "executed" });
        }
        break;

      case "forEach":
        const arrayVar = config.arrayVar
          ? (context.variables[config.arrayVar] as any[])
          : [];
        if (Array.isArray(arrayVar)) {
          for (let i = 0; i < Math.min(arrayVar.length, maxIterations); i++) {
            if (config.iteratorVar) {
              context.variables[config.iteratorVar] = arrayVar[i];
            }
            context.variables["loopIndex"] = i;
            results.push({ index: i, item: arrayVar[i], status: "executed" });
          }
        }
        break;

      case "while":
        let count = 0;
        while (
          config.whileCondition &&
          this.evaluateCondition(config.whileCondition, context) &&
          count < maxIterations
        ) {
          context.variables["loopIndex"] = count;
          context.variables["loopCount"] = count + 1;
          results.push({ index: count, status: "executed" });
          count++;
        }
        break;
    }

    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "loop",
      status: "success",
      output: {
        loopType: config.loopType,
        iterations: results.length,
        results,
      },
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
    };
  }

  /**
   * 执行等待节点
   */
  private async executeWaitNode(
    config: WaitNodeConfig,
    context: WorkflowContext
  ): Promise<NodeExecutionResult> {
    const startTime = Date.now();

    switch (config.waitType) {
      case "duration":
        const duration = config.duration || 1000;
        await this.sleep(duration);
        break;

      case "until":
        // 简化实现：计算需要等待的时间
        if (config.untilTime) {
          const untilDate = new Date(config.untilTime);
          const waitMs = untilDate.getTime() - Date.now();
          if (waitMs > 0) {
            await this.sleep(Math.min(waitMs, 60000)); // 最多等 60 秒
          }
        }
        break;

      case "event":
        // 事件等待需要外部触发，这里简化处理
        break;
    }

    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "wait",
      status: "success",
      output: {
        waitType: config.waitType,
        waited: true,
      },
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
    };
  }

  /**
   * 执行变量设置节点
   */
  private executeVariableNode(
    config: VariableNodeConfig,
    context: WorkflowContext
  ): NodeExecutionResult {
    const startTime = Date.now();

    let value: any = config.value;
    if (config.valueTemplate) {
      value = this.resolveVariables(config.valueTemplate, context);
    }

    switch (config.operation) {
      case "set":
        context.variables[config.varName] = value;
        break;

      case "append":
        const currentValue = context.variables[config.varName];
        if (Array.isArray(currentValue)) {
          currentValue.push(value);
        } else {
          context.variables[config.varName] = [currentValue, value].filter(Boolean);
        }
        break;

      case "remove":
        delete context.variables[config.varName];
        break;

      case "clear":
        context.variables[config.varName] = undefined;
        break;
    }

    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "variable",
      status: "success",
      output: {
        operation: config.operation,
        varName: config.varName,
        value: context.variables[config.varName],
      },
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
    };
  }

  /**
   * 执行模板渲染节点
   */
  private executeTemplateNode(
    config: TemplateNodeConfig,
    context: WorkflowContext
  ): NodeExecutionResult {
    const startTime = Date.now();

    const rendered = this.resolveVariables(config.template, context);

    // 保存到输出变量
    if (config.outputVar) {
      context.variables[config.outputVar] = rendered;
    }

    return {
      nodeId: config.id,
      nodeName: config.name,
      nodeType: "template",
      status: "success",
      output: rendered,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date().toISOString(),
      duration: Date.now() - startTime,
    };
  }

  // ==================== 工具方法 ====================

  /**
   * 变量解析 - 简单的模板替换
   * 支持 {{ variableName }} 语法
   */
  private resolveVariables(template: string, context: WorkflowContext): string {
    if (!template) return template;

    return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, varName) => {
      const value = this.getVariableValue(varName, context);
      return value !== undefined && value !== null ? String(value) : "";
    });
  }

  /**
   * 获取变量值（支持点语法）
   */
  private getVariableValue(varPath: string, context: WorkflowContext): any {
    const parts = varPath.split(".");
    let current: any = context.variables;

    for (const part of parts) {
      if (current === undefined || current === null) {
        return undefined;
      }
      current = current[part];
    }

    return current;
  }

  /**
   * 条件评估
   */
  private evaluateCondition(condition: string, context: WorkflowContext): boolean {
    if (!condition) return false;

    // 简单的条件评估
    // 支持: true, false, 变量存在检查, 比较运算

    if (condition === "true") return true;
    if (condition === "false") return false;

    // 检查变量是否存在
    if (condition.startsWith("exists(")) {
      const varName = condition.slice(7, -1).trim();
      return this.getVariableValue(varName, context) !== undefined;
    }

    // 检查变量是否为真
    if (condition.startsWith("truthy(")) {
      const varName = condition.slice(7, -1).trim();
      return !!this.getVariableValue(varName, context);
    }

    // 检查变量是否为假
    if (condition.startsWith("falsy(")) {
      const varName = condition.slice(6, -1).trim();
      return !this.getVariableValue(varName, context);
    }

    // 简单的比较运算（==, !=, >, <, >=, <=）
    const compareMatch = condition.match(/^(\w+)\s*(==|!=|>|<|>=|<=)\s*(.+)$/);
    if (compareMatch) {
      const [, leftVar, operator, rightValue] = compareMatch;
      const left = this.getVariableValue(leftVar, context);
      const right = this.parseValue(rightValue, context);

      switch (operator) {
        case "==":
          return left == right;
        case "!=":
          return left != right;
        case ">":
          return left > right;
        case "<":
          return left < right;
        case ">=":
          return left >= right;
        case "<=":
          return left <= right;
      }
    }

    // 默认返回 false
    return false;
  }

  /**
   * 解析值（数字、字符串、布尔值）
   */
  private parseValue(value: string, context: WorkflowContext): any {
    const trimmed = value.trim();

    // 布尔值
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    if (trimmed === "null") return null;
    if (trimmed === "undefined") return undefined;

    // 数字
    if (/^-?\d+\.?\d*$/.test(trimmed)) {
      return Number(trimmed);
    }

    // 字符串（带引号）
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1);
    }

    // 尝试作为变量名
    const varValue = this.getVariableValue(trimmed, context);
    if (varValue !== undefined) {
      return varValue;
    }

    return trimmed;
  }

  /**
   * 睡眠
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 清理完成的实例
   */
  cleanupCompletedInstances(maxAge: number = 3600000): number {
    const now = Date.now();
    let cleaned = 0;

    for (const [id, instance] of this.instances) {
      if (
        instance.status === "completed" ||
        instance.status === "failed" ||
        instance.status === "cancelled"
      ) {
        const endTime = instance.endTime
          ? new Date(instance.endTime).getTime()
          : now;
        if (now - endTime > maxAge) {
          this.instances.delete(id);
          cleaned++;
        }
      }
    }

    return cleaned;
  }
}

export default EnhancedWorkflowExecutor;
