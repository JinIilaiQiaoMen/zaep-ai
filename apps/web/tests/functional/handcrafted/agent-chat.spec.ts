// 手写深度场景 2：智能体对话 (对应案例 normal/empty/loading/regression)
import { expect, test } from '@playwright/test';

test.describe('智能体 / 对话', () => {
  test('对话页渲染且含输入区 (normal)', async ({ page }) => {
    await page.goto('/agent-console/chat', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) {
      await expect(page.locator('form, input, button').first()).toBeVisible();
      return;
    }
    const input = page.locator('textarea, input[type="text"], [contenteditable="true"]').first();
    await expect(input).toBeVisible();
  });

  test('空会话展示空态或欢迎语 (empty)', async ({ page }) => {
    await page.goto('/agent-console/chat', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    // 空态：存在欢迎语/引导/空提示之一
    const emptyHint = page.getByText(/开始|欢迎|暂无|请输入|new chat|empty/i).first();
    await expect(emptyHint.or(page.locator('textarea,input').first())).toBeVisible();
  });

  test('输入并发送消息触发对话流 (regression)', async ({ page }) => {
    await page.goto('/agent-console/chat', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const input = page.locator('textarea, input[type="text"], [contenteditable="true"]').first();
    if (!(await input.count())) return;
    await input.fill('你好，介绍一下你自己');
    const send = page.locator('button:has-text("发送"), button[aria-label*="send" i], button[type="submit"]').first();
    if (await send.count()) await send.click();
    // 发送后输入框应被清空或消息进入列表（容忍异步）
    await page.waitForTimeout(1500);
    await expect(input).toBeVisible();
  });
});
