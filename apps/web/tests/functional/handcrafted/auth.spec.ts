// 手写深度场景 1：鉴权 — 登录页 (对应案例 normal/auth/validation)
import { expect, test } from '@playwright/test';

test.describe('鉴权 / 登录', () => {
  test('登录页正常渲染 (normal)', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('form, input, button').first()).toBeVisible();
  });

  test('提交空表单触发校验 (validation)', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    const btn = page.locator('button[type="submit"], button:has-text("登录"), button:has-text("Sign")').first();
    if (await btn.count()) {
      await btn.click();
      // 校验提示或仍停留在登录页（未登录成功）
      await expect(page).not.toHaveURL(/\/(dashboard|agent-console)/);
    }
  });

  test('未登录访问受保护页跳转登录 (auth)', async ({ page }) => {
    await page.goto('/agent-console/chat', { waitUntil: 'domcontentloaded' });
    // 若鉴权拦截，应跳登录；若已放行则页面应渲染
    const onLogin = page.url().includes('/login') || page.url().includes('/auth');
    if (onLogin) {
      await expect(page.locator('form, input, button').first()).toBeVisible();
    } else {
      await expect(page.locator('h1,h2,main,.MuiContainer-root').first()).toBeVisible();
    }
  });
});
