/**
 * MCP 协议常量与版本协商
 *
 * 2026-07-28 是 MCP 发布以来最大的一次修订：移除协议级会话与
 * Mcp-Session-Id、移除 initialize 握手，改为「每个请求自带协议版本与能力」，
 * 并新增 server/discover 能力发现。为兼容存量第三方服务，这里保留
 * initialize 回退路径（见 McpClient.connect）。
 *
 * 规范参考：https://modelcontextprotocol.io/specification/2026-07-28/changelog
 */

/** 当前规范版本 */
export const PROTOCOL_VERSION = "2026-07-28";
/** 旧版协议（依赖 initialize 握手 + 会话） */
export const LEGACY_PROTOCOL_VERSION = "2024-11-05";

export const CLIENT_NAME = "zaep-agent-collab";
export const CLIENT_VERSION = "5.0.0";

/** 能力发现 RPC（2026-07-28 新增） */
export const METHOD_DISCOVER = "server/discover";
/** 旧版握手方法，仅用于回退 */
export const METHOD_INITIALIZE = "initialize";
export const METHOD_INITIALIZED_NOTIFICATION = "notifications/initialized";

/** 传输层协议版本头（Streamable HTTP） */
export const PROTOCOL_VERSION_HEADER = "MCP-Protocol-Version";

/** JSON-RPC 标准错误码 */
export const JSON_RPC_METHOD_NOT_FOUND = -32601;

/** 协议协商模式 */
export type McpProtocolMode = "discover" | "initialize";

export interface McpClientInfo {
  name: string;
  version: string;
}

/** 客户端声明自身支持的能力（随每个请求下发） */
export interface McpClientCapabilities {
  tools?: Record<string, unknown>;
  logging?: Record<string, unknown>;
  [key: string]: unknown;
}

/** 服务端在 discover/initialize 中返回的能力 */
export interface McpServerCapabilities {
  tools?: { listChanged?: boolean; [key: string]: unknown };
  resources?: Record<string, unknown>;
  prompts?: Record<string, unknown>;
  logging?: Record<string, unknown>;
  [key: string]: unknown;
}

export const DEFAULT_CLIENT_INFO: McpClientInfo = {
  name: CLIENT_NAME,
  version: CLIENT_VERSION,
};

export const DEFAULT_CLIENT_CAPABILITIES: McpClientCapabilities = {
  tools: {},
};

/** 每个请求携带的协议元信息（放在 JSON-RPC params._meta 下） */
export interface McpRequestMeta {
  protocolVersion: string;
  clientInfo: McpClientInfo;
  capabilities: McpClientCapabilities;
}

export function buildRequestMeta(
  protocolVersion: string,
  clientInfo: McpClientInfo = DEFAULT_CLIENT_INFO,
  capabilities: McpClientCapabilities = DEFAULT_CLIENT_CAPABILITIES
): McpRequestMeta {
  return { protocolVersion, clientInfo, capabilities };
}

/**
 * 把协议元信息并入请求参数。
 * 非对象参数（如 null/数组）时降级为只带 _meta 的对象，避免破坏调用语义。
 */
export function withRequestMeta(
  params: unknown,
  meta: McpRequestMeta | undefined
): Record<string, unknown> {
  if (!meta) {
    return (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  }
  if (params && typeof params === "object" && !Array.isArray(params)) {
    return { ...(params as Record<string, unknown>), _meta: meta };
  }
  return { _meta: meta, value: params };
}

/**
 * 判断给定版本是否需要走 server/discover。
 * 2026-07-28 起协议不再有会话，能力通过 discover 获取。
 */
export function supportsDiscover(version: string | undefined): boolean {
  if (!version) return true;
  return version >= PROTOCOL_VERSION;
}
