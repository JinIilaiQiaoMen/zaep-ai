/** MCP 集成错误类型 */

export class McpError extends Error {
  readonly serverName?: string;

  constructor(message: string, serverName?: string) {
    super(message);
    this.name = "McpError";
    this.serverName = serverName;
  }
}

/** 传输层错误：进程启动失败、HTTP 非 2xx、连接中断等 */
export class McpTransportError extends McpError {
  constructor(message: string, serverName?: string) {
    super(message, serverName);
    this.name = "McpTransportError";
  }
}

/** 协议层错误：JSON-RPC error 响应、请求超时、响应结构非法等 */
export class McpProtocolError extends McpError {
  readonly code?: number;

  constructor(message: string, serverName?: string, code?: number) {
    super(message, serverName);
    this.name = "McpProtocolError";
    this.code = code;
  }
}
