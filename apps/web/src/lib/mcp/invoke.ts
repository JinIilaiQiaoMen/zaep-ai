/**
 * MCP 工具调用便捷层
 *
 * 「对话 /mcp 指令」「工具列表接口」「工具调用接口」三处都需要：
 * 连接 → 解析工具 → 读/写分流 → 释放连接。这里统一实现一次，
 * 保证三处的超时、错误文案与读写门控语义完全一致。
 *
 * 注意：本模块只做编排，不改变 McpManager / gateway 的既有行为。
 */

import { runReadTool, submitWriteTool, type McpExecutionContext } from "./gateway";
import { McpManager, type McpManagerOptions, type McpToolDetail } from "./McpManager";

/** 连接阶段默认超时：stdio 子进程启动 + 握手 + tools/list 都可能较慢 */
export const MCP_CONNECT_TIMEOUT_MS = 8000;

/** 未配置 MCP 服务时的统一提示（前端可直接展示给用户） */
export const MCP_NOT_CONFIGURED_MESSAGE =
  "未配置 MCP 服务，请在设置页的 MCP 服务配置（数据库 app_state 集合 MCP_SERVER_CONFIGS 或 data/mcp-servers.json）中添加服务后重试";

export interface McpConnectOptions extends McpManagerOptions {
  /** 连接超时（毫秒），默认 MCP_CONNECT_TIMEOUT_MS */
  timeoutMs?: number;
}

export interface McpConnectOutcome {
  /** 连接成功返回管理器，调用方负责 closeAll() */
  manager: McpManager | null;
  /** 未配置 / 连接失败 / 超时的原因 */
  error?: string;
}

/**
 * 带超时保护地连接全部 MCP 服务。
 *
 * 连接失败不抛异常：MCP 是可选能力，调用方只需拿 error 给用户看。
 * 超时后无法中断底层 connect，只能释放已建立的连接并返回原因。
 */
export async function connectMcp(
  options: McpConnectOptions = {}
): Promise<McpConnectOutcome> {
  const manager = new McpManager(options);
  const timeoutMs =
    options.timeoutMs && options.timeoutMs > 0 ? options.timeoutMs : MCP_CONNECT_TIMEOUT_MS;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`MCP 服务连接超时（${timeoutMs}ms）`)),
        timeoutMs
      );
    });
    await Promise.race([manager.connect(), timeout]);
  } catch (error) {
    await manager.closeAll().catch(() => undefined);
    return {
      manager: null,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (manager.getStatuses().length === 0) {
    await manager.closeAll().catch(() => undefined);
    return { manager: null, error: MCP_NOT_CONFIGURED_MESSAGE };
  }

  return { manager };
}

export interface McpToolLookup {
  detail?: McpToolDetail;
  error?: string;
}

/**
 * 按名字解析工具：优先匹配注册全名，其次匹配服务端原始工具名。
 * 原始名在多个服务间重名时要求使用全名，避免调错服务。
 */
export function findMcpTool(manager: McpManager, toolName: string): McpToolLookup {
  const name = toolName.trim();
  const details = manager.getToolDetails();

  if (details.length === 0) {
    const failed = manager
      .getStatuses()
      .map((status) => `${status.name}${status.error ? `：${status.error}` : "（未发现可用工具）"}`)
      .join("；");
    return {
      error: failed
        ? `MCP 服务未返回可用工具：${failed}`
        : "MCP 服务未返回可用工具",
    };
  }

  const exact = details.find((item) => item.namespacedName === name);
  if (exact) return { detail: exact };

  const byRawName = details.filter((item) => item.tool === name);
  if (byRawName.length === 1) return { detail: byRawName[0] };
  if (byRawName.length > 1) {
    return {
      error: `工具名「${name}」在多个服务中重名，请使用全名调用：${byRawName
        .map((item) => item.namespacedName)
        .join("、")}`,
    };
  }

  return {
    error: `未找到 MCP 工具「${name}」，可用工具：${details
      .map((item) => item.namespacedName)
      .slice(0, 20)
      .join("、")}`,
  };
}

export interface McpInvokeOutcome {
  success: boolean;
  /** 只读工具的执行结果文本 */
  content?: string;
  error?: string;
  /** 写工具是否已登记为待审批动作 */
  requiresApproval?: boolean;
  /** 写工具生成的审批单号 */
  approvalId?: string;
  /** 面向用户的说明（写工具审批提示等） */
  message?: string;
  server?: string;
  tool?: string;
}

/**
 * 调用已连接管理器上的工具：只读直接执行，写操作只登记审批单。
 */
export async function invokeMcpTool(params: {
  manager: McpManager;
  toolName: string;
  args?: Record<string, unknown>;
  context?: McpExecutionContext;
}): Promise<McpInvokeOutcome> {
  const { manager, toolName, context } = params;
  const args = params.args ?? {};

  const lookup = findMcpTool(manager, toolName);
  if (!lookup.detail) {
    return { success: false, error: lookup.error || `未找到 MCP 工具「${toolName}」` };
  }
  const detail = lookup.detail;

  if (detail.isWrite) {
    const submitted = await submitWriteTool({
      server: detail.server,
      tool: detail.tool,
      namespacedTool: detail.namespacedName,
      args,
      policy: detail.policy,
      context,
    });
    return {
      success: submitted.success,
      requiresApproval: submitted.requiresApproval,
      approvalId: submitted.approvalId,
      message: submitted.message,
      error: submitted.success ? undefined : submitted.message,
      server: detail.server,
      tool: detail.tool,
    };
  }

  const invoker = manager.resolveInvoker(detail.server);
  if (!invoker) {
    return {
      success: false,
      error: `未找到服务 ${detail.server} 的可用连接，无法调用 ${detail.tool}`,
      server: detail.server,
      tool: detail.tool,
    };
  }

  const result = await runReadTool({
    invoker,
    server: detail.server,
    tool: detail.tool,
    namespacedTool: detail.namespacedName,
    args,
    context,
  });

  return {
    success: result.success,
    content: result.content,
    error: result.error,
    server: detail.server,
    tool: detail.tool,
  };
}
