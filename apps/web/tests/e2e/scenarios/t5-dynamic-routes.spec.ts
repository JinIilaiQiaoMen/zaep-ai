/**
 * 动态路由冒烟 —— /agent-console/knowledge/[id] 下 5 个子页面
 *
 * 覆盖：概览 / documents / retrieval / settings / upload
 *
 * Fixture 策略（不依赖手工预置数据）：
 *   1. 先 GET /api/knowledge-bases 取现成的第一条
 *   2. 列表为空则 POST 创建一条（名字带时间戳，便于识别）
 *   3. afterAll 尝试删除自建的那条，失败也不判失败（避免脏数据阻塞）
 *
 * 断言重点（动态路由最容易出的问题）：
 *   - 页面 200 且无未捕获异常
 *   - 未落到 404 / 错误边界（id 拼错、路由未生成时最典型）
 *   - 真的渲染出了该知识库的数据（页面出现知识库名称），
 *     否则"页面能打开但数据是空的"这类问题会漏过去
 */

import { test, expect, request as playwrightRequest, type APIRequestContext, type Page } from "@playwright/test";
import { loadCredentials, getSessionCookies, applySession } from "../helpers/auth";

const NOISE = /CORS|ERR_PROXY|SSE|EventSource|403|Failed to load resource|net::ERR/i;
const SUB_PAGES = ["", "/documents", "/retrieval", "/settings", "/upload"];

let api: APIRequestContext;
let cred: { email: string; password: string };
let kbId = "";
let kbName = "";
let createdByTest = false;
let cookies: Awaited<ReturnType<typeof getSessionCookies>>;

test.beforeAll(async ({ browser, baseURL }) => {
  const c = loadCredentials();
  if (!c) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");
  cred = c;

  api = await playwrightRequest.newContext({ baseURL });
  const r = await api.post("/api/auth", {
    data: { action: "login", email: cred.email, password: cred.password },
  });
  expect(r.status(), "API 登录应成功").toBeLessThan(300);

  // 1) 复用现成数据
  const list = await api.get("/api/knowledge-bases");
  if (list.ok()) {
    const body = await list.json();
    const rows = body?.data ?? body?.items ?? [];
    if (Array.isArray(rows) && rows.length > 0) {
      kbId = String(rows[0].id ?? rows[0].kbId ?? "");
      kbName = String(rows[0].name ?? "");
    }
  }

  // 2) 没有就造一条
  if (!kbId) {
    kbName = `T5-冒烟-${Date.now()}`;
    const created = await api.post("/api/knowledge-bases", {
      data: { name: kbName, description: "由动态路由冒烟测试自动创建，可安全删除" },
    });
    expect(created.status(), "创建知识库 fixture 应成功").toBeLessThan(300);
    const b = await created.json();
    kbId = String(b?.data?.id ?? b?.id ?? "");
    createdByTest = true;
  }

  expect(kbId, "必须拿到知识库 id 才能测动态路由").toBeTruthy();
  cookies = await getSessionCookies(browser);
});

test.afterAll(async () => {
  // 清理自建 fixture（清理失败不算测试失败）
  if (createdByTest && kbId) {
    try {
      await api?.delete(`/api/knowledge-bases/${kbId}`);
    } catch {
      /* ignore */
    }
  }
  await api?.dispose();
});

async function prepare(page: Page) {
  await page.addInitScript(
    ([email]) => {
      try {
        localStorage.setItem(
          "zaep-cookie-consent",
          JSON.stringify({
            necessary: true,
            analytics: false,
            marketing: false,
            timestamp: new Date().toISOString(),
            version: "1.0.0",
          })
        );
        localStorage.setItem("user", JSON.stringify({ name: "Smoke Tester", email }));
      } catch {}
    },
    [cred.email]
  );
  await applySession(page, cookies);
}

test.describe("动态路由冒烟 - /agent-console/knowledge/[id]", () => {
  test.slow();

  for (const sub of SUB_PAGES) {
    const label = sub || "(概览)";
    test(`${label} 可打开且渲染出知识库数据`, async ({ page, baseURL }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error" && !NOISE.test(m.text())) errors.push(m.text());
      });

      await prepare(page);
      const url = `${baseURL}/agent-console/knowledge/${kbId}${sub}`;
      const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
      expect(resp?.status(), `${url} 应返回 200（不是 404）`).toBe(200);

      // 不能用 networkidle：页面有 SSE 长连接，永远等不到 idle
      await page.waitForTimeout(2500);

      // 未落到错误边界 / 404 文案
      await expect(page.locator("text=/Something went wrong|应用出错|渲染失败|404/i")).toHaveCount(0);
      expect(errors, `${url} 出现页面异常：${errors.slice(0, 2).join(" | ")}`).toHaveLength(0);

      // 真的渲染出了这个知识库（能找到它的名字）
      if (kbName) {
        await expect(
          page.locator(`text=${kbName}`).first(),
          `${url} 应显示知识库名称「${kbName}」，否则说明动态路由没取到数据`
        ).toBeVisible({ timeout: 20000 });
      }
    });
  }

  test("异常：不存在的 id 应走 404/空态而非崩溃", async ({ page, baseURL }) => {
    await prepare(page);
    const resp = await page.goto(`${baseURL}/agent-console/knowledge/__not_exist_kb__`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    // 允许 404（正确）或 200+空态（也合理），但不能 5xx
    expect(resp?.status(), "不存在的 id 不应导致服务端错误").toBeLessThan(500);
    await expect(page.locator("text=/Something went wrong|应用出错/i")).toHaveCount(0);
  });
});
