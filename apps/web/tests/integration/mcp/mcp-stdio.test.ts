// @vitest-environment node
import { describe, it, expect, afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { McpClient } from "@/lib/mcp/McpClient";
import { McpManager, setupMcpTools } from "@/lib/mcp/McpManager";
import { approveApproval, executeApproval } from "@/lib/mcp/gateway";
import { clearApprovalStore, listApprovals } from "@/lib/mcp/approval-store";
import { clearIdempotencyStore } from "@/lib/mcp/idempotency";
import { ToolRegistry } from "@/lib/agent-collab/ToolRegistry";
import type { McpServerConfig } from "@/lib/mcp/types";
import { runPostgresMigrations } from "../../../src/lib/db/postgres-migrations";

// 必须在静态 import 链加载 @/lib/db/connection 之前注入测试库连接串，
// 否则共享连接池会以默认 DATABASE_URL（localhost）创建并连接失败。
vi.hoisted(() => {
  if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  }
});

const ECHO_SERVER = fileURLToPath(
  new URL("../../fixtures/mcp-echo-server.mjs", import.meta.url)
);
const SILENT_SERVER = fileURLToPath(
  new URL("../../fixtures/mcp-silent-server.mjs", import.meta.url)
);

const managers: McpManager[] = [];
const clients: McpClient[] = [];

function echoConfig(overrides: Partial<McpServerConfig> = {}): McpServerConfig {
  return {
    name: "echo-server",
    transport: "stdio",
    command: process.execPath,
    args: [ECHO_SERVER],
    timeoutMs: 10000,
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close().catch(() => undefined)));
  await Promise.all(managers.splice(0).map((manager) => manager.closeAll().catch(() => undefined)));
});

describe("McpClient（stdio 端到端）", () => {
  it("优先走 server/discover 完成协议协商", async () => {
    const client = new McpClient(echoConfig());
    clients.push(client);

    await client.connect();

    expect(client.getProtocolMode()).toBe("discover");
    expect(client.getProtocolVersion()).toBe("2026-07-28");
    expect(client.getServerInfo()).toMatchObject({ name: "echo-server", version: "2.0.0" });
  });

  it("对端不支持 discover 时回退 initialize 旧协议", async () => {
    const client = new McpClient(
      echoConfig({ name: "legacy", args: [ECHO_SERVER, "--legacy-only"] })
    );
    clients.push(client);

    await client.connect();

    expect(client.getProtocolMode()).toBe("initialize");
    expect(client.getServerInfo()).toMatchObject({ name: "echo-server", version: "1.0.0" });
  });

  it("protocolMode=discover 时对端不支持则连接失败", async () => {
    const client = new McpClient(
      echoConfig({
        name: "legacy-strict",
        args: [ECHO_SERVER, "--legacy-only"],
        protocolMode: "discover",
      })
    );
    clients.push(client);

    await expect(client.connect()).rejects.toThrow(/server\/discover/);
  });

  it("枚举服务端工具", async () => {
    const client = new McpClient(echoConfig());
    clients.push(client);
    await client.connect();

    const tools = await client.listTools();

    expect(tools.map((tool) => tool.name)).toEqual([
      "echo",
      "boom",
      "inventory_adjust",
      "order_tag",
    ]);
    expect(tools[0].inputSchema?.required).toEqual(["message"]);
  });

  it("allowedTools 白名单只暴露指定工具", async () => {
    const client = new McpClient(echoConfig({ allowedTools: ["echo"] }));
    clients.push(client);
    await client.connect();

    const tools = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["echo"]);
  });

  it("调用工具并返回内容块", async () => {
    const client = new McpClient(echoConfig());
    clients.push(client);
    await client.connect();

    const result = await client.callTool("echo", { message: "hello", upper: true });

    expect(result.isError).toBeFalsy();
    expect(result.content?.[0]).toMatchObject({ type: "text", text: "echo: HELLO" });
  });

  it("服务端返回 JSON-RPC error 时抛出协议错误", async () => {
    const client = new McpClient(echoConfig());
    clients.push(client);
    await client.connect();

    await expect(client.callTool("missing-tool", {})).rejects.toThrow(/未知工具/);
  });

  it("服务端不响应时协议协商请求超时", async () => {
    const client = new McpClient(
      echoConfig({ name: "silent", args: [SILENT_SERVER], timeoutMs: 500 })
    );
    clients.push(client);

    // 新协议下 connect 即发起 server/discover 请求，服务端静默则协商超时
    await expect(client.connect()).rejects.toThrow(/超时/);
  });

  it("未连接时调用工具直接报错", async () => {
    const client = new McpClient(echoConfig());
    clients.push(client);

    await expect(client.callTool("echo", {})).rejects.toThrow(/尚未连接/);
  });
});

describe("McpManager 与 ToolRegistry 集成", () => {
  it("连接服务、适配工具并注册进注册表后可真实调用", async () => {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });

    const manager = await setupMcpTools(registry, { servers: [echoConfig()] });
    expect(manager).not.toBeNull();
    managers.push(manager!);

    // 工具已按命名空间注册
    const tool = registry.get("mcp_echo_server_echo");
    expect(tool).toBeDefined();
    expect(tool!.description).toBe("回显输入文本");

    // 通过注册表真实调用 MCP 工具
    const result = await registry.call("mcp_echo_server_echo", { message: "hi", times: 2 });
    expect(result).toMatchObject({ success: true, content: "echo: hi hi" });

    // 状态可观测
    const statuses = manager!.getStatuses();
    expect(statuses).toHaveLength(1);
    expect(statuses[0]).toMatchObject({
      name: "echo-server",
      transport: "stdio",
      connected: true,
      toolCount: 4,
      protocolMode: "discover",
      protocolVersion: "2026-07-28",
    });
    expect(statuses[0].toolNames).toContain("mcp_echo_server_echo");
  });

  it("单个服务连接失败不影响整体，并记录错误状态", async () => {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });
    const brokenConfig: McpServerConfig = {
      name: "broken",
      transport: "stdio",
      command: "this-command-does-not-exist-zaep",
      timeoutMs: 3000,
    };

    const manager = await setupMcpTools(registry, {
      servers: [brokenConfig, echoConfig()],
    });
    managers.push(manager!);

    const statuses = manager!.getStatuses();
    const broken = statuses.find((status) => status.name === "broken");
    const healthy = statuses.find((status) => status.name === "echo-server");

    expect(broken?.connected).toBe(false);
    expect(broken?.error).toBeTruthy();
    expect(healthy?.connected).toBe(true);
    // 健康服务的工具仍被注册
    expect(registry.get("mcp_echo_server_echo")).toBeDefined();
  });

  it("未配置任何服务时返回 null 且不注册工具", async () => {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });
    const before = registry.getAll().length;

    const manager = await setupMcpTools(registry, { servers: [] });

    expect(manager).toBeNull();
    expect(registry.getAll().length).toBe(before);
  });

  it("跳过 enabled: false 的服务", async () => {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });
    const manager = await setupMcpTools(registry, {
      servers: [echoConfig({ enabled: false })],
    });

    expect(manager).toBeNull();
    expect(registry.get("mcp_echo_server_echo")).toBeUndefined();
  });

  it("工具名冲突时跳过注册且不覆盖已有工具", async () => {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });
    const existing = {
      name: "mcp_echo_server_echo",
      description: "占位工具",
      type: "custom" as const,
      parameters: {},
      execute: async () => ({ success: true, from: "existing" }),
    };
    registry.register(existing);

    const manager = await setupMcpTools(registry, { servers: [echoConfig()] });
    managers.push(manager!);

    expect(registry.get("mcp_echo_server_echo")!.description).toBe("占位工具");
  });
});

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres("写工具审批门控与幂等（端到端）", () => {
  let dataDir: string;
  let originalCwd: string;
  let migrationPool: Pool;

  beforeAll(async () => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "zaep-mcp-"));
    originalCwd = fs.realpathSync(process.cwd());
    process.env.ZAEP_DATA_DIR = dataDir;
    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await runPostgresMigrations({ pool: migrationPool });
    // 审计日志等旁路文件写到临时目录，避免污染真实 apps/web/data
    process.chdir(dataDir);
  });

  beforeEach(async () => {
    await clearApprovalStore();
    await clearIdempotencyStore();
    process.env.ZAEP_MCP_WRITE_ENABLED = "true";
  });

  afterEach(() => {
    delete process.env.ZAEP_MCP_WRITE_ENABLED;
  });

  afterAll(async () => {
    process.chdir(originalCwd);
    try {
      const client = await import("@/lib/db-client");
      await client.closeDb();
    } catch {
      // 忽略：部分用例未触发连接
    }
    await migrationPool.end();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  async function setupRegistry() {
    const registry = new ToolRegistry({ baseUrl: "http://localhost:3000" });
    const manager = await setupMcpTools(registry, { servers: [echoConfig()] });
    managers.push(manager!);
    return { registry, manager: manager! };
  }

  it("写工具调用不直接执行，而是生成待审批动作", async () => {
    const { registry } = await setupRegistry();

    const result = await registry.call("mcp_echo_server_inventory_adjust", {
      sku: "SKU-1",
      quantity: -3,
    });

    expect(result.success).toBe(true);
    expect(result.requiresApproval).toBe(true);
    expect(result.approvalId).toBeTruthy();
    expect(result.risk).toBe("high");

    const pending = await listApprovals({ status: "pending" });
    expect(pending).toHaveLength(1);
    expect(pending[0].tool).toBe("inventory_adjust");
  });

  it("无注解写工具靠关键词兜底判定为需审批", async () => {
    const { registry } = await setupRegistry();

    const result = await registry.call("mcp_echo_server_order_tag", { orderId: "O-1" });
    expect(result.requiresApproval).toBe(true);
    expect(result.approvalId).toBeTruthy();
  });

  it("写开关关闭时阻止调用且不生成审批单", async () => {
    process.env.ZAEP_MCP_WRITE_ENABLED = "false";
    const { registry } = await setupRegistry();

    const result = await registry.call("mcp_echo_server_inventory_adjust", {
      sku: "SKU-1",
      quantity: 1,
    });

    expect(result.success).toBe(false);
    expect(result.requiresApproval).toBe(true);
    expect(await listApprovals({ status: "pending" })).toHaveLength(0);
  });

  it("审批通过后执行写操作，重复执行幂等命中不重复落库", async () => {
    const { registry, manager } = await setupRegistry();

    const submitted = await registry.call("mcp_echo_server_inventory_adjust", {
      sku: "SKU-9",
      quantity: 5,
    });

    const approved = await approveApproval(submitted.approvalId, "tester", "同意");
    expect(approved?.status).toBe("approved");

    const first = await executeApproval({
      approvalId: submitted.approvalId,
      resolveInvoker: (server) => manager.resolveInvoker(server),
    });
    expect(first.ok).toBe(true);
    expect(first.status).toBe("executed");
    expect(first.result?.content).toContain("inventory_adjust 已执行");

    // 幂等键相同 → 第二次直接回放首次结果
    const replay = await executeApproval({
      approvalId: submitted.approvalId,
      resolveInvoker: (server) => manager.resolveInvoker(server),
    });
    expect(replay.ok).toBe(true);
    expect(replay.message).toMatch(/幂等/);
  });

  it("未审批的写动作拒绝执行", async () => {
    const { registry, manager } = await setupRegistry();

    const submitted = await registry.call("mcp_echo_server_inventory_adjust", {
      sku: "SKU-2",
      quantity: 1,
    });

    const result = await executeApproval({
      approvalId: submitted.approvalId,
      resolveInvoker: (server) => manager.resolveInvoker(server),
    });
    expect(result.ok).toBe(false);
    expect(result.status).toBe("pending");
  });
});