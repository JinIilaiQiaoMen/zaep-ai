/**
 * 场景用例：员工与智能体的一次完整对话
 *
 * 真实操作：登录 → 打开对话页 → 提问 → 发送 → 收到回复。
 *
 * 修复说明（原用例为什么失败）：
 *   1. 用不存在的账号 `admin@test.com / testpassword123` 登录 → 登录失败被踢回 /login；
 *   2. 选择器 `textarea[name="message"]` 在页面上不存在（ChatInput 未声明 name）；
 *   3. `button:has-text("发送")` 不存在——发送是图标按钮（data-testid=chat-send-btn）；
 *   4. `data-testid="ai-message"` 从未在组件里定义过。
 * 修正：走统一会话助手登录；ChatInput 补上 name="message"；断言改用组件真实暴露的
 * chat-input / chat-send-btn / chat-message-user / chat-message-assistant。
 */

import { test, expect, type Page } from "@playwright/test";
import { getSessionCookies, applySession, ensureAgent } from "../helpers/auth";

let cookies: Awaited<ReturnType<typeof getSessionCookies>>;

test.beforeAll(async ({ browser }) => {
  cookies = await getSessionCookies(browser);
});

async function openChat(page: Page): Promise<void> {
  await applySession(page, cookies);
  await page.goto("/agent-console/chat", { waitUntil: "domcontentloaded" });
  await ensureAgent(page);
  await expect(page.getByTestId("chat-input")).toBeVisible({ timeout: 30_000 });
}

test("员工可以向智能体提问并收到回复", async ({ page }) => {
  test.slow();
  await openChat(page);

  const question = "你好，请介绍一下你能做什么";
  const input = page.getByTestId("chat-input");
  await input.fill(question);
  await page.getByTestId("chat-send-btn").click();

  // 用户消息上屏（不依赖模型）
  await expect(
    page.getByTestId("chat-message-user").filter({ hasText: question })
  ).toBeVisible({ timeout: 15_000 });

  // 智能体回复（依赖真实模型，超时放宽）
  await expect(
    page.getByTestId("chat-message-assistant").first()
  ).toBeVisible({ timeout: 90_000 });
});

test("输入框为空时发送按钮不可用", async ({ page }) => {
  test.slow();
  await openChat(page);

  const send = page.getByTestId("chat-send-btn");
  await expect(page.getByTestId("chat-input")).toHaveValue("");
  await expect(send).toBeDisabled();
});
