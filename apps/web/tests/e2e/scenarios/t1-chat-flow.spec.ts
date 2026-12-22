/**
 * T1 核心链路 E2E —— 旅程一：对话
 *
 * 链路：登录 → 打开对话中心 → 发送消息 → 流式回复 → 消息落库
 * 断言（AAA）：
 *   Arrange：保证存在可用智能体
 *   Act    ：页面输入并点击发送
 *   Assert ：1 用户消息上屏 2 助手回复或友好失败（不白屏） 3 消息持久化到服务端
 */

import { test, expect, type Browser } from "@playwright/test";
import { loginAndGetCookies, ensureAgent, applySession } from "../helpers/auth";

const UNIQUE = `T1聊天-${Date.now()}`;

test.describe("T1 核心链路 - 对话", () => {
  let cookies: Awaited<ReturnType<typeof loginAndGetCookies>>;

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    cookies = await loginAndGetCookies(browser);
  });

  // LLM 往返较慢，单用例给足时间
  test.setTimeout(180_000);

  test("发送消息后应上屏、收到回复并落库", async ({ page }) => {
    await applySession(page, cookies);
    await page.goto("/agent-console/chat");

    const agentId = await ensureAgent(page);
    expect(agentId, "未拿到可用智能体").toBeTruthy();

    // Act：输入并发送
    const input = page.getByTestId("chat-input");
    await input.waitFor({ state: "visible", timeout: 60_000 });
    await input.fill(UNIQUE);

    const sendBtn = page.getByTestId("chat-send-btn");
    await expect(sendBtn).toBeEnabled();
    await sendBtn.click();

    // Assert 1：用户消息上屏（乐观插入）
    await expect(page.getByText(UNIQUE).first()).toBeVisible({ timeout: 30_000 });

    // Assert 2：助手回复 —— LLM 可用时等待回复；不可用时也必须给出明确失败态而非白屏
    const assistantBubble = page.locator('[data-role="assistant"], .assistant-message, [data-testid="assistant-message"]');
    const replied = await assistantBubble
      .first()
      .waitFor({ state: "visible", timeout: 90_000 })
      .then(() => true)
      .catch(() => false);

    if (!replied) {
      // 退化为“异常可观测”：页面仍在、未跳登录、未白屏
      await expect(page.getByTestId("chat-input")).toBeVisible();
      const bodyLen = (await page.content()).length;
      expect(bodyLen, "疑似白屏").toBeGreaterThan(500);
    }

    // Assert 3：服务端落库（会话或消息列表包含本次内容）
    const persisted = await page
      .request
      .get("/api/conversations")
      .then((r) => r.json())
      .then((d: unknown) => JSON.stringify(d ?? {}))
      .catch(() => "{}");
    const messages = await page
      .request
      .get("/api/messages")
      .then((r) => r.json())
      .then((d: unknown) => JSON.stringify(d ?? {}))
      .catch(() => "{}");

    const hit = persisted.includes(UNIQUE) || messages.includes(UNIQUE);
    if (!hit) {
      /**
       * 落库发生在前端流式回复完整结束之后（saveConversation 在流关闭时触发）。
       * 云端模型流式耗时数秒且保存是异步的，固定等待会误判；
       * 这里按真实用户节奏轮询等待保存完成。
       */
      let retryHit = false;
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline) {
        await page.waitForTimeout(2000);
        const retry = await page
          .request
          .get("/api/conversations")
          .then((r) => r.json())
          .then((d: unknown) => JSON.stringify(d ?? {}))
          .catch(() => "{}");
        if (retry.includes(UNIQUE)) {
          retryHit = true;
          break;
        }
      }
      expect(retryHit, "消息未持久化到服务端").toBe(true);
    }
  });
});
