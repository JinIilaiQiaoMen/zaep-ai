/**
 * T1 核心链路 E2E —— 旅程二：工作流
 *
 * 链路：创建工作流 → 列表可见 → 触发执行 → 执行记录/日志可查 → 清理
 * 说明：UI 执行按钮做首选路径，找不到时回退 API 触发，保证链路可验证。
 */

import { test, expect, type Browser } from "@playwright/test";
import { loginAndGetCookies, createWorkflow, applySession } from "../helpers/auth";

const NAME = `T1工作流-${Date.now()}`;

test.describe("T1 核心链路 - 工作流", () => {
  let cookies: Awaited<ReturnType<typeof loginAndGetCookies>>;

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    cookies = await loginAndGetCookies(browser);
  });

  test.setTimeout(180_000);

  test("创建→执行→可查执行记录", async ({ page }) => {
    await applySession(page, cookies);

    // Arrange：创建工作流
    const created = await createWorkflow(page, NAME);
    const wfId = created?.data?.id ?? created?.id;
    expect(wfId, `创建工作流失败：${JSON.stringify(created).slice(0, 200)}`).toBeTruthy();

    try {
      // Assert 1：工作流管理台（/agent-console/workflow-studio）列表可见
      // 注意：/agent-console/workflows 是「执行记录」页，?stats=true 只返回统计，不含列表
      await page.goto("/agent-console/workflow-studio");
      await expect(page.getByText(NAME).first()).toBeVisible({ timeout: 60_000 });

      // Act：触发执行 —— 优先走 UI（选中工作流 → 点「执行」→ 接受 confirm/alert）
      page.on("dialog", (d) => d.accept().catch(() => {}));
      let executed = false;
      try {
        await page.getByText(NAME).first().click({ timeout: 10_000 });
        await page
          .getByRole("button", { name: /执行|运行/ })
          .first()
          .click({ timeout: 10_000 });
        executed = true;
      } catch {
        executed = false;
      }

      // 兜底：直接打执行接口（UI 需要 selectedWorkflow 状态，容错更强）
      const execResp = await page
        .request
        .post(`/api/workflows/${wfId}/execute`, {
          data: { nodes: JSON.stringify([]), edges: JSON.stringify([]) },
        })
        .catch(() => null);
      const execBody = await execResp?.json().catch(() => null);
      test.info().annotations.push({
        type: "执行方式",
        description: executed ? "UI 点击 + API 兜底" : "仅 API 兜底",
      });
      expect(
        executed || execBody?.success,
        `执行工作流失败：${JSON.stringify(execBody).slice(0, 200)}`
      ).toBeTruthy();

      // Assert 2：执行记录可查（轮询，容忍异步落库）
      let found = false;
      for (let i = 0; i < 10 && !found; i++) {
        const raw = await page
          .request
          .get(`/api/workflow-executions?workflowId=${wfId}`)
          .then((r) => r.json())
          .then((d: unknown) => JSON.stringify(d ?? {}))
          .catch(() => "{}");
        if (raw.includes(String(wfId)) && /"(status|executionId|id)"\s*:/.test(raw)) found = true;
        if (!found) await page.waitForTimeout(2000);
      }
      expect(found, "未查询到工作流执行记录").toBe(true);
    } finally {
      // 清理，避免污染数据
      await page.request.delete(`/api/workflows/${wfId}`).catch(() => {});
    }
  });
});
