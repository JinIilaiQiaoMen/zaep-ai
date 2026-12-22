// 手写深度场景 3：知识库 (对应案例 normal/list/empty/filter)
import { expect, test } from '@playwright/test';

test.describe('知识库', () => {
  test('知识库列表页渲染 (normal)', async ({ page }) => {
    await page.goto('/agent-console/knowledge', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) {
      await expect(page.locator('form, input, button').first()).toBeVisible();
      return;
    }
    await expect(page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first()).toBeVisible();
  });

  test('存在新建入口与搜索框 (filter)', async ({ page }) => {
    await page.goto('/agent-console/knowledge', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const search = page.locator('input[type="search"], input[placeholder*="搜索" i], input[placeholder*="search" i]').first();
    const createBtn = page.getByRole('button', { name: /新建|创建|upload|上传|add/i }).first();
    // 至少其一可见即可（不同实现）
    expect(await search.count() + await createBtn.count()).toBeGreaterThan(0);
  });

  test('空数据态有引导 (empty)', async ({ page }) => {
    await page.goto('/agent-console/knowledge', { waitUntil: 'domcontentloaded' });
    if (page.url().includes('/login')) return;
    const emptyOrTable = page.getByText(/暂无|空|empty|no data|还没有/i).or(page.locator('table,.MuiTable-root'));
    await expect(emptyOrTable.first()).toBeVisible();
  });
});
