/**
 * T0 全页面冒烟测试
 *
 * 覆盖：tests/e2e/smoke/routes.json 中全部静态路由（70 个）
 * 验证点：
 *   1. 页面可达（最终 HTTP 状态 < 400）
 *   2. 未被重定向回登录页（鉴权链路正常）
 *   3. 无未捕获的页面异常（pageerror）
 *   4. 无白屏（body 有实际内容）
 *
 * 运行前提：dev 服务器已在 http://localhost:5002 运行
 * 运行方式：pnpm exec playwright test tests/e2e/smoke/all-pages.spec.ts --project=chromium
 */

import { test, expect, type Browser, type Cookie } from "@playwright/test";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { loginViaApi } from "../helpers/auth";

const routes: string[] = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "routes.json"), "utf8")
);

// 读取测试账号：优先 credentials.json（注册生成），回退 .env 管理员
function loadCredentials(): { email: string; password: string } | null {
  const credPath = path.resolve(__dirname, "credentials.json");
  if (fs.existsSync(credPath)) {
    try {
      const cred = JSON.parse(fs.readFileSync(credPath, "utf8"));
      if (cred.email && cred.password) return cred;
    } catch {
      /* ignore */
    }
  }
  const envLocal = dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
  const envDefault = dotenv.config({ path: path.resolve(process.cwd(), ".env") });
  const pw = envLocal.parsed?.DEFAULT_ADMIN_PASSWORD ?? envDefault.parsed?.DEFAULT_ADMIN_PASSWORD;
  return pw ? { email: "admin@zaep.com", password: pw } : null;
}

let authCookies: Cookie[] = [];

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  const cred = loadCredentials();
  test.skip(!cred, "缺少可用测试账号（credentials.json / DEFAULT_ADMIN_PASSWORD）");

  // 原先走 UI 登录：goto /login → 填表 → waitForURL("**/agent-console/**")。
  // 登录页同样挂载了 SSE 长连接，跳转等待经常挂满 60s；
  // 一旦 beforeAll 超时，本文件 70 条冒烟会全部报失败/未运行。
  // 改为 API 登录：实测 ~200ms，不受 SSE 影响。
  authCookies = await loginViaApi(browser);
});

for (const route of routes) {
  test(`冒烟: ${route}`, async ({ page }) => {
    // 注入管理员会话
    if (authCookies.length > 0) {
      await page.context().addCookies(authCookies);
    }

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    const resp = await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60_000 });

    // 1. 可达性
    expect(resp, `${route} 无响应`).not.toBeNull();
    expect(resp!.status(), `${route} 返回 ${resp!.status()}`).toBeLessThan(400);

    // 等待首帧渲染
    await page.waitForLoadState("load", { timeout: 60_000 }).catch(() => {});

    // 2. 不应被踢回登录页
    const finalUrl = page.url();
    expect(
      finalUrl.startsWith("/login") || finalUrl.startsWith("/auth/signin"),
      `${route} 被重定向到登录页: ${finalUrl}`
    ).toBe(false);

    // 3. 非白屏
    const bodyLength = (await page.content()).length;
    expect(bodyLength, `${route} 页面疑似白屏`).toBeGreaterThan(500);

    // 4. 无未捕获异常（仅报告严重错误）
    const fatal = pageErrors.filter(
      (e) => !e.includes("ResizeObserver") && !e.includes("hydrat")
    );
    expect(fatal, `${route} 存在页面异常:\n${fatal.join("\n")}`).toHaveLength(0);
  });
}
