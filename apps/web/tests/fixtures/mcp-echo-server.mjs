// 测试用 MCP 服务：stdio 传输，按行收发 JSON-RPC
// 支持 server/discover（2026-07-28）与 initialize（2024-11-05）两种协商路径，
// 用于验证协议升级与旧协议回退。

import readline from "node:readline";

const PROTOCOL_VERSION = "2026-07-28";
const LEGACY_PROTOCOL_VERSION = "2024-11-05";

// 通过命令行开关模拟"只支持旧协议"的对端
const LEGACY_ONLY = process.argv.includes("--legacy-only");

const TOOLS = [
  {
    name: "echo",
    description: "回显输入文本",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string", description: "要回显的文本" },
        times: { type: "integer", description: "重复次数", default: 1 },
        upper: { type: "boolean", description: "是否转大写" },
      },
      required: ["message"],
    },
    annotations: { readOnlyHint: true, title: "回显" },
  },
  {
    name: "boom",
    description: "总是返回错误，用于验证错误处理",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    // 写工具：服务端用注解声明破坏性，网关应据此要求人工审批
    name: "inventory_adjust",
    description: "库存调整（盘点差异、报损）",
    inputSchema: {
      type: "object",
      properties: {
        sku: { type: "string", description: "SKU" },
        quantity: { type: "number", description: "调整幅度" },
      },
      required: ["sku", "quantity"],
    },
    annotations: { destructiveHint: true, idempotentHint: true },
  },
  {
    // 写工具：无注解，靠工具名关键词兜底判定
    name: "order_tag",
    description: "给订单打标、备注",
    inputSchema: {
      type: "object",
      properties: { orderId: { type: "string" }, tag: { type: "string" } },
      required: ["orderId"],
    },
  },
];

function write(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function handle(request) {
  const { id, method, params } = request;

  // 通知无需响应
  if (id === undefined || id === null) {
    return;
  }

  switch (method) {
    case "server/discover":
      if (LEGACY_ONLY) {
        write({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: "未实现的方法: server/discover" },
        });
        return;
      }
      write({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "echo-server", version: "2.0.0" },
          instructions: "测试用服务",
        },
      });
      return;

    case "initialize":
      write({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: LEGACY_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "echo-server", version: "1.0.0" },
        },
      });
      return;

    case "tools/list":
      write({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
      return;

    case "tools/call": {
      const name = params?.name;
      const args = params?.arguments || {};

      if (name === "echo") {
        const text = String(args.message ?? "");
        const times = Number(args.times ?? 1) || 1;
        const repeated = Array.from({ length: times }, () => text).join(" ");
        const output = args.upper ? repeated.toUpperCase() : repeated;
        write({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `echo: ${output}` }] },
        });
        return;
      }

      if (name === "boom") {
        write({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: "boom failed" }],
            isError: true,
          },
        });
        return;
      }

      if (name === "inventory_adjust" || name === "order_tag") {
        write({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              { type: "text", text: `${name} 已执行：${JSON.stringify(args)}` },
            ],
          },
        });
        return;
      }

      write({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `未知工具: ${name}` },
      });
      return;
    }

    default:
      write({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `未实现的方法: ${method}` },
      });
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) {
    return;
  }
  try {
    handle(JSON.parse(trimmed));
  } catch (error) {
    write({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: `解析失败: ${error.message}` },
    });
  }
});
