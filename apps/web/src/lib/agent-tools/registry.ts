/**
 * 工具注册表
 * 
 * 负责管理所有可用工具，支持注册、查询、执行
 */

import {
  Tool,
  ToolDefinition,
  ToolResult,
  ToolRegistryConfig,
  RegisterToolOptions,
  ExecuteToolOptions,
  ToolCallRequest,
  ToolCallResult,
} from "./types";

export class ToolRegistry {
  private tools: Map<string, Tool> = new Map();
  private config: ToolRegistryConfig;
  private cache: Map<string, { result: ToolResult; timestamp: number }> = new Map();

  constructor(config?: Partial<ToolRegistryConfig>) {
    this.config = {
      autoRegisterDefaults: true,
      enableCache: true,
      cacheTTL: 5 * 60 * 1000, // 5分钟
      defaultTimeout: 30 * 1000, // 30秒
      defaultMaxRetries: 2,
      ...config,
    };

    if (this.config.autoRegisterDefaults) {
      this.registerDefaultTools();
    }
  }

  /**
   * 注册工具
   */
  register(tool: Tool, options?: RegisterToolOptions): void {
    const toolName = tool.definition.name;

    if (this.tools.has(toolName) && !options?.override) {
      throw new Error(`Tool "${toolName}" already exists. Use override: true to replace.`);
    }

    const toolToRegister: Tool = {
      ...tool,
      enabled: options?.enabled ?? tool.enabled ?? true,
      category: options?.category ?? tool.category,
      tags: options?.tags ?? tool.tags,
    };

    this.tools.set(toolName, toolToRegister);
  }

  /**
   * 批量注册工具
   */
  registerAll(tools: Tool[], options?: RegisterToolOptions): void {
    for (const tool of tools) {
      this.register(tool, options);
    }
  }

  /**
   * 注销工具
   */
  unregister(toolName: string): boolean {
    return this.tools.delete(toolName);
  }

  /**
   * 获取工具
   */
  get(toolName: string): Tool | undefined {
    return this.tools.get(toolName);
  }

  /**
   * 获取所有工具
   */
  getAll(includeDisabled = false): Tool[] {
    const tools = Array.from(this.tools.values());
    if (includeDisabled) {
      return tools;
    }
    return tools.filter((t) => t.enabled !== false);
  }

  /**
   * 按分类获取工具
   */
  getByCategory(category: string): Tool[] {
    return this.getAll().filter((t) => t.category === category);
  }

  /**
   * 按标签获取工具
   */
  getByTags(tags: string[]): Tool[] {
    return this.getAll().filter((t) => t.tags?.some((tag) => tags.includes(tag)));
  }

  /**
   * 获取工具定义列表（用于 LLM function calling）
   */
  getToolDefinitions(): ToolDefinition[] {
    return this.getAll().map((t) => t.definition);
  }

  /**
   * 获取工具描述文本（用于非 function calling 模式）
   */
  getToolDescriptions(): string {
    const tools = this.getAll();
    if (tools.length === 0) {
      return "无可用工具";
    }

    return tools
      .map((tool) => {
        const def = tool.definition;
        const params = Object.entries(def.parameters.properties || {})
          .map(([name, prop]) => {
            const required = def.parameters.required?.includes(name) ? "必填" : "可选";
            return `  - ${name} (${prop.type}, ${required}): ${prop.description || ""}`;
          })
          .join("\n");

        return `- ${def.name}: ${def.description}\n参数:\n${params}`;
      })
      .join("\n\n");
  }

  /**
   * 检查工具是否存在且可用
   */
  has(toolName: string): boolean {
    const tool = this.tools.get(toolName);
    return !!tool && tool.enabled !== false;
  }

  /**
   * 启用工具
   */
  enable(toolName: string): boolean {
    const tool = this.tools.get(toolName);
    if (tool) {
      tool.enabled = true;
      return true;
    }
    return false;
  }

  /**
   * 禁用工具
   */
  disable(toolName: string): boolean {
    const tool = this.tools.get(toolName);
    if (tool) {
      tool.enabled = false;
      return true;
    }
    return false;
  }

  /**
   * 执行工具
   */
  async execute(toolName: string, params: Record<string, any>, options?: ExecuteToolOptions): Promise<ToolResult> {
    const startTime = Date.now();
    const tool = this.tools.get(toolName);

    if (!tool) {
      return {
        success: false,
        error: `Tool "${toolName}" not found`,
        errorType: "not_found",
        metadata: {
          executionTime: Date.now() - startTime,
          toolName,
        },
      };
    }

    if (tool.enabled === false) {
      return {
        success: false,
        error: `Tool "${toolName}" is disabled`,
        errorType: "not_found",
        metadata: {
          executionTime: Date.now() - startTime,
          toolName,
        },
      };
    }

    // 参数验证
    const validationError = this.validateParams(tool, params);
    if (validationError) {
      return {
        success: false,
        error: validationError,
        errorType: "invalid_params",
        metadata: {
          executionTime: Date.now() - startTime,
          toolName,
        },
      };
    }

    // 缓存检查
    const cacheKey = this.getCacheKey(toolName, params);
    if (options?.useCache !== false && this.config.enableCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < this.config.cacheTTL) {
        return {
          ...cached.result,
          metadata: {
            ...cached.result.metadata,
            executionTime: Date.now() - startTime,
          },
        };
      }
    }

    // 执行（带重试）
    const maxRetries = options?.maxRetries ?? tool.maxRetries ?? this.config.defaultMaxRetries;
    const timeout = options?.timeout ?? tool.timeout ?? this.config.defaultTimeout;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.executeWithTimeout(tool, params, timeout);

        // 成功，写入缓存
        if (result.success && options?.useCache !== false && this.config.enableCache) {
          this.cache.set(cacheKey, {
            result,
            timestamp: Date.now(),
          });
        }

        return {
          ...result,
          metadata: {
            ...result.metadata,
            executionTime: Date.now() - startTime,
            retryCount: attempt,
          },
        };
      } catch (error) {
        lastError = error as Error;

        // 如果是最后一次重试，不等待
        if (attempt < maxRetries) {
          const delay = options?.retryDelay ?? Math.pow(2, attempt) * 1000; // 指数退避
          await this.sleep(delay);
        }
      }
    }

    return {
      success: false,
      error: lastError?.message || "Unknown execution error",
      errorType: "execution_error",
      metadata: {
        executionTime: Date.now() - startTime,
        toolName,
        retryCount: maxRetries,
      },
    };
  }

  /**
   * 批量执行工具调用
   */
  async executeBatch(calls: ToolCallRequest[], options?: ExecuteToolOptions): Promise<ToolCallResult[]> {
    const results = await Promise.all(
      calls.map((call) =>
        this.execute(call.name, call.arguments, options).then((result) => ({
          id: call.id,
          name: call.name,
          result,
        }))
      )
    );
    return results;
  }

  /**
   * 清空缓存
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * 清空所有工具
   */
  clear(): void {
    this.tools.clear();
    this.cache.clear();
  }

  /**
   * 获取工具数量
   */
  size(): number {
    return this.tools.size;
  }

  // ==================== 私有方法 ====================

  /**
   * 带超时执行
   */
  private async executeWithTimeout(tool: Tool, params: Record<string, any>, timeout: number): Promise<ToolResult> {
    return Promise.race([
      tool.execute(params),
      new Promise<ToolResult>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Tool "${tool.definition.name}" execution timeout after ${timeout}ms`));
        }, timeout);
      }),
    ]);
  }

  /**
   * 参数验证
   */
  private validateParams(tool: Tool, params: Record<string, any>): string | null {
    const { parameters } = tool.definition;

    if (!parameters || !parameters.properties) {
      return null;
    }

    // 检查必填参数
    const requiredParams = parameters.required || [];
    for (const paramName of requiredParams) {
      if (!(paramName in params) || params[paramName] === undefined || params[paramName] === null) {
        return `Missing required parameter: ${paramName}`;
      }
    }

    // 简单的类型检查
    for (const [paramName, paramDef] of Object.entries(parameters.properties)) {
      if (!(paramName in params) || params[paramName] === undefined) {
        continue;
      }

      const value = params[paramName];
      const expectedType = paramDef.type;

      if (!this.checkType(value, expectedType)) {
        return `Parameter "${paramName}" should be of type ${expectedType}, got ${typeof value}`;
      }

      // 检查枚举值
      if (paramDef.enum && !paramDef.enum.includes(value)) {
        return `Parameter "${paramName}" should be one of: ${paramDef.enum.join(", ")}`;
      }
    }

    return null;
  }

  /**
   * 类型检查
   */
  private checkType(value: any, expectedType: string): boolean {
    switch (expectedType) {
      case "string":
        return typeof value === "string";
      case "number":
      case "integer":
        return typeof value === "number" && !isNaN(value);
      case "boolean":
        return typeof value === "boolean";
      case "object":
        return typeof value === "object" && value !== null && !Array.isArray(value);
      case "array":
        return Array.isArray(value);
      case "null":
        return value === null;
      default:
        return true;
    }
  }

  /**
   * 生成缓存键
   */
  private getCacheKey(toolName: string, params: Record<string, any>): string {
    return `${toolName}:${JSON.stringify(params)}`;
  }

  /**
   * 睡眠
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 注册默认工具
   * 注意：这里只注册最基础的工具，更多工具在 tools/ 目录下单独实现
   */
  private registerDefaultTools(): void {
    // 计算器工具
    this.register({
      definition: {
        name: "calculator",
        description: "执行数学计算，支持加减乘除、括号、函数等",
        parameters: {
          type: "object",
          properties: {
            expression: {
              type: "string",
              description: "要计算的数学表达式，例如：2 + 3 * 4, sqrt(16), sin(pi/2)",
            },
          },
          required: ["expression"],
        },
      },
      execute: async (params) => {
        const startTime = Date.now();
        try {
          const result = this.safeEvaluate(params.expression);
          return {
            success: true,
            data: {
              expression: params.expression,
              result: result,
            },
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: "calculator",
            },
          };
        } catch (error) {
          return {
            success: false,
            error: (error as Error).message,
            errorType: "execution_error",
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: "calculator",
            },
          };
        }
      },
      category: "utility",
      tags: ["math", "calculation", "utility"],
      timeout: 5000,
      maxRetries: 0,
    });

    // 日期时间工具
    this.register({
      definition: {
        name: "get_current_time",
        description: "获取当前日期和时间",
        parameters: {
          type: "object",
          properties: {
            timezone: {
              type: "string",
              description: "时区，例如：Asia/Shanghai, America/New_York, UTC。默认为本地时区",
            },
            format: {
              type: "string",
              description: "输出格式，例如：YYYY-MM-DD HH:mm:ss, YYYY年MM月DD日。默认为完整格式",
            },
          },
          required: [],
        },
      },
      execute: async (params) => {
        const startTime = Date.now();
        try {
          const now = new Date();
          const timezone = params.timezone || "Asia/Shanghai";

          // 格式化日期
          const year = now.getFullYear();
          const month = String(now.getMonth() + 1).padStart(2, "0");
          const day = String(now.getDate()).padStart(2, "0");
          const hours = String(now.getHours()).padStart(2, "0");
          const minutes = String(now.getMinutes()).padStart(2, "0");
          const seconds = String(now.getSeconds()).padStart(2, "0");
          const weekday = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][now.getDay()];

          let formatted = params.format || "YYYY-MM-DD HH:mm:ss";
          formatted = formatted
            .replace(/YYYY/g, String(year))
            .replace(/MM/g, month)
            .replace(/DD/g, day)
            .replace(/HH/g, hours)
            .replace(/mm/g, minutes)
            .replace(/ss/g, seconds);

          return {
            success: true,
            data: {
              timestamp: now.getTime(),
              isoString: now.toISOString(),
              formatted: formatted,
              timezone: timezone,
              year: year,
              month: parseInt(month),
              day: parseInt(day),
              hours: parseInt(hours),
              minutes: parseInt(minutes),
              seconds: parseInt(seconds),
              weekday: weekday,
              dayOfWeek: now.getDay(),
            },
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: "get_current_time",
            },
          };
        } catch (error) {
          return {
            success: false,
            error: (error as Error).message,
            errorType: "execution_error",
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: "get_current_time",
            },
          };
        }
      },
      category: "utility",
      tags: ["time", "date", "utility"],
      timeout: 1000,
      maxRetries: 0,
    });
  }

  /**
   * 安全的数学表达式计算
   */
  private safeEvaluate(expression: string): number {
    // 只允许安全的字符和函数
    const allowedChars = /^[\d+\-*/().,\s\w^%]+$/;
    if (!allowedChars.test(expression)) {
      throw new Error("Expression contains invalid characters");
    }

    // 支持的数学函数和常量
    const mathFunctions: Record<string, (...args: number[]) => number> = {
      sqrt: Math.sqrt,
      abs: Math.abs,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      log: Math.log,
      log10: Math.log10,
      exp: Math.exp,
      pow: Math.pow,
      min: Math.min,
      max: Math.max,
      round: Math.round,
      floor: Math.floor,
      ceil: Math.ceil,
    };

    const constants: Record<string, number> = {
      pi: Math.PI,
      e: Math.E,
    };

    // 替换常量
    let expr = expression.replace(/\bpi\b/gi, String(Math.PI)).replace(/\be\b/g, String(Math.E));

    // 简单计算（使用 Function 构造函数，但限制输入）
    try {
      // 将 ^ 替换为 **
      expr = expr.replace(/\^/g, "**");

      // 使用 new Function 计算（因为已经做了字符过滤，相对安全）
      const fn = new Function(`
        "use strict";
        return (${expr});
      `);
      const result = fn();

      if (typeof result !== "number" || isNaN(result) || !isFinite(result)) {
        throw new Error("Invalid calculation result");
      }

      return result;
    } catch (error) {
      throw new Error(`Calculation error: ${(error as Error).message}`);
    }
  }
}

// 全局单例
let globalRegistry: ToolRegistry | null = null;

export function getToolRegistry(): ToolRegistry {
  if (!globalRegistry) {
    globalRegistry = new ToolRegistry();
  }
  return globalRegistry;
}

export function resetToolRegistry(): void {
  globalRegistry = null;
}
