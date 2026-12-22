import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

import { McpTransportError } from "./errors";
import { BaseTransport, parseJsonRpcMessage } from "./transport";
import type { JsonRpcMessage, McpServerConfig } from "./types";

/**
 * stdio 传输：以子进程方式启动本地 MCP 服务，
 * 通过 stdin/stdout 按「一行一条 JSON-RPC 消息」通信。
 */
export class StdioTransport extends BaseTransport {
  private child?: ChildProcessWithoutNullStreams;
  private buffer = "";
  private closed = false;

  constructor(private readonly config: McpServerConfig) {
    super();
  }

  async start(): Promise<void> {
    const { command, args = [], env, cwd, name } = this.config;
    if (!command) {
      throw new McpTransportError("stdio 传输缺少 command", name);
    }

    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...(env || {}) },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    child.stdout.setEncoding("utf-8");
    child.stdout.on("data", (chunk: string) => this.handleStdout(chunk));

    child.stderr.setEncoding("utf-8");
    child.stderr.on("data", (chunk: string) => {
      const text = String(chunk).trim();
      if (text) {
        console.warn(`[MCP:${name}] ${text}`);
      }
    });

    child.on("error", (error) => {
      this.closed = true;
      this.emitClose(
        new McpTransportError(`MCP 服务进程启动失败: ${error.message}`, name)
      );
    });

    child.on("exit", (code, signal) => {
      const wasClosed = this.closed;
      this.closed = true;
      if (!wasClosed) {
        this.emitClose(
          new McpTransportError(
            `MCP 服务进程已退出（code=${code ?? "null"}, signal=${signal ?? "null"}）`,
            name
          )
        );
      }
    });
  }

  async send(message: JsonRpcMessage): Promise<void> {
    const child = this.child;
    if (!child || this.closed) {
      throw new McpTransportError("stdio 传输不可用", this.config.name);
    }

    const payload = `${JSON.stringify(message)}\n`;
    await new Promise<void>((resolve, reject) => {
      child.stdin.write(payload, (error) => {
        if (error) {
          reject(
            new McpTransportError(
              `写入 MCP 服务失败: ${error.message}`,
              this.config.name
            )
          );
        } else {
          resolve();
        }
      });
    });
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;

    const child = this.child;
    if (!child) {
      return;
    }

    try {
      child.stdin.end();
    } catch {
      // 进程可能已退出，忽略
    }

    try {
      child.kill();
    } catch {
      // 忽略
    }

    // 宽限期内未退出则强杀，避免残留子进程
    const killTimer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // 忽略
      }
    }, 2000);
    (killTimer as unknown as { unref?: () => void }).unref?.();
  }

  private handleStdout(chunk: string): void {
    this.buffer += chunk;

    let newline = this.buffer.indexOf("\n");
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + 1);
      const message = parseJsonRpcMessage(line);
      if (message) {
        this.emitMessage(message);
      }
      newline = this.buffer.indexOf("\n");
    }
  }
}
