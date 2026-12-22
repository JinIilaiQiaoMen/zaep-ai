/**
 * E2E：智能体对话页（员工日常操作路径）
 *
 * 真实操作序列：登录 → 进入「智能体对话」→ 选中智能体 → 在输入框提问 → 发送 → 看到对话气泡。
 *
 * 修复说明（原用例为什么失败）：
 *   1. 原用例直接 `page.goto("/agent-console")` 且**不登录** → 被重定向到 /login，页面上根本没有输入框；
 *   2. 断言用裸 `page.locator("textarea")`，而页面在无选中智能体时不渲染输入区；
 *   3. `/agent-console` 是控制台首页，**对话页是 `/agent-console/chat`**。
 * 现在统一走 applySession 注入会话，并用 ChatInput 暴露的 data-testid="chat-input" 定位。
 */

import { test, expect, type Page } from "@playwright/test";
import { getSessionCookies, applySession, ensureAgent } from "./helpers/auth";

let cookies: Awaited<ReturnType<typeof getSessionCookies>>;

test.beforeAll(async ({ browser }) => {
  cookies = await getSessionCookies(browser);
});

/** 进入对话页并等输入区就绪（员工视角：打开就能打字） */
async function openChat(page: Page): Promise<void> {
  await applySession(page, cookies);
  // 保证至少有一个智能体，否则对话页没有可提问对象
  await page.goto("/agent-console/chat", { waitUntil: "domcontentloaded" });
  await ensureAgent(page);
  await expect(
    page.getByTestId("chat-input"),
    "对话页应渲染消息输入框（data-testid=chat-input）"
  ).toBeVisible({ timeout: 30_000 });
}

test.describe("智能体对话", () => {
  test("进入对话页后可以看到消息输入框", async ({ page }) => {
    test.slow();
    await openChat(page);
    await expect(page.getByTestId("chat-send-btn")).toBeVisible();
  });

  test("可以在输入框中输入消息", async ({ page }) => {
    test.slow();
    await openChat(page);
    const input = page.getByTestId("chat-input");
    await input.fill("帮我写一段产品介绍");
    await expect(input).toHaveValue("帮我写一段产品介绍");
  });

  test("发送后消息出现在对话列表中", async ({ page }) => {
    test.slow();
    await openChat(page);

    const text = `E2E-${Date.now()}`;
    await page.getByTestId("chat-input").fill(text);
    await page.getByTestId("chat-send-btn").click();

    // 用户自己的消息必须立刻上屏（这一步不依赖大模型，是纯 UI 断言）
    await expect(
      page.getByTestId("chat-message-user").filter({ hasText: text }),
      "发送后应出现用户消息气泡"
    ).toBeVisible({ timeout: 15_000 });
  });

  test("发送消息后智能体给出回复", async ({ page }) => {
    // 依赖真实模型调用（本地 Ollama / 已配置的在线模型），耗时较长
    test.slow();
    await openChat(page);

    const text = "用一句话介绍你自己";
    await page.getByTestId("chat-input").fill(text);
    await page.getByTestId("chat-send-btn").click();

    await expect(
      page.getByTestId("chat-message-assistant").first(),
      "智能体应在 90s 内返回回复（或明确的失败提示）"
    ).toBeVisible({ timeout: 90_000 });
  });
});
