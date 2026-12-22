/**
 * MCP（Model Context Protocol）集成类型定义
 *
 * 这里只定义项目实际用到的协议子集：JSON-RPC 2.0 消息、服务配置、
 * tools/list 与 tools/call 的结果结构。完整协议规范见
 * https://modelcontextprotocol.io
 */

/** JSON-RPC 2.0 请求（带 id，需要响应） */
export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number | string;
  method: string;
  params?: unknown;
}

/** JSON-RPC 2.0 通知（无 id，不需要响应） */
export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: unknown;
}

export interface JsonRpcSuccess {
  jsonrpc: "2.0";
  id: number | string | null;
  result: unknown;
}

export interface JsonRpcErrorBody {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcFailure {
  jsonrpc: "2.0";
  id: number | string | null;
  error: JsonRpcErrorBody;
}

export type JsonRpcResponse = JsonRpcSuccess | JsonRpcFailure;

export type JsonRpcMessage =
  | JsonRpcRequest
  | JsonRpcNotification
  | JsonRpcResponse;

/** 传输方式：stdio 子进程 / Streamable HTTP / 旧版 HTTP+SSE */
export type McpTransportKind = "stdio" | "http" | "sse";

/** 协议协商模式：discover 为新规范，initialize 为旧规范回退，auto 自动探测 */
export type McpProtocolModePreference = "auto" | "discover" | "initialize";

/** 令牌桶限流配置（每个服务一份） */
export interface McpRateLimitConfig {
  /** 令牌补充速率（个/秒） */
  tokensPerSecond?: number;
  /** 桶容量（突发上限） */
  burst?: number;
}

/** 退避重试配置 */
export interface McpRetryConfig {
  /** 最大尝试次数（含首次），默认 3 */
  maxAttempts?: number;
  /** 首次退避毫秒数，默认 300 */
  baseDelayMs?: number;
  /** 退避上限毫秒数，默认 5000 */
  maxDelayMs?: number;
}

/** 单个 MCP 服务配置 */
export interface McpServerConfig {
  /** 服务唯一名称，用于工具命名空间与状态展示 */
  name: string;
  transport: McpTransportKind;
  /** 为 false 时跳过连接，默认 true */
  enabled?: boolean;

  /** stdio 传输参数 */
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;

  /** http / sse 传输参数 */
  url?: string;
  headers?: Record<string, string>;

  /** 单次请求超时（毫秒），默认 30000 */
  timeoutMs?: number;
  /** 工具名前缀，默认 "mcp" */
  toolPrefix?: string;

  /** 目标协议版本，默认当前规范 2026-07-28 */
  protocolVersion?: string;
  /** 协议协商模式，默认 auto（先 discover，失败回退 initialize） */
  protocolMode?: McpProtocolModePreference;
  /** 该服务允许的工具名白名单（为空表示不限制） */
  allowedTools?: string[];
  /** 令牌桶限流（服务端/平台侧限速的客户端侧配合） */
  rateLimit?: McpRateLimitConfig;
  /** 退避重试 */
  retry?: McpRetryConfig;
}

/** JSON Schema（仅声明用得到的字段） */
export interface JsonSchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  [key: string]: unknown;
}

export interface JsonSchemaObject {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  [key: string]: unknown;
}

/** 工具注解：服务端对工具副作用的声明，写工具门控优先采信它 */
export interface McpToolAnnotations {
  title?: string;
  /** true 表示工具不产生副作用（只读） */
  readOnlyHint?: boolean;
  /** true 表示可能执行破坏性更新 */
  destructiveHint?: boolean;
  /** true 表示重复调用结果一致（天然幂等） */
  idempotentHint?: boolean;
  /** true 表示会与外部实体交互（开放世界） */
  openWorldHint?: boolean;
  [key: string]: unknown;
}

/** tools/list 返回的单个工具描述 */
export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: JsonSchemaObject;
  annotations?: McpToolAnnotations;
}

/** tools/call 返回的内容块 */
export interface McpContentBlock {
  type: string;
  text?: string;
  [key: string]: unknown;
}

/** tools/call 返回结果 */
export interface McpToolResult {
  content?: McpContentBlock[];
  isError?: boolean;
  [key: string]: unknown;
}

/** initialize 返回的服务信息 */
export interface McpServerInfo {
  name?: string;
  version?: string;
}

/** server/discover（2026-07-28）返回的能力发现结果 */
export interface McpDiscoverResult {
  protocolVersion?: string;
  serverInfo?: McpServerInfo;
  capabilities?: Record<string, unknown>;
  instructions?: string;
  [key: string]: unknown;
}

/** 服务连接状态（用于日志与前端展示） */
export interface McpServerStatus {
  name: string;
  transport: McpTransportKind;
  connected: boolean;
  toolCount: number;
  serverInfo?: McpServerInfo;
  /** 实际生效的协议版本 */
  protocolVersion?: string;
  /** 实际生效的协商模式 */
  protocolMode?: "discover" | "initialize";
  /** 已注册（且通过白名单）的工具名 */
  toolNames?: string[];
  error?: string;
}
