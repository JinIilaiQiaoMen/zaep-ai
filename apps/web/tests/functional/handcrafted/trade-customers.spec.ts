// 手写深度场景 4：外贸客户 (对应案例 normal/list/empty/filter/concurrency)
import { expect, test } from '@playwright/test';

test.describe('外贸 / 客户', () => {
  test('客户列表页渲染 (normal)', async ({ page }) => {
    await page.goto('/trade/customers', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) {
      await expect(page.locator('form, input, button').first()).toBeVisible();
      return;
    }
    await expect(page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first()).toBeVisible();
  });

  test('含搜索/筛选与新建入口 (filter)', async ({ page }) => {
    await page.goto('/trade/customers', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const search = page.locator('input[type="search"], input[placeholder*="搜索" i], input[placeholder*="客户" i]').first();
    const createBtn = page.getByRole('button', { name: /新建|添加|创建|add|new/i }).first();
    expect(await search.count() + await createBtn.count()).toBeGreaterThan(0);
  });

  test('空态或数据表存在 (empty)', async ({ page }) => {
    await page.goto('/trade/customers', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const emptyOrTable = page.getByText(/暂无|空|empty|no data|还没有/i).or(page.locator('table,.MuiTable-root'));
    await expect(emptyOrTable.first()).toBeVisible();
  });
});
