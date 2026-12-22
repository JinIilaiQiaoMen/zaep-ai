// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, beforeAll } from "vitest";
import { Pool } from "pg";
import { runPostgresMigrations } from "../../../src/lib/db/postgres-migrations";

import {
  PROTOCOL_VERSION,
  LEGACY_PROTOCOL_VERSION,
  buildRequestMeta,
  supportsDiscover,
  withRequestMeta,
} from "@/lib/mcp/protocol";
import { classifyTool, isWriteTool } from "@/lib/mcp/tool-policy";
import {
  buildIdempotencyKey,
  clearIdempotencyStore,
  completeIdempotencyKey,
  failIdempotencyKey,
  findIdempotencyRecord,
  reserveIdempotencyKey,
} from "@/lib/mcp/idempotency";
import { TokenBucket, isRetryableError, withRetry } from "@/lib/mcp/reliability";
import { McpProtocolError, McpTransportError } from "@/lib/mcp/errors";

describe("MCP 协议常量与请求元信息", () => {
  it("当前版本为 2026-07-28，并保留旧版常量", () => {
    expect(PROTOCOL_VERSION).toBe("2026-07-28");
    expect(LEGACY_PROTOCOL_VERSION).toBe("2024-11-05");
  });

  it("supportsDiscover 仅在 2026-07-28 及以上返回 true", () => {
    expect(supportsDiscover(undefined)).toBe(true);
    expect(supportsDiscover(PROTOCOL_VERSION)).toBe(true);
    expect(supportsDiscover(LEGACY_PROTOCOL_VERSION)).toBe(false);
  });

  it("withRequestMeta 把协议版本与能力并入 params", () => {
    const merged = withRequestMeta({ name: "echo" }, buildRequestMeta(PROTOCOL_VERSION));
    expect(merged.name).toBe("echo");
    expect(merged._meta).toMatchObject({
      protocolVersion: PROTOCOL_VERSION,
      clientInfo: { name: "zaep-agent-collab" },
    });
  });

  it("withRequestMeta 对非对象 params 降级为携带 _meta 的对象", () => {
    const merged = withRequestMeta(null, buildRequestMeta(PROTOCOL_VERSION));
    expect(merged._meta).toBeDefined();
  });
});

describe("MCP 工具风险策略", () => {
  it("readOnlyHint=true 判定为只读", () => {
    const policy = classifyTool({ name: "order_list", annotations: { readOnlyHint: true } });
    expect(policy.access).toBe("read");
    expect(policy.requiresApproval).toBe(false);
    expect(policy.risk).toBe("low");
  });

  it("destructiveHint=true 判定为高风险写操作", () => {
    const policy = classifyTool({ name: "x", annotations: { destructiveHint: true } });
    expect(policy.access).toBe("write");
    expect(policy.requiresApproval).toBe(true);
    expect(policy.risk).toBe("high");
  });

  it("无注解时按关键词兜底判定写操作", () => {
    expect(isWriteTool({ name: "purchase_create" })).toBe(true);
    expect(isWriteTool({ name: "inventory_adjust" })).toBe(true);
    expect(isWriteTool({ name: "shipment_confirm" })).toBe(true);
    expect(isWriteTool({ name: "order_list" })).toBe(false);
  });

  it("金额类只读工具风险提升为 medium", () => {
    const policy = classifyTool({ name: "finance_statement_get" });
    expect(policy.access).toBe("read");
    expect(policy.risk).toBe("medium");
  });

  it("readOnlyHint 但命中金额字段仍标为 medium", () => {
    const policy = classifyTool({
      name: "erp_finance_statement_get",
      annotations: { readOnlyHint: true },
    });
    expect(policy.access).toBe("read");
    expect(policy.risk).toBe("medium");
  });
});

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres("MCP 幂等去重表（PostgreSQL）", () => {
  let pool: Pool;

  beforeAll(async () => {
    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;
    pool = new Pool({ connectionString, max: 2 });
    await runPostgresMigrations({ pool });
  });

  afterAll(async () => {
    try {
      const client = await import("@/lib/db-client");
      await client.closeDb();
    } catch {
      // 忽略：连接池可能未建立
    }
    await pool.end();
  });

  beforeEach(async () => {
    await clearIdempotencyStore();
  });

  it("参数键序不同但语义相同得到同一幂等键", () => {
    const a = buildIdempotencyKey("erp", "create", { b: 1, a: 2 });
    const b = buildIdempotencyKey("erp", "create", { a: 2, b: 1 });
    expect(a).toBe(b);
  });

  it("首次占用成功，成功后重复提交被拒绝并回放结果", async () => {
    const key = buildIdempotencyKey("erp", "create", { id: 1 });
    expect((await reserveIdempotencyKey(key, { server: "erp", tool: "create" })).reserved).toBe(true);

    await completeIdempotencyKey(key, { success: true, content: "ok" });

    const again = await reserveIdempotencyKey(key, { server: "erp", tool: "create" });
    expect(again.reserved).toBe(false);
    expect(again.existing?.status).toBe("succeeded");
    expect(again.existing?.result).toMatchObject({ content: "ok" });
  });

  it("执行中（pending）的键阻止并发重复提交", async () => {
    const key = buildIdempotencyKey("erp", "create", { id: 2 });
    await reserveIdempotencyKey(key, { server: "erp", tool: "create" });
    const again = await reserveIdempotencyKey(key, { server: "erp", tool: "create" });
    expect(again.reserved).toBe(false);
    expect(again.existing?.status).toBe("pending");
  });

  it("失败后可重新占用（允许重试）", async () => {
    const key = buildIdempotencyKey("erp", "create", { id: 3 });
    await reserveIdempotencyKey(key, { server: "erp", tool: "create" });
    await failIdempotencyKey(key, "网络错误");
    expect((await findIdempotencyRecord(key))?.status).toBe("failed");
    expect((await reserveIdempotencyKey(key, { server: "erp", tool: "create" })).reserved).toBe(true);
  });
});

describe("MCP 可靠性：限流与退避", () => {
  it("未配置限速时不阻塞", async () => {
    const bucket = new TokenBucket(0);
    expect(bucket.limited).toBe(false);
    const started = Date.now();
    await bucket.acquire();
    expect(Date.now() - started).toBeLessThan(50);
  });

  it("令牌桶按速率补充，超额请求需等待", async () => {
    // 每秒 10 个令牌、突发 1 → 第二次必然要等约 100ms
    const bucket = new TokenBucket(10, 1);
    await bucket.acquire();
    const started = Date.now();
    await bucket.acquire();
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
  });

  it("可重试错误识别：限流/超时/连接中断", () => {
    expect(isRetryableError(new McpTransportError("MCP HTTP 请求返回 HTTP 429"))).toBe(true);
    expect(isRetryableError(new McpTransportError("MCP HTTP 请求返回 HTTP 503"))).toBe(true);
    expect(isRetryableError(new McpProtocolError("MCP 请求超时（tools/list, 100ms）"))).toBe(true);
    expect(isRetryableError(new McpTransportError("ECONNRESET"))).toBe(true);
    // 参数类协议错误不应重试
    expect(isRetryableError(new McpProtocolError("MCP 调用失败: 未知工具"))).toBe(false);
  });

  it("withRetry 对可重试错误按次数重试并最终成功", async () => {
    let attempts = 0;
    const result = await withRetry(
      async (attempt) => {
        attempts = attempt;
        if (attempt < 3) throw new McpTransportError("HTTP 503");
        return "ok";
      },
      { maxAttempts: 3, baseDelayMs: 1, maxDelayMs: 2 }
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
  });

  it("withRetry 对不可重试错误立即抛出", async () => {
    let calls = 0;
    await expect(
      withRetry(
        async () => {
          calls += 1;
          throw new McpProtocolError("参数非法");
        },
        { maxAttempts: 3, baseDelayMs: 1 }
      )
    ).rejects.toThrow(/参数非法/);
    expect(calls).toBe(1);
  });
});
