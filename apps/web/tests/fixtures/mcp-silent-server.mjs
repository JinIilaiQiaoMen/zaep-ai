// 测试用 MCP 服务：仅响应 initialize，其余请求一律忽略，用于验证客户端超时

import readline from "node:readline";

function write(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) {
    return;
  }
  let request;
  try {
    request = JSON.parse(trimmed);
  } catch {
    return;
  }
  if (request.method === "initialize") {
    write({
      jsonrpc: "2.0",
      id: request.id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        serverInfo: { name: "silent-server", version: "1.0.0" },
      },
    });
  }
  // 其余方法不响应，模拟服务卡死
});