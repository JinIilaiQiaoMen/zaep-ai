import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';

test('chat with agent', async ({ page }) => {
  const loginPage = new LoginPage(page);
  
  await loginPage.goto();
  await loginPage.login('admin@test.com', 'testpassword123');

  await page.goto('/agent-console/chat');
  
  const messageInput = page.locator('textarea[name="message"]');
  await messageInput.fill('你好');
  await page.click('button:has-text("发送")');

  await expect(page.locator('[data-testid="ai-message"]')).toBeVisible({ timeout: 10000 });
});
