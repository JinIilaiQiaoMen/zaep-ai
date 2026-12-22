// ZAEP 功能测试 — 数据驱动冒烟运行器
// 遍历 catalog 中的页面路由，断言可加载、无未捕获异常、无致命 console 错误。
// 代表「加载态 / 回归」两类自动化案例。

import { expect, test } from '@playwright/test';
import { CATALOG } from './catalog';

const pageRoutes = CATALOG.filter((e) => e.type !== 'api');

test.describe('功能路由冒烟 (数据驱动)', () => {
  for (const entry of pageRoutes) {
    test(`[${entry.domain}] ${entry.title} (${entry.route}) 可正常加载`, async ({ page }) => {
      const fatalErrors: string[] = [];
      page.on('pageerror', (err) => fatalErrors.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          // 忽略资源 404（如 favicon、可选静态资源）
          if (!/Failed to load resource.*404/.test(text)) fatalErrors.push(`console: ${text}`);
        }
      });

      const resp = await page.goto(entry.route, { waitUntil: 'domcontentloaded', timeout: 20000 });
      // 允许重定向到登录页（鉴权拦截属于预期行为）
      const status = resp?.status() ?? 0;
      expect([200, 301, 302, 307, 308]).toContain(status);

      // 等待主体渲染
      await page.waitForTimeout(800);

      // 若被重定向到登录页，断言登录页渲染
      if (page.url().includes('/login') || page.url().includes('/auth')) {
        await expect(page.locator('form, input, button').first()).toBeVisible();
      } else {
        // 非登录页：断言有可见内容（标题/主区域）
        const hasContent = await page.locator('h1, h2, main, [role="main"], .MuiContainer-root, header').first().count();
        expect(hasContent).toBeGreaterThan(0);
      }

      // 无未捕获异常
      expect(fatalErrors, fatalErrors.join('\n')).toHaveLength(0);
    });
  }
});
