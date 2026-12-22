/**
 * T4 API 契约测试 —— A 组核心路由
 *
 * 覆盖路由：auth / chat / agents / workflows / knowledge-bases
 * 每个路由 4 类用例：
 *   1. 正常路径   —— 合法入参 + 有效鉴权 → 2xx 且 success
 *   2. 参数缺失   —— 缺少必填字段 → 400
 *   3. 未鉴权     —— 不带会话 → 401
 *   4. 异常健壮性 —— 非法负载/不存在资源 → 非 5xx，且响应不泄漏堆栈
 *
 * 约定：
 * - chat 用例不触发真实 LLM 调用（用无效 agentId 走异常分支），保证快速稳定。
 * - agents / knowledge-bases 列表实测约 11s（已知慢），故标记 slow。
 */

import { test, expect, request as playwrightRequest, type APIRequestContext } from "@playwright/test";
import { loadCredentials } from "../helpers/auth";

const NO_STACK = /at\s+[\w$.\[\]]+\s\(.*:\d+:\d+\)|node_modules|\.next\\|webpack|drizzle/i;

test.describe("T4 API 契约 - A 组", () => {
  let api: APIRequestContext;
  let anon: APIRequestContext;

  test.beforeAll(async ({ baseURL }) => {
    anon = await playwrightRequest.newContext({ baseURL });
    api = await playwrightRequest.newContext({ baseURL });

    const cred = loadCredentials();
    if (!cred) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");

    // 登录一次，cookie 由 context 自动持有。
    // 登录接口有限流（429），失败时退避重试而不是直接判失败。
    let status = 0;
    for (let i = 0; i < 4; i++) {
      const r = await api.post("/api/auth", {
        data: { action: "login", email: cred.email, password: cred.password },
      });
      status = r.status();
      if (status < 300) break;
      await new Promise((res) => setTimeout(res, 3000));
    }
    expect(status, `测试账号登录失败（HTTP ${status}）`).toBeLessThan(300);
  });

  test.afterAll(async () => {
    await api?.dispose();
    await anon?.dispose();
  });

  // ---------------------------------------------------------------- auth
  test.describe("/api/auth", () => {
    test("正常：正确凭据登录返回 200 且 success", async ({ baseURL }) => {
      const cred = loadCredentials()!;
      // 一次性匿名 context：避免登录 cookie 污染共享的 anon（未鉴权）context
      const fresh = await playwrightRequest.newContext({ baseURL });
      try {
        const r = await fresh.post("/api/auth", {
          data: { action: "login", email: cred.email, password: cred.password },
        });
        expect(r.status()).toBe(200);
        const body = await r.json();
        expect(body.success).toBe(true);
      } finally {
        await fresh.dispose();
      }
    });

    test("参数缺失：缺少 email/password 返回 400", async () => {
      const r = await anon.post("/api/auth", { data: { action: "login" } });
      expect(r.status()).toBe(400);
      const body = await r.json();
      expect(body.success).toBe(false);
    });

    test("鉴权：错误密码返回 401/400", async () => {
      const cred = loadCredentials()!;
      const r = await anon.post("/api/auth", {
        data: { action: "login", email: cred.email, password: "wrong-password-__" },
      });
      expect([401, 400]).toContain(r.status());
    });

    test("异常：非法 JSON 不返回 5xx 且不泄漏堆栈", async () => {
      const r = await anon.fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        data: "{ not-json",
      });
      // 契约观察：当前实现对此宽容（返回 200），此处只卡“不能 5xx + 不泄漏堆栈”
      expect(r.status(), "非法 JSON 不应导致服务端错误").toBeLessThan(500);
      const text = await r.text();
      expect(text, "响应泄漏了堆栈信息").not.toMatch(NO_STACK);
    });
  });

  // ------------------------------------------- 统一契约：资源型路由
  const RESOURCES = [
    { name: "agents", path: "/api/agents", slow: true },
    { name: "workflows", path: "/api/workflows", slow: false },
    { name: "knowledge-bases", path: "/api/knowledge-bases", slow: true },
  ];

  for (const res of RESOURCES) {
    test.describe(res.path, () => {
      // 已知慢接口（实测约 11s），给足超时
      if (res.slow) test.slow();

      test("正常：带鉴权 GET 列表返回 200 且 success", async () => {
        const r = await api.get(res.path);
        expect(r.status(), `${res.path} 列表应可访问`).toBe(200);
        const body = await r.json();
        expect(body.success).toBe(true);
      });

      test("参数缺失：POST 空负载返回 400", async () => {
        const r = await api.post(res.path, { data: {} });
        expect(r.status(), `${res.path} 缺参应返回 400`).toBe(400);
        const body = await r.json();
        // 错误响应格式在不同路由不完全一致：有 success:false 或 error 字段即可
        expect(body.success === false || !!body.error, "应返回明确错误").toBeTruthy();
      });

      test("鉴权：不带会话返回 401", async () => {
        const r = await anon.get(res.path);
        expect(r.status(), `${res.path} 未鉴权应返回 401`).toBe(401);
      });

      test("异常：不存在的资源返回 404/405 且不泄漏堆栈", async () => {
        const r = await api.get(`${res.path}/__not_exist_id__`);
        // 部分资源未提供单条 GET（返回 405），两者都属合理契约
        expect([404, 405], `${res.path}/[不存在的id] 应返回 404 或 405`).toContain(r.status());
        const text = await r.text();
        expect(text, "响应泄漏了堆栈信息").not.toMatch(NO_STACK);
      });
    });
  }

  // ---------------------------------------------------------------- chat
  test.describe("/api/chat", () => {
    test("鉴权：不带会话返回 401", async () => {
      const r = await anon.post("/api/chat", { data: { agentId: "x", message: "hi" } });
      expect(r.status()).toBe(401);
    });

    test("参数缺失：缺少 agentId/message 返回 400", async () => {
      const r = await api.post("/api/chat", { data: {} });
      expect(r.status()).toBe(400);
      const body = await r.json();
      expect(body.success === false || !!body.error, "应返回明确错误").toBeTruthy();
    });

    test("异常：不存在的 agentId 返回 4xx（不触发 LLM）", async () => {
      const r = await api.post("/api/chat", {
        data: { agentId: "__not_exist_agent__", message: "hi" },
      });
      expect(r.status()).toBeGreaterThanOrEqual(400);
      expect(r.status()).toBeLessThan(500);
    });

    // 已修复：/api/chat 此前把业务校验错误一律吞成 500。
    // 修复后非法 JSON 返回 400，这里守护该契约（回归保护）。
    test("异常：非法 JSON 应返回 400（不得吞成 500）", async () => {
      const r = await api.fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        data: "{{broken",
      });
      expect(r.status(), "非法 JSON 应返回 400 而非 500").toBe(400);
    });
  });

  // ------------------------------------------------------ 权限分支（RBAC）
  // 背景：这 7 个端点此前在页面上持续报 403，一度被当成故障。
  // 实测是 RBAC 正常拦截——测试账号 role=user 仅具备
  // agents / tasks / knowledge / conversations 相关权限。
  // 这里把它们固化成契约：无权限必须 403，不能是 500，更不能静默返回成功。
  const FORBIDDEN_ENDPOINTS = [
    "/api/publish/config",
    "/api/publish/content",
    "/api/publish/authorizations",
    "/api/marketing/cross-border",
    "/api/enterprise/organization",
    "/api/crawler",
    "/api/extract/stats",
  ];

  test.describe("权限控制（RBAC）：无权限端点应返回 403", () => {
    for (const ep of FORBIDDEN_ENDPOINTS) {
      test(`${ep} 无权限返回 403`, async () => {
        const r = await api.get(ep);
        expect(r.status(), `${ep} 应返回 403（权限不足）`).toBe(403);
        const body = await r.json();
        expect(body.success).toBe(false);
        expect(JSON.stringify(body), "应给出明确的权限不足提示").toContain("权限不足");
      });
    }
  });
});
