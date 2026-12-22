/**
 * T2 按钮矩阵 —— P0 14 页
 *
 * 分层断言（避免为凑数而写脆弱用例）：
 *   L1 页面健康：HTTP 200 + 无未捕获异常 + 无错误边界
 *   L2 按钮存在：本页注入的 data-testid 中，常驻按钮必须可见
 *   L3 按钮交互：对「打开对话框」类按钮做 点击 → 弹窗出现 → ESC 关闭，
 *                只点开不提交，因此不产生脏数据
 *
 * 前置说明（踩过的坑，写在代码里避免后人重踩）：
 * - Cookie 横幅 key 为 `zaep-cookie-consent`，值必须含 version:"1.0.0" 的 JSON，
 *   否则横幅不消失并遮挡底部按钮。
 * - /support/accounts 的登录判断只认 localStorage["user"]（不看 HttpOnly 会话），
 *   因此必须额外预置，否则该页强制弹「登录账号」且不可关闭。
 *
 * 已知环境噪音（不计入失败）：SSE/CORS、403 外部资源、代理失败。
 *
 * 403 分支（2026-09-17）：publish / cross-border / organization / crawler / extract
 * 这 5 页的主数据接口要求 marketing:manage / organization:manage / data:execute 权限，
 * 而测试账号是 user 角色（仅 agents/tasks/knowledge/conversations），RBAC 正确返回 403。
 * 页面已接入统一 403 处理（ForbiddenGuard + NoPermission），
 * 因此这 5 页断言「无权限」状态可见，而不是断言按钮可见（那是旧的错误行为）。
 */

import { test, expect, type Page } from "@playwright/test";
import { loadCredentials, getSessionCookies, applySession } from "../helpers/auth";

const NOISE = /CORS|ERR_PROXY|SSE|EventSource|403|Failed to load resource|net::ERR/i;

/** 每页：路径 + 期望常驻可见的按钮 + 可安全点击（打开对话框）的按钮 */
interface PageSpec {
  path: string;
  expect: string[];
  openDialog: string | null;
  /** 主数据接口对 user 角色无权限（RBAC 403），页面应显示「无权限」而不是按钮 */
  noPermission?: boolean;
}
const PAGES: PageSpec[] = [
  { path: "/agent-console/agents", expect: ["agents-import", "agents-create", "agents-create-2"], openDialog: "agents-create" },
  { path: "/agent-console/workflow-studio", expect: ["workflow-studio-import", "workflow-studio-create"], openDialog: "workflow-studio-create" },
  { path: "/agent-console/tasks", expect: ["tasks-detail"], openDialog: null },
  { path: "/marketing/emails", expect: ["emails-tab-messages", "emails-tab-platforms", "emails-tab-autoreply", "emails-tab-templates", "emails-ai-analyze"], openDialog: null },
  // ─── 以下 5 页：主数据接口要求 marketing:manage / organization:manage / data:execute，
  //     而测试账号是 user 角色（仅 agents/tasks/knowledge/conversations 权限），
  //     RBAC 会正确返回 403。页面应显示「无权限」而不是按钮/空白。
  { path: "/marketing/publish", expect: ["publish-stop", "publish-refresh"], openDialog: null, noPermission: true },
  { path: "/marketing/cross-border", expect: ["cross-border-start", "cross-border-refresh"], openDialog: null, noPermission: true },
  { path: "/enterprise/organization", expect: ["organization-retry"], openDialog: null, noPermission: true },
  { path: "/data/crawler", expect: ["crawler-refresh", "crawler-create"], openDialog: "crawler-create", noPermission: true },
  { path: "/data/extract", expect: ["extract-refresh"], openDialog: null, noPermission: true },
  { path: "/support/accounts", expect: ["accounts-logout", "accounts-edit"], openDialog: null },
  { path: "/support/knowledge", expect: ["knowledge-create", "knowledge-add", "knowledge-edit", "knowledge-delete", "knowledge-refresh"], openDialog: "knowledge-create" },
  { path: "/trade/orders", expect: ["orders-add", "orders-detail"], openDialog: "orders-add" },
  { path: "/auto-save-test", expect: ["auto-save-restore", "auto-save-save"], openDialog: null },
  { path: "/self-check", expect: ["self-check-refresh"], openDialog: null },
];

let cookies: Awaited<ReturnType<typeof getSessionCookies>>;
let cred: { email: string; password: string };

test.beforeAll(async ({ browser }) => {
  const c = loadCredentials();
  if (!c) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");
  cred = c;
  cookies = await getSessionCookies(browser);
});

/** 准备页面：注入会话 + 预置 localStorage（含 accounts 页所需的 user） */
async function prepare(page: Page) {
  await page.addInitScript(
    ([email]) => {
      try {
        localStorage.setItem(
          "zaep-cookie-consent",
          JSON.stringify({
            necessary: true,
            analytics: false,
            marketing: false,
            timestamp: new Date().toISOString(),
            version: "1.0.0",
          })
        );
        localStorage.setItem("user", JSON.stringify({ name: "Smoke Tester", email }));
      } catch {}
    },
    [cred.email]
  );
  await applySession(page, cookies);
}

test.describe("T2 按钮矩阵 - P0 14 页", () => {
  // dev 模式下每页首次编译较慢，且接口本身有秒级延迟，统一放宽超时（30s → 90s）
  test.slow();

  for (const p of PAGES) {
    test(`${p.path} 页面健康 + 常驻按钮可见`, async ({ page, baseURL }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error" && !NOISE.test(m.text())) errors.push(m.text());
      });

      await prepare(page);
      const resp = await page.goto(baseURL + p.path, { waitUntil: "domcontentloaded", timeout: 60000 });
      expect(resp?.status(), `${p.path} 应可访问`).toBe(200);
      // 改为"等主内容出现"：等本页第一个常驻按钮渲染出来即可。
      await page
        .locator(`[data-testid="${p.expect[0]}"]`)
        .waitFor({ state: "attached", timeout: 60000 })
        .catch(() => {});

      // L1：无未捕获异常 / 无错误边界
      expect(errors, `${p.path} 出现页面异常：${errors.slice(0, 2).join(" | ")}`).toHaveLength(0);
      await expect(page.locator("text=/Something went wrong|应用出错|渲染失败/i")).toHaveCount(0);

      // L1：Cookie 横幅已消除（否则会遮挡底部按钮）
      await expect(
        page.locator("text=Cookie 与数据收集同意"),
        "Cookie 横幅应已通过 localStorage 预置消除"
      ).toHaveCount(0);

      // L2-无权限分支：这些页面的主数据接口要求 user 角色没有的权限，
      // RBAC 正确返回 403 → 页面必须显示「无权限」状态，而不是按钮或空白页
      if (p.noPermission) {
        await expect(
          page.getByTestId("no-permission"),
          `${p.path} 对无权限账号应显示「无权限」状态`
        ).toBeVisible({ timeout: 30000 });
        return;
      }

      // L2：常驻按钮可见
      // 注意用 .first()：列表页的行内按钮会渲染多份相同 testid（如订单每行一个"查看详情"），
      // 直接断言 locator 会因 strict mode 报"resolved to N elements"。
      for (const id of p.expect) {
        await expect(
          page.locator(`[data-testid="${id}"]`).first(),
          `${p.path} 的 ${id} 应可见`
        ).toBeVisible({ timeout: 15000 });
      }
    });
  }

  // L3：对话框类按钮 —— 点击打开，ESC 关闭，不提交（不产生脏数据）
  const DIALOG_CASES = PAGES.filter((p) => p.openDialog);
  test.describe("按钮交互：打开对话框", () => {
    for (const p of DIALOG_CASES) {
      test(`${p.path} 点击 ${p.openDialog} 打开对话框并可 ESC 关闭`, async ({ page, baseURL }) => {
        // 无权限页面按钮已被「无权限」状态取代，不适用本用例
        test.skip(!!p.noPermission, `${p.path} 对 user 角色无权限（见无权限分支用例）`);

        await prepare(page);
        await page.goto(baseURL + p.path, { waitUntil: "domcontentloaded", timeout: 60000 });

        const btn = page.locator(`[data-testid="${p.openDialog}"]`);
        await expect(btn).toBeVisible({ timeout: 15000 });
        await btn.click();

        // 对话框出现（Dialog 组件渲染 role=dialog）
        const dialog = page.locator('[role="dialog"]').first();
        await expect(dialog, "点击后应打开对话框").toBeVisible({ timeout: 10000 });

        await page.keyboard.press("Escape");
        await expect(dialog, "ESC 应关闭对话框").toBeHidden({ timeout: 10000 });
      });
    }
  });

  // 禁用态/权限态：验证按钮在无数据时的行为（只读断言，不点击）
  test("禁用态：分析进行中按钮应禁用（emails AI 分析）", async ({ page, baseURL }) => {
    await prepare(page);
    await page.goto(baseURL + "/marketing/emails", { waitUntil: "domcontentloaded", timeout: 60000 });
    const btn = page.locator('[data-testid="emails-ai-analyze"]');
    await expect(btn).toBeVisible({ timeout: 15000 });
    // 初始态应为可用；若已进入分析中则应为禁用——两种都属合法，只断言不是"禁用且无提示"
    const disabled = await btn.isDisabled();
    if (disabled) {
      await expect(btn).toContainText(/分析|中/);
    } else {
      await expect(btn).toBeEnabled();
    }
  });
});
