import type { Tool } from "../agent-collab/types";
import { loadMcpServerConfigs, type LoadMcpConfigOptions } from "./config";
import type { McpExecutionContext, ToolInvoker } from "./gateway";
import { McpClient } from "./McpClient";
import { adaptMcpTool, buildNamespacedToolName, extractResultText } from "./tool-adapter";
import { classifyTool, type ToolPolicy } from "./tool-policy";
import type { McpServerConfig, McpServerStatus, McpToolDescriptor } from "./types";

const DEFAULT_TOOL_PREFIX = "mcp";

/**
 * 单个 MCP 工具的明细
 *
 * 适配后的 Tool 只保留了名字/描述/参数，丢失了「属于哪个服务」与「读写属性」，
 * 而对话 /mcp 指令和工具列表接口都需要这两项才能做读写分流与展示，
 * 因此在连接阶段把明细一并留存。
 */
export interface McpToolDetail {
  /** 所属 MCP 服务名 */
  server: string;
  /** 服务端声明的原始工具名 */
  tool: string;
  /** 注册到工具注册表的全名（/mcp 指令也接受它） */
  namespacedName: string;
  description: string;
  /** 是否为写操作（写操作需走审批单，不直接执行） */
  isWrite: boolean;
  policy: ToolPolicy;
}

interface ConnectedServer {
  config: McpServerConfig;
  client: McpClient;
  tools: Tool[];
  details: McpToolDetail[];
  status: McpServerStatus;
}

/** 注册工具所需的最小接口，避免直接依赖 ToolRegistry 具体实现 */
export interface ToolRegistrar {
  register(tool: Tool): void;
  get(toolName: string): Tool | undefined;
}

export interface McpManagerOptions extends LoadMcpConfigOptions {
  /** 连接与枚举阶段的并发上限，默认 4 */
  concurrency?: number;
  /** 工具调用上下文（用户 / 组织 / IP），用于审计留痕 */
  context?: McpExecutionContext;
}

/**
 * MCP 服务管理器
 *
 * 负责加载配置、连接所有启用的 MCP 服务、枚举工具并适配为
 * AgentCollab Tool。单个服务连接失败不会影响其他服务，失败原因
 * 记录在 getStatuses() 中，便于排查与前端展示。
 */
export class McpManager {
  private servers: ConnectedServer[] = [];
  private options: McpManagerOptions;
  private closed = false;

  constructor(options: McpManagerOptions = {}) {
    this.options = options;
  }

  /**
   * 连接所有启用的 MCP 服务并收集工具
   */
  async connect(): Promise<void> {
    const configs = await loadMcpServerConfigs(this.options);
    const enabled = configs.filter((config) => config.enabled !== false);

    if (enabled.length === 0) {
      return;
    }

    const concurrency = Math.max(1, this.options.concurrency || 4);
    for (let i = 0; i < enabled.length; i += concurrency) {
      const batch = enabled.slice(i, i + concurrency);
      const results = await Promise.all(
        batch.map((config) => this.connectServer(config))
      );
      this.servers.push(...results);
    }
  }

  /**
   * 将已发现的 MCP 工具注册进工具注册表
   *
   * @returns 实际注册的工具数量
   */
  registerInto(registry: ToolRegistrar): number {
    let registered = 0;
    for (const server of this.servers) {
      if (!server.status.connected) {
        continue;
      }
      for (const tool of server.tools) {
        if (registry.get(tool.name)) {
          console.warn(`[MCP] 工具名冲突，跳过注册: ${tool.name}`);
          continue;
        }
        registry.register(tool);
        registered += 1;
      }
    }
    return registered;
  }

  /** 已发现并适配好的 MCP 工具 */
  getTools(): Tool[] {
    return this.servers.flatMap((server) =>
      server.status.connected ? server.tools : []
    );
  }

  /** 各服务连接状态 */
  getStatuses(): McpServerStatus[] {
    return this.servers.map((server) => ({ ...server.status }));
  }

  /** 已发现工具的明细（含所属服务与读写判定），仅包含连接成功的服务 */
  getToolDetails(): McpToolDetail[] {
    return this.servers.flatMap((server) =>
      server.status.connected ? server.details : []
    );
  }

  /**
   * 按服务名解析出可调用的 invoker。
   * 供「审批通过后执行写动作」的 API 路由使用——执行时连接可能已重建，
   * 因此这里每次都从当前连接状态实时取，而不是缓存旧引用。
   */
  resolveInvoker(serverName: string): ToolInvoker | undefined {
    const server = this.servers.find(
      (item) => item.config.name === serverName && item.status.connected
    );
    if (!server) return undefined;

    return {
      call: async (toolName, args) => {
        const result = await server.client.callTool(toolName, args);
        const text = extractResultText(result);
        const isError = result?.isError === true;
        return {
          success: !isError,
          content: text,
          ...(isError ? { error: text || "MCP 工具返回错误" } : {}),
        };
      },
    };
  }

  /** 释放所有连接与子进程 */
  async closeAll(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    await Promise.all(
      this.servers.map((server) => server.client.close().catch(() => undefined))
    );
  }

  private async connectServer(config: McpServerConfig): Promise<ConnectedServer> {
    const client = new McpClient(config);
    const status: McpServerStatus = {
      name: config.name,
      transport: config.transport,
      connected: false,
      toolCount: 0,
    };

    try {
      await client.connect();
      const descriptors = await client.listTools();
      const prefix = config.toolPrefix || DEFAULT_TOOL_PREFIX;
      const tools = descriptors.map((descriptor: McpToolDescriptor) =>
        adaptMcpTool(client, descriptor, prefix, { context: this.options.context })
      );
      const details = descriptors.map((descriptor: McpToolDescriptor) => {
        const policy = classifyTool(descriptor);
        return {
          server: config.name,
          tool: descriptor.name,
          namespacedName: buildNamespacedToolName(prefix, config.name, descriptor.name),
          description:
            descriptor.description?.trim() ||
            `MCP 工具 ${descriptor.name}（来自服务 ${config.name}）`,
          isWrite: policy.access === "write",
          policy,
        };
      });

      status.connected = true;
      status.toolCount = tools.length;
      status.toolNames = tools.map((tool) => tool.name);
      status.serverInfo = client.getServerInfo();
      status.protocolVersion = client.getProtocolVersion();
      status.protocolMode = client.getProtocolMode();

      console.log(
        `[MCP:${config.name}] 已连接（协议 ${status.protocolVersion}/${status.protocolMode}），` +
          `发现 ${tools.length} 个工具: ${status.toolNames.join(", ")}`
      );

      return { config, client, tools, details, status };
    } catch (error) {
      status.error = error instanceof Error ? error.message : String(error);
      console.warn(`[MCP:${config.name}] 连接失败: ${status.error}`);
      await client.close().catch(() => undefined);
      return { config, client, tools: [], details: [], status };
    }
  }
}

/**
 * 便捷方法：加载配置 → 连接 → 注册工具，并返回管理器以便后续关闭
 *
 * 未配置任何 MCP 服务时返回 null，调用方无需处理空对象。
 */
export async function setupMcpTools(
  registry: ToolRegistrar,
  options: McpManagerOptions = {}
): Promise<McpManager | null> {
  const manager = new McpManager(options);
  try {
    await manager.connect();
  } catch (error) {
    console.warn(
      `[MCP] 初始化失败: ${error instanceof Error ? error.message : String(error)}`
    );
    await manager.closeAll();
    return null;
  }

  if (manager.getStatuses().length === 0) {
    await manager.closeAll();
    return null;
  }

  const count = manager.registerInto(registry);
  if (count > 0) {
    console.log(`[MCP] 共注册 ${count} 个 MCP 工具`);
  }

  return manager;
}