import { McpTransportError } from "./errors";
import { PROTOCOL_VERSION, PROTOCOL_VERSION_HEADER } from "./protocol";
import {
  BaseTransport,
  parseJsonRpcMessage,
  readSseStream,
} from "./transport";
import type { JsonRpcMessage, McpServerConfig } from "./types";

const DEFAULT_TIMEOUT_MS = 30000;

/**
 * HTTP 传输，同时支持两种形态：
 *
 * - `http`：Streamable HTTP（当前规范）。所有消息 POST 到同一地址，
 *   响应可能是 JSON，也可能是一段 SSE 流。2026-07-28 起协议不再有
 *   会话，因此不再收发 Mcp-Session-Id；协议版本改由请求头
 *   MCP-Protocol-Version 与请求体 _meta 双通道下发。
 * - `sse`：旧版 HTTP+SSE。先 GET 打开事件流，服务端通过 `endpoint`
 *   事件告知消息回传地址，后续消息 POST 到该地址。
 */
export class HttpTransport extends BaseTransport {
  private postUrl: string;
  private closed = false;
  private abortController?: AbortController;
  private activeStreams: Array<{ cancel: () => Promise<void> }> = [];

  constructor(private readonly config: McpServerConfig) {
    super();
    if (!config.url) {
      throw new McpTransportError(`${config.transport} 传输缺少 url`, config.name);
    }
    this.postUrl = config.url;
  }

  async start(): Promise<void> {
    if (this.config.transport !== "sse") {
      return;
    }
    await this.openSseStream();
  }

  async send(message: JsonRpcMessage): Promise<void> {
    if (this.closed) {
      throw new McpTransportError("HTTP 传输已关闭", this.config.name);
    }

    const timeoutMs = this.config.timeoutMs || DEFAULT_TIMEOUT_MS;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      [PROTOCOL_VERSION_HEADER]: this.config.protocolVersion || PROTOCOL_VERSION,
      Accept:
        this.config.transport === "http"
          ? "application/json, text/event-stream"
          : "application/json",
      ...(this.config.headers || {}),
    };

    let response: Response;
    try {
      response = await fetch(this.postUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new McpTransportError(
        `MCP HTTP 请求失败: ${error instanceof Error ? error.message : String(error)}`,
        this.config.name
      );
    }

    if (!response.ok) {
      // 附带响应体摘要，便于区分限流(429)与鉴权(401)等不同失败
      const detail = await response.text().catch(() => "");
      throw new McpTransportError(
        `MCP HTTP 请求返回 HTTP ${response.status}${
          detail ? `：${detail.slice(0, 200)}` : ""
        }`,
        this.config.name
      );
    }

    const contentType = response.headers.get("content-type") || "";
    const body = response.body;

    if (contentType.includes("text/event-stream") && body) {
      this.trackStream(body);
      void readSseStream(body, (event) => {
        const parsed = parseJsonRpcMessage(event.data);
        if (parsed) {
          this.emitMessage(parsed);
        }
      }).catch((error) => this.handleStreamError(error));
      return;
    }

    if (contentType.includes("application/json")) {
      const text = await response.text();
      const parsed = parseJsonRpcMessage(text);
      if (parsed) {
        this.emitMessage(parsed);
      }
      return;
    }

    // 202/204 等无响应体的通知类请求，无需处理
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.abortController?.abort();

    const streams = this.activeStreams;
    this.activeStreams = [];
    for (const stream of streams) {
      await stream.cancel();
    }
  }

  /** 旧版 HTTP+SSE：打开事件流并等待 endpoint 事件 */
  private async openSseStream(): Promise<void> {
    const timeoutMs = this.config.timeoutMs || DEFAULT_TIMEOUT_MS;
    this.abortController = new AbortController();

    let response: Response;
    try {
      response = await fetch(this.config.url!, {
        method: "GET",
        headers: {
          Accept: "text/event-stream",
          ...(this.config.headers || {}),
        },
        signal: this.abortController.signal,
      });
    } catch (error) {
      throw new McpTransportError(
        `MCP SSE 连接失败: ${error instanceof Error ? error.message : String(error)}`,
        this.config.name
      );
    }

    if (!response.ok || !response.body) {
      throw new McpTransportError(
        `MCP SSE 连接返回 HTTP ${response.status}`,
        this.config.name
      );
    }

    const body = response.body;
    let resolveEndpoint: () => void = () => {};
    let rejectEndpoint: (error: Error) => void = () => {};
    const endpointReady = new Promise<void>((resolve, reject) => {
      resolveEndpoint = resolve;
      rejectEndpoint = reject;
    });

    const endpointTimer = setTimeout(() => {
      rejectEndpoint(
        new McpTransportError(
          `MCP SSE 未在 ${timeoutMs}ms 内返回 endpoint 事件`,
          this.config.name
        )
      );
    }, timeoutMs);
    (endpointTimer as unknown as { unref?: () => void }).unref?.();

    this.trackStream(body);

    void readSseStream(body, (event) => {
      if (event.event === "endpoint") {
        try {
          this.postUrl = new URL(event.data, this.config.url).toString();
          clearTimeout(endpointTimer);
          resolveEndpoint();
        } catch {
          rejectEndpoint(
            new McpTransportError(
              `MCP SSE endpoint 地址非法: ${event.data}`,
              this.config.name
            )
          );
        }
        return;
      }
      const parsed = parseJsonRpcMessage(event.data);
      if (parsed) {
        this.emitMessage(parsed);
      }
    }).catch((error) => {
      clearTimeout(endpointTimer);
      rejectEndpoint(
        error instanceof Error ? error : new Error(String(error))
      );
      this.handleStreamError(error);
    });

    await endpointReady;
  }

  private trackStream(body: ReadableStream<Uint8Array>): void {
    this.activeStreams.push({
      cancel: async () => {
        try {
          await body.cancel();
        } catch {
          // 流已结束，忽略
        }
      },
    });
  }

  private handleStreamError(error: unknown): void {
    if (this.closed) {
      return;
    }
    this.emitClose(error instanceof Error ? error : new Error(String(error)));
  }
}
