/**
 * 场景用例：运营人员创建一个新智能体（员工真实操作路径）
 *
 * 操作序列：登录 → 智能体列表 →「创建智能体」→ 填名称/角色/部门 → 提交 → 列表可见 → 刷新后仍在（落库）
 *
 * 修复说明（原用例为什么失败）：
 *   1. 用不存在的账号 `admin@test.com / testpassword123` 做 UI 登录 → 登录失败被踢回 /login；
 *   2. POM 里 `input[name="name"]`、`select[name="role"]` 在真实 DOM 中不存在
 *      （角色/部门是 Radix Select，不是原生 <select>）；
 *   3. `button:has-text("创建")` 会同时匹配「创建智能体」入口按钮，定位歧义。
 * 修正：统一走 applySession 注入会话；页面补上 `agents-form-name` / `agents-form-role` /
 *      `agents-form-department` / `agents-submit` 四个稳定标识；并补一条 L3 持久化断言
 *      （刷新后仍存在 + 接口可查到），避免「201 假成功但只落内存」的情况漏过。
 */

import { test, expect, type Page } from "@playwright/test";
import { getSessionCookies, applySession } from "../helpers/auth";

let cookies: Awaited<ReturnType<typeof getSessionCookies>>;

test.beforeAll(async ({ browser }) => {
  cookies = await getSessionCookies(browser);
});

/** 打开智能体列表页（员工视角：登录后直接进） */
async function openAgents(page: Page): Promise<void> {
  await applySession(page, cookies);
  await page.goto("/agent-console/agents", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByTestId("agents-create-2"),
    "智能体列表页应渲染「创建智能体」入口"
  ).toBeVisible({ timeout: 30_000 });
}

/** 从 Radix Select 里选一项（原生 selectOption 对它无效） */
async function pickFromSelect(page: Page, testId: string, optionText: string): Promise<void> {
  await page.getByTestId(testId).click();
  await page.getByRole("option", { name: optionText, exact: true }).click();
}

test("创建智能体后出现在列表中", async ({ page }) => {
  test.slow();
  await openAgents(page);

  const name = `E2E-运营助手-${Date.now()}`;
  await page.getByTestId("agents-create-2").click();

  await expect(page.getByTestId("agents-form-name")).toBeVisible();
  await page.getByTestId("agents-form-name").fill(name);
  await pickFromSelect(page, "agents-form-role", "运营");
  await pickFromSelect(page, "agents-form-department", "运营部");
  await page.getByTestId("agents-submit").click();

  // L1 呈现：列表里能看到新建的智能体
  await expect(
    page.getByText(name, { exact: false }).first(),
    "创建后列表应出现新智能体"
  ).toBeVisible({ timeout: 20_000 });
});

test("创建的智能体刷新后仍然存在（真正落库）", async ({ page }) => {
  test.slow();
  await openAgents(page);

  const name = `E2E-持久化校验-${Date.now()}`;
  await page.getByTestId("agents-create-2").click();
  await page.getByTestId("agents-form-name").fill(name);
  await pickFromSelect(page, "agents-form-role", "开发工程师");
  await pickFromSelect(page, "agents-form-department", "技术部");
  await page.getByTestId("agents-submit").click();

  await expect(page.getByText(name, { exact: false }).first()).toBeVisible({ timeout: 20_000 });

  // L3 持久化：重新加载页面，数据必须还在（而不是只写在内存里）
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText(name, { exact: false }).first()).toBeVisible({ timeout: 20_000 });

  // 接口侧同样要能查到
  const resp = await page.request.get("/api/agents");
  expect(resp.ok(), "GET /api/agents 应返回 2xx").toBeTruthy();
  const body = await resp.json().catch(() => null);
  const items: Array<{ name?: string }> =
    body?.data?.agents ?? body?.agents ?? (Array.isArray(body?.data) ? body.data : []);
  expect(
    items.some((a: { name?: string }) => a?.name === name),
    `新建的智能体「${name}」应能通过 /api/agents 查到（当前 ${items.length} 条）`
  ).toBeTruthy();
});
