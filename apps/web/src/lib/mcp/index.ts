// MCP（Model Context Protocol）集成入口

export type {
  JsonRpcMessage,
  JsonRpcRequest,
  JsonRpcNotification,
  JsonRpcResponse,
  JsonRpcSuccess,
  JsonRpcFailure,
  JsonRpcErrorBody,
  McpTransportKind,
  McpServerConfig,
  McpToolDescriptor,
  McpToolAnnotations,
  McpContentBlock,
  McpToolResult,
  McpServerInfo,
  McpDiscoverResult,
  McpServerStatus,
  McpProtocolModePreference,
  McpRateLimitConfig,
  McpRetryConfig,
  JsonSchemaObject,
  JsonSchemaProperty,
} from "./types";

export { McpError, McpTransportError, McpProtocolError } from "./errors";

export {
  PROTOCOL_VERSION,
  LEGACY_PROTOCOL_VERSION,
  PROTOCOL_VERSION_HEADER,
  METHOD_DISCOVER,
  METHOD_INITIALIZE,
  CLIENT_NAME,
  CLIENT_VERSION,
  buildRequestMeta,
  withRequestMeta,
  supportsDiscover,
} from "./protocol";
export type {
  McpProtocolMode,
  McpClientInfo,
  McpClientCapabilities,
  McpServerCapabilities,
  McpRequestMeta,
} from "./protocol";

export { McpClient } from "./McpClient";
export { StdioTransport } from "./stdio-transport";
export { HttpTransport } from "./http-transport";
export {
  BaseTransport,
  parseJsonRpcMessage,
  parseSseBlock,
  readSseStream,
} from "./transport";
export type { McpTransport, SseEvent } from "./transport";

export {
  adaptMcpTool,
  buildNamespacedToolName,
  sanitizeToolName,
  extractResultText,
} from "./tool-adapter";
export type { McpToolAdapterOptions } from "./tool-adapter";

export { classifyTool, isWriteTool } from "./tool-policy";
export type { ToolAccess, ToolRisk, ToolPolicy } from "./tool-policy";

export {
  runReadTool,
  submitWriteTool,
  executeApproval,
  isWriteEnabled,
  summarize,
} from "./gateway";
export type {
  ToolInvoker,
  NormalizedToolResult,
  McpExecutionContext,
  ExecuteApprovalResult,
} from "./gateway";

export {
  buildIdempotencyKey,
  reserveIdempotencyKey,
  completeIdempotencyKey,
  failIdempotencyKey,
  findIdempotencyRecord,
} from "./idempotency";
export type { IdempotencyRecord, IdempotencyStatus } from "./idempotency";

export {
  createApproval,
  getApproval,
  listApprovals,
  approveApproval,
  rejectApproval,
  markApprovalExecuted,
  markApprovalFailed,
} from "./approval-store";
export type { ApprovalRecord, ApprovalStatus, CreateApprovalInput } from "./approval-store";

export { TokenBucket, withRetry, isRetryableError, createRateLimiter } from "./reliability";

export {
  McpManager,
  setupMcpTools,
} from "./McpManager";
export type { McpManagerOptions, ToolRegistrar } from "./McpManager";

export {
  loadMcpServerConfigs,
  parseMcpConfigs,
  getSampleMcpConfig,
  interpolateEnv,
} from "./config";
export type { LoadMcpConfigOptions } from "./config";