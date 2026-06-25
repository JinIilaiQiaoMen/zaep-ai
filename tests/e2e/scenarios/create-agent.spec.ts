import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { AgentConsole } from '../pages/AgentConsole';

test('create agent successfully', async ({ page }) => {
  const loginPage = new LoginPage(page);
  const agentConsole = new AgentConsole(page);

  await loginPage.goto();
  await loginPage.login('admin@test.com', 'testpassword123');

  await agentConsole.goto();
  await agentConsole.createAgent('测试智能体', 'developer');

  await expect(page.locator('text=测试智能体')).toBeVisible();
});
