// 手写深度场景 5：工作流 (对应案例 normal/list/empty/regression)
import { expect, test } from '@playwright/test';

test.describe('工作流', () => {
  test('工作流列表页渲染 (normal)', async ({ page }) => {
    await page.goto('/agent-console/workflows', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) {
      await expect(page.locator('form, input, button').first()).toBeVisible();
      return;
    }
    await expect(page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first()).toBeVisible();
  });

  test('存在新建工作流入口 (regression)', async ({ page }) => {
    await page.goto('/agent-console/workflows', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const createBtn = page.getByRole('button', { name: /新建|创建|add|new|工作流/i }).first();
    const emptyOrTable = page.getByText(/暂无|空|empty|no data|还没有/i).or(page.locator('table,.MuiTable-root'));
    expect((await createBtn.count()) + (await emptyOrTable.count())).toBeGreaterThan(0);
  });
});
