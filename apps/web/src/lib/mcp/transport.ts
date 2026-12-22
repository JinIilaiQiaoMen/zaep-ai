import type { JsonRpcMessage } from "./types";

/** 收到一条 JSON-RPC 消息 */
export type MessageHandler = (message: JsonRpcMessage) => void;
/** 连接关闭（error 为空表示正常关闭） */
export type CloseHandler = (error?: Error) => void;

/**
 * MCP 传输层抽象
 *
 * 传输层只负责「按行/按事件收发 JSON-RPC 消息」，不感知 initialize、
 * tools/list 等协议语义，协议语义统一由 McpClient 处理。
 */
export interface McpTransport {
  /** 建立连接（stdio 为启动子进程，sse 为打开事件流） */
  start(): Promise<void>;
  /** 发送一条消息 */
  send(message: JsonRpcMessage): Promise<void>;
  onMessage(handler: MessageHandler): void;
  onClose(handler: CloseHandler): void;
  close(): Promise<void>;
}

/** 传输层公共实现：统一管理消息 / 关闭回调 */
export abstract class BaseTransport implements McpTransport {
  private messageHandlers: MessageHandler[] = [];
  private closeHandlers: CloseHandler[] = [];
  private closeEmitted = false;

  onMessage(handler: MessageHandler): void {
    this.messageHandlers.push(handler);
  }

  onClose(handler: CloseHandler): void {
    this.closeHandlers.push(handler);
  }

  protected emitMessage(message: JsonRpcMessage): void {
    for (const handler of this.messageHandlers) {
      handler(message);
    }
  }

  protected emitClose(error?: Error): void {
    if (this.closeEmitted) {
      return;
    }
    this.closeEmitted = true;
    for (const handler of this.closeHandlers) {
      handler(error);
    }
  }

  abstract start(): Promise<void>;
  abstract send(message: JsonRpcMessage): Promise<void>;
  abstract close(): Promise<void>;
}

/**
 * 解析一行 JSON-RPC 消息
 *
 * 服务进程可能往 stdout 打印非协议内容（启动横幅、调试日志），
 * 这类内容不应导致连接失败，统一返回 null 由调用方忽略。
 */
export function parseJsonRpcMessage(raw: string): JsonRpcMessage | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    return parsed as JsonRpcMessage;
  } catch {
    return null;
  }
}

/** SSE 事件块 */
export interface SseEvent {
  event: string;
  data: string;
}

/** 解析单个 SSE 事件块（不含结尾空行） */
export function parseSseBlock(raw: string): SseEvent | null {
  const lines = raw.split("\n");
  let event = "message";
  const data: string[] = [];

  for (const line of lines) {
    if (line.startsWith(":")) {
      continue; // 注释行
    }
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      data.push(line.slice(5).replace(/^ /, ""));
    }
  }

  if (data.length === 0) {
    return null;
  }

  return { event, data: data.join("\n") };
}

/**
 * 按 SSE 规范读取事件流，逐个回调事件
 *
 * 供 Streamable HTTP 的流式响应与旧版 HTTP+SSE 传输共用。
 */
export async function readSseStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: SseEvent) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

      let separator = buffer.indexOf("\n\n");
      while (separator !== -1) {
        const block = buffer.slice(0, separator);
        buffer = buffer.slice(separator + 2);
        const event = parseSseBlock(block);
        if (event) {
          onEvent(event);
        }
        separator = buffer.indexOf("\n\n");
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // reader 可能已因取消而释放，忽略
    }
  }
}
