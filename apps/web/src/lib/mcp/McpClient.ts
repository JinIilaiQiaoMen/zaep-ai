import { McpProtocolError, McpTransportError } from "./errors";
import { HttpTransport } from "./http-transport";
import { StdioTransport } from "./stdio-transport";
import {
  JSON_RPC_METHOD_NOT_FOUND,
  METHOD_DISCOVER,
  METHOD_INITIALIZED_NOTIFICATION,
  METHOD_INITIALIZE,
  PROTOCOL_VERSION,
  buildRequestMeta,
  supportsDiscover,
  withRequestMeta,
  type McpProtocolMode,
  type McpServerCapabilities,
} from "./protocol";
import { createRateLimiter, withRetry, type TokenBucket } from "./reliability";
import type { McpTransport } from "./transport";
import type {
  JsonRpcMessage,
  JsonRpcResponse,
  McpDiscoverResult,
  McpServerConfig,
  McpServerInfo,
  McpToolDescriptor,
  McpToolResult,
  McpTransportKind,
} from "./types";

const DEFAULT_TIMEOUT_MS = 30000;

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  method: string;
}

/**
 * MCP 客户端
 *
 * 负责协议语义：协议协商（server/discover 优先，initialize 回退）、
 * tools/list 枚举、tools/call 调用，以及 JSON-RPC 请求与响应的 id 关联、
 * 超时、限流与退避重试。具体报文收发交给 McpTransport。
 *
 * 2026-07-28 规范取消了协议级会话与 initialize 握手，改为「每个请求自带
 * 协议版本与能力」；为兼容存量第三方服务，仍保留 initialize 回退路径。
 */
export class McpClient {
  private transport: McpTransport;
  private nextId = 1;
  private pending = new Map<number | string, PendingRequest>();
  private started = false;
  private closed = false;
  private serverInfo?: McpServerInfo;
  private capabilities?: McpServerCapabilities;
  private protocolMode?: McpProtocolMode;
  private protocolVersion: string;
  private rateLimiter: TokenBucket | null;

  constructor(private readonly config: McpServerConfig) {
    this.transport = this.createTransport(config);
    this.transport.onMessage((message) => this.handleMessage(message));
    this.transport.onClose((error) => this.handleClose(error));
    this.protocolVersion = config.protocolVersion || PROTOCOL_VERSION;
    this.rateLimiter = createRateLimiter(config.rateLimit);
  }

  get name(): string {
    return this.config.name;
  }

  getServerInfo(): McpServerInfo | undefined {
    return this.serverInfo;
  }

  getCapabilities(): McpServerCapabilities | undefined {
    return this.capabilities;
  }

  getProtocolMode(): McpProtocolMode | undefined {
    return this.protocolMode;
  }

  getProtocolVersion(): string {
    return this.protocolVersion;
  }

  private createTransport(config: McpServerConfig): McpTransport {
    const kind: McpTransportKind = config.transport;
    if (kind === "stdio") {
      return new StdioTransport(config);
    }
    if (kind === "http" || kind === "sse") {
      return new HttpTransport(config);
    }
    throw new McpTransportError(`不支持的传输类型: ${kind}`, config.name);
  }

  /**
   * 启动传输并完成协议协商。
   *
   * auto 模式下先尝试 server/discover（新规范），仅当对端明确返回
   * method-not-found 时才回退 initialize（旧规范）；其它错误如实抛出，
   * 避免把「服务真的坏了」误判成「服务版本旧」。
   */
  async connect(): Promise<void> {
    if (this.started) {
      return;
    }

    await this.transport.start();

    try {
      const preference = this.config.protocolMode ?? "auto";

      if (preference !== "initialize" && supportsDiscover(this.protocolVersion)) {
        const discovered = await this.tryDiscover(this.protocolVersion);
        if (discovered) {
          this.protocolMode = "discover";
        } else if (preference === "discover") {
          throw new McpProtocolError(
            `服务未实现 ${METHOD_DISCOVER}，但配置要求 discover 模式`,
            this.config.name
          );
        }
      }

      if (!this.protocolMode) {
        await this.legacyInitialize(this.protocolVersion);
        this.protocolMode = "initialize";
      }

      this.started = true;

      // 旧规范要求握手后发送 initialized 通知；新规范无此步骤
      if (this.protocolMode === "initialize") {
        await this.notify(METHOD_INITIALIZED_NOTIFICATION, {});
      }
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  /** 尝试 server/discover；对端不支持时返回 null，其余错误向上抛 */
  private async tryDiscover(version: string): Promise<McpDiscoverResult | null> {
    try {
      const result = (await this.sendRequest(
        METHOD_DISCOVER,
        {},
        buildRequestMeta(version)
      )) as McpDiscoverResult;

      this.serverInfo = result?.serverInfo;
      this.capabilities = (result?.capabilities as McpServerCapabilities) || {};
      if (typeof result?.protocolVersion === "string" && result.protocolVersion) {
        this.protocolVersion = result.protocolVersion;
      }
      return result && typeof result === "object" ? result : {};
    } catch (error) {
      if (error instanceof McpProtocolError && error.code === JSON_RPC_METHOD_NOT_FOUND) {
        return null;
      }
      throw error;
    }
  }

  /** 旧规范 initialize 握手 */
  private async legacyInitialize(version: string): Promise<void> {
    const result = (await this.sendRequest(METHOD_INITIALIZE, {
      protocolVersion: version,
      capabilities: {},
      clientInfo: buildRequestMeta(version).clientInfo,
    })) as { serverInfo?: McpServerInfo; capabilities?: McpServerCapabilities };

    this.serverInfo = result?.serverInfo;
    this.capabilities = result?.capabilities || {};
  }

  /** 枚举服务端工具 */
  async listTools(): Promise<McpToolDescriptor[]> {
    this.assertReady();
    const result = (await this.sendRequest("tools/list", {}, this.currentMeta())) as {
      tools?: McpToolDescriptor[];
    };
    const tools = Array.isArray(result?.tools) ? result.tools : [];
    const filtered = tools.filter((tool) => tool && typeof tool.name === "string");
    const allow = this.config.allowedTools;
    if (allow && allow.length > 0) {
      const allowed = new Set(allow);
      return filtered.filter((tool) => allowed.has(tool.name));
    }
    return filtered;
  }

  /** 调用服务端工具 */
  async callTool(
    toolName: string,
    args: Record<string, unknown>
  ): Promise<McpToolResult> {
    this.assertReady();
    const result = (await this.sendRequest(
      "tools/call",
      { name: toolName, arguments: args ?? {} },
      this.currentMeta()
    )) as McpToolResult;

    return result && typeof result === "object" ? result : { content: [] };
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.started = false;

    this.rejectAllPending(
      new McpTransportError("MCP 客户端已关闭", this.config.name)
    );

    try {
      await this.transport.close();
    } catch {
      // 关闭失败不影响调用方
    }
  }

  private currentMeta() {
    return buildRequestMeta(this.protocolVersion);
  }

  private assertReady(): void {
    if (!this.started || this.closed) {
      throw new McpProtocolError("MCP 客户端尚未连接", this.config.name);
    }
  }

  /**
   * 发送请求：先取限流令牌，再按退避策略重试。
   * 元信息（协议版本 + 客户端能力）随每个请求下发，符合 2026-07-28 规范。
   */
  private async sendRequest(
    method: string,
    params: unknown,
    meta?: ReturnType<typeof buildRequestMeta>
  ): Promise<unknown> {
    if (this.rateLimiter) {
      await this.rateLimiter.acquire();
    }

    return withRetry(() => this.request(method, withRequestMeta(params, meta)), {
      ...this.config.retry,
      onRetry: ({ attempt, delayMs, error }) => {
        console.warn(
          `[MCP:${this.config.name}] ${method} 第 ${attempt} 次重试（${delayMs}ms 后）：${
            error instanceof Error ? error.message : String(error)
          }`
        );
      },
    });
  }

  private async request(method: string, params: unknown): Promise<unknown> {
    const id = this.nextId++;
    const timeoutMs = this.config.timeoutMs || DEFAULT_TIMEOUT_MS;

    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(
          new McpProtocolError(
            `MCP 请求超时（${method}, ${timeoutMs}ms）`,
            this.config.name
          )
        );
      }, timeoutMs);
      (timer as unknown as { unref?: () => void }).unref?.();

      this.pending.set(id, { resolve, reject, timer, method });

      this.transport
        .send({ jsonrpc: "2.0", id, method, params })
        .catch((error) => {
          const pending = this.pending.get(id);
          if (pending) {
            clearTimeout(pending.timer);
            this.pending.delete(id);
          }
          reject(
            error instanceof Error
              ? error
              : new McpTransportError(String(error), this.config.name)
          );
        });
    });
  }

  private async notify(method: string, params: unknown): Promise<void> {
    await this.transport.send({ jsonrpc: "2.0", method, params });
  }

  private handleMessage(message: JsonRpcMessage): void {
    // 只处理带 id 的响应；服务端通知 / 反向请求暂不处理
    const rawId = (message as { id?: unknown }).id;
    if (typeof rawId !== "number" && typeof rawId !== "string") {
      return;
    }

    const response = message as JsonRpcResponse;
    const pending = this.pending.get(rawId);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timer);
    this.pending.delete(rawId);

    if ("error" in response && response.error) {
      pending.reject(
        new McpProtocolError(
          `MCP 调用失败（${pending.method}）: ${response.error.message}`,
          this.config.name,
          response.error.code
        )
      );
      return;
    }

    pending.resolve((response as { result?: unknown }).result);
  }

  private handleClose(error?: Error): void {
    this.started = false;
    this.rejectAllPending(
      error ||
        new McpTransportError("MCP 连接已断开", this.config.name)
    );
  }

  private rejectAllPending(error: Error): void {
    for (const [, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}
