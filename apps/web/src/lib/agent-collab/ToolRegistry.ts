import {
  Tool,
  ToolRegistry as IToolRegistry,
} from "./types";

/**
 * 工具运行时上下文
 *
 * 工具执行需要访问同进程内的 HTTP 接口（搜索、知识库）以及
 * 受控的文件目录，这些信息无法从 Tool 定义本身获得，需由调用方
 * （API 路由）在创建注册表时注入。
 */
export interface ToolRuntimeContext {
  /** 当前站点的基地址，用于拼接 /api/* 绝对 URL（服务端 fetch 不接受相对路径） */
  baseUrl: string;
  /** 需要透传给内部接口的请求头（鉴权等） */
  customHeaders?: Record<string, string>;
  /** 默认知识库 ID，工具未显式传入时使用 */
  knowledgeBaseId?: string;
  /** 文件工具的沙箱根目录，默认 <cwd>/data/agent-workspace */
  workspaceDir?: string;
  /** 单次工具调用超时（毫秒） */
  timeoutMs?: number;
}

export interface ToolCallRecord {
  name: string;
  params: any;
  success: boolean;
  durationMs: number;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 15000;

/**
 * 工具注册表实现
 * 用于管理Agent可用的工具（搜索、代码执行、文件操作等）
 */
export class ToolRegistry implements IToolRegistry {
  private tools: Map<string, Tool> = new Map();
  private context: ToolRuntimeContext;
  private callLog: ToolCallRecord[] = [];

  constructor(context?: ToolRuntimeContext) {
    this.context = context || { baseUrl: "" };
    this.registerDefaultTools();
  }

  /**
   * 注入/更新运行时上下文
   * API 路由在拿到 request 后才能确定 baseUrl，因此在创建后再设置
   */
  setContext(context: Partial<ToolRuntimeContext>): void {
    this.context = { ...this.context, ...context };
  }

  getContext(): ToolRuntimeContext {
    return this.context;
  }

  /**
   * 注册工具
   */
  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  /**
   * 注销工具
   */
  unregister(toolName: string): void {
    this.tools.delete(toolName);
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
  getAll(): Tool[] {
    return Array.from(this.tools.values());
  }

  /**
   * 按类型获取工具
   */
  getByType(type: Tool["type"]): Tool[] {
    return Array.from(this.tools.values()).filter(tool => tool.type === type);
  }

  /**
   * 调用工具
   */
  async call(toolName: string, params: any): Promise<any> {
    const tool = this.tools.get(toolName);

    if (!tool) {
      throw new Error(`Tool "${toolName}" not found`);
    }

    // 参数验证
    this.validateParams(tool, params);

    const startedAt = Date.now();
    try {
      const result = await tool.execute(params);
      this.callLog.push({
        name: toolName,
        params,
        success: true,
        durationMs: Date.now() - startedAt,
      });
      return result;
    } catch (error) {
      this.callLog.push({
        name: toolName,
        params,
        success: false,
        durationMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(`Tool execution failed: ${error}`);
    }
  }

  /**
   * 获取工具调用记录（用于可观测性）
   */
  getCallLog(): ToolCallRecord[] {
    return [...this.callLog];
  }

  clearCallLog(): void {
    this.callLog = [];
  }

  /**
   * 验证参数
   */
  private validateParams(tool: Tool, params: any): void {
    if (!params || typeof params !== "object") {
      throw new Error(`Invalid params for tool "${tool.name}"`);
    }

    const requiredParams = Object.entries(tool.parameters)
      .filter(([_, param]) => param.required)
      .map(([name]) => name);

    for (const paramName of requiredParams) {
      if (!(paramName in params)) {
        throw new Error(`Missing required parameter: ${paramName}`);
      }
    }
  }

  /**
   * 拼接内部接口绝对地址
   */
  private resolveApiUrl(path: string): string {
    const base = this.context.baseUrl?.replace(/\/+$/, "");
    if (!base) {
      throw new Error(
        "ToolRegistry 未注入 baseUrl，无法调用内部接口（服务端 fetch 不接受相对路径）"
      );
    }
    return `${base}${path}`;
  }

  private buildHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      ...(this.context.customHeaders || {}),
    };
  }

  private async postJson(path: string, body: unknown): Promise<any> {
    const timeoutMs = this.context.timeoutMs || DEFAULT_TIMEOUT_MS;
    const response = await fetch(this.resolveApiUrl(path), {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const text = await response.text();
    let payload: any = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      throw new Error(`接口返回非 JSON 内容（HTTP ${response.status}）`);
    }

    if (!response.ok) {
      throw new Error(
        payload?.error || payload?.message || `接口调用失败（HTTP ${response.status}）`
      );
    }

    return payload;
  }

  /**
   * 解析文件工具的沙箱路径，阻止目录穿越
   */
  private async resolveWorkspacePath(relativePath: string): Promise<string> {
    const raw = String(relativePath || "").trim();
    if (!raw) {
      throw new Error("文件路径不能为空");
    }
    if (raw.includes("\0")) {
      throw new Error("文件路径包含非法字符");
    }

    const path = await import("node:path");
    const workspaceRoot = path.resolve(
      this.context.workspaceDir ||
        path.join(process.cwd(), "data", "agent-workspace")
    );
    const target = path.resolve(workspaceRoot, raw);

    const relative = path.relative(workspaceRoot, target);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`文件路径越界，仅允许访问工作目录内的文件: ${raw}`);
    }

    return target;
  }

  /**
   * 注册默认工具
   */
  private registerDefaultTools(): void {
    // 网络搜索：对接站内 /api/web-search（真实抓取 Bing 结果）
    this.register({
      name: "web_search",
      description: "在网络上搜索信息",
      type: "search",
      parameters: {
        query: {
          type: "string",
          description: "搜索查询",
          required: true,
        },
        numResults: {
          type: "number",
          description: "返回结果数量",
          required: false,
          default: 5,
        },
      },
      execute: async (params) => {
        const payload = await this.postJson("/api/web-search", {
          query: params.query,
          count: params.numResults || 5,
          needSummary: false,
        });

        const webItems = Array.isArray(payload?.data?.webItems)
          ? payload.data.webItems
          : [];

        return {
          success: true,
          query: params.query,
          count: webItems.length,
          results: webItems.map((item: any) => ({
            title: item.title,
            url: item.url,
            siteName: item.siteName,
            snippet: item.snippet,
          })),
        };
      },
    });

    // 代码执行：出于安全考虑不提供任意代码执行能力
    this.register({
      name: "code_execute",
      description:
        "执行代码并返回结果（当前出于安全策略未启用，调用将返回不可用说明）",
      type: "code",
      parameters: {
        code: {
          type: "string",
          description: "要执行的代码",
          required: true,
        },
        language: {
          type: "string",
          description: "代码语言（python, javascript等）",
          required: false,
          default: "javascript",
        },
      },
      execute: async (params) => {
        return {
          success: false,
          available: false,
          language: params.language || "javascript",
          output: "",
          error:
            "code_execute 未启用：运行任意代码会带来命令注入与沙箱逃逸风险，需部署独立隔离执行环境后再开放。",
        };
      },
    });

    // 文件读取：限定在工作目录沙箱内
    this.register({
      name: "file_read",
      description: "读取工作目录内的文件内容",
      type: "file",
      parameters: {
        path: {
          type: "string",
          description: "相对于工作目录的文件路径",
          required: true,
        },
      },
      execute: async (params) => {
        const fs = await import("node:fs/promises");
        const target = await this.resolveWorkspacePath(params.path);

        try {
          const content = await fs.readFile(target, "utf-8");
          return {
            success: true,
            path: params.path,
            content,
            length: content.length,
          };
        } catch (error: any) {
          if (error?.code === "ENOENT") {
            return {
              success: false,
              path: params.path,
              content: "",
              error: "文件不存在",
            };
          }
          throw error;
        }
      },
    });

    // 文件写入：限定在工作目录沙箱内
    this.register({
      name: "file_write",
      description: "将内容写入工作目录内的文件",
      type: "file",
      parameters: {
        path: {
          type: "string",
          description: "相对于工作目录的文件路径",
          required: true,
        },
        content: {
          type: "string",
          description: "文件内容",
          required: true,
        },
      },
      execute: async (params) => {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        const target = await this.resolveWorkspacePath(params.path);

        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, String(params.content ?? ""), "utf-8");

        return {
          success: true,
          path: params.path,
          bytes: Buffer.byteLength(String(params.content ?? ""), "utf-8"),
        };
      },
    });

    // 知识库搜索：对接站内 /api/knowledge-bases/search
    this.register({
      name: "knowledge_search",
      description: "在知识库中搜索相关信息",
      type: "search",
      parameters: {
        query: {
          type: "string",
          description: "搜索查询",
          required: true,
        },
        knowledgeBaseId: {
          type: "string",
          description: "知识库ID（不传则使用运行时默认知识库）",
          required: false,
        },
        topK: {
          type: "number",
          description: "返回结果数量",
          required: false,
          default: 5,
        },
      },
      execute: async (params) => {
        const knowledgeBaseId =
          params.knowledgeBaseId || this.context.knowledgeBaseId;
        if (!knowledgeBaseId) {
          return {
            success: false,
            query: params.query,
            results: [],
            error: "缺少 knowledgeBaseId，且运行时未配置默认知识库",
          };
        }

        const payload = await this.postJson("/api/knowledge-bases/search", {
          query: params.query,
          knowledgeBaseId,
          limit: params.topK || 5,
          mode: "keyword",
        });

        const docs = Array.isArray(payload?.data?.data) ? payload.data.data : [];

        return {
          success: true,
          query: params.query,
          knowledgeBaseId,
          count: docs.length,
          results: docs.map((doc: any) => ({
            id: doc.id,
            fileName: doc.fileName,
            matchScore: doc.matchScore,
            preview: doc.contentPreview,
          })),
        };
      },
    });
  }

  /**
   * 获取工具描述（用于LLM上下文）
   */
  getToolDescriptions(): string {
    const tools = this.getAll();
    return tools
      .map(
        (tool) =>
          `- ${tool.name}: ${tool.description}\n  参数: ${JSON.stringify(tool.parameters)}`
      )
      .join("\n");
  }

  /**
   * 清空所有工具
   */
  clear(): void {
    this.tools.clear();
  }
}

// 创建全局ToolRegistry实例
let globalToolRegistry: ToolRegistry | null = null;

export function getToolRegistry(): ToolRegistry {
  if (!globalToolRegistry) {
    globalToolRegistry = new ToolRegistry();
  }
  return globalToolRegistry;
}

export function resetToolRegistry(): void {
  globalToolRegistry = null;
}