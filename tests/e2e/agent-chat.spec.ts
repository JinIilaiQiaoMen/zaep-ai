/**
 * E2E 测试：智能体对话
 */

import { test, expect } from "@playwright/test";

test.describe("智能体对话", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("可以进入对话页面", async ({ page }) => {
    await page.goto("/agent-console");
    await expect(page.getByText(/对话|Chat/)).toBeVisible();
  });

  test("显示消息输入框", async ({ page }) => {
    await page.goto("/agent-console");
    await expect(page.locator("textarea")).toBeVisible();
  });

  test("可以输入消息", async ({ page }) => {
    await page.goto("/agent-console");
    const textarea = page.locator("textarea");
    await textarea.fill("你好");
    await expect(textarea).toHaveValue("你好");
  });

  test("技能面板可以打开", async ({ page }) => {
    await page.goto("/agent-console");
    const skillButton = page.getByText(/技能|Skill/);
    if (await skillButton.isVisible()) {
      await skillButton.click();
      await expect(page.getByText(/产品构思|ideation/)).toBeVisible();
    }
  });
});
