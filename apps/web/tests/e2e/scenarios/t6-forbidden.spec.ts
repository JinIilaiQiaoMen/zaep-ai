/**
 * 403（无权限）统一处理 —— 页面不得留白
 *
 * 背景：RBAC 生效后无权限接口返回 403，但页面处理不一致：
 *   - 部分页面 `if (response.ok) {...}` 没有 else 分支 → 静默跳过，页面空白
 *   - 部分页面出错不解除 loading → 永远转圈，看起来像白屏
 *
 * 本用例用路由 mock 制造 403（不依赖真实账号权限），断言：
 *   1. 页面渲染出「无权限」状态（data-testid=no-permission）
 *   2. 全局提示条出现（data-testid=forbidden-guard）
 *   3. 明确给出文案，而不是空白页 / 无限 loading
 */

import { test, expect, type Page } from "@playwright/test";
import { loadCredentials, getSessionCookies, applySession } from "../helpers/auth";

interface Case {
  name: string;
  path: string;
  api: string;
}

const CASES: Case[] = [
  { name: "全渠道发布", path: "/marketing/publish", api: "**/api/publish/**" },
  { name: "跨境内容", path: "/marketing/cross-border", api: "**/api/marketing/cross-border**" },
  { name: "组织管理", path: "/enterprise/organization", api: "**/api/enterprise/organization**" },
  { name: "数据采集中心", path: "/data/crawler", api: "**/api/crawler" },
  { name: "内容提取", path: "/data/extract", api: "**/api/extract**" },
];

let cookies: Awaited<ReturnType<typeof getSessionCookies>>;

test.beforeAll(async ({ browser }) => {
  if (!loadCredentials()) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");
  cookies = await getSessionCookies(browser);
});

async function visitWithForbidden(page: Page, c: Case) {
  // 把该页面的主接口改成 403，模拟 RBAC 拒绝
  await page.route(c.api, async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        error: "权限不足，无法访问该资源",
        code: "FORBIDDEN",
        required: "test:denied",
      }),
    });
  });

  await applySession(page, cookies);
  await page.goto(c.path, { waitUntil: "domcontentloaded" });
}

for (const c of CASES) {
  test(`${c.name}：接口 403 时给出「无权限」提示而不是空白页`, async ({ page }) => {
    test.slow();
    await visitWithForbidden(page, c);

    await expect(
      page.getByTestId("no-permission"),
      `${c.name} 应渲染无权限状态`
    ).toBeVisible({ timeout: 30_000 });

    await expect(
      page.getByTestId("forbidden-guard"),
      "全局 403 提示条应出现"
    ).toBeVisible();

    // 文案必须明确告诉用户是「没权限」，而不是笼统的加载失败/空白
    await expect(
      page.getByText("当前账号没有访问该资源的权限，请联系管理员开通后再试。")
    ).toBeVisible();
    // 并展示被拒绝的具体资源
    await expect(page.getByText("test:denied").first()).toBeVisible();
  });
}

test("403 提示条可关闭，关闭后不再遮挡页面", async ({ page }) => {
  test.slow();
  await visitWithForbidden(page, CASES[3]);

  await expect(page.getByTestId("forbidden-guard")).toBeVisible();
  await page.getByTestId("forbidden-guard-close").first().click();
  await expect(page.getByTestId("forbidden-guard")).toBeHidden();

  // 页面级无权限状态仍然存在（不因关掉提示条就退回空白）
  await expect(page.getByTestId("no-permission")).toBeVisible();
});

test("403 时页面不会一直停留在 loading", async ({ page }) => {
  test.slow();
  await visitWithForbidden(page, CASES[1]);

  // 若 403 后未解除 loading，页面上会一直显示「加载中」而不是无权限
  await expect(page.getByTestId("no-permission")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("加载中...")).toHaveCount(0);
});
