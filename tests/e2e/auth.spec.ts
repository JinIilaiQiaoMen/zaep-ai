/**
 * E2E 测试：登录和认证
 */

import { test, expect } from "@playwright/test";

test.describe("认证功能", () => {
  test("首页加载成功", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/智元AI中台|ZAEP/);
  });

  test("导航栏显示正确", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("nav")).toBeVisible();
  });

  test("可以访问登录页面", async ({ page }) => {
    await page.goto("/auth/signin");
    await expect(page.getByText("登录")).toBeVisible();
  });

  test("显示必要表单字段", async ({ page }) => {
    await page.goto("/auth/signin");
    await expect(page.getByLabel("邮箱")).toBeVisible();
    await expect(page.getByLabel("密码")).toBeVisible();
  });
});
