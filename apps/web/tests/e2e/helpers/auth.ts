import fs from "fs";
import path from "path";
import type { Browser, Cookie, Page } from "@playwright/test";

/** 读取测试账号：优先 credentials.json，回退 .env 管理员 */
export function loadCredentials(): { email: string; password: string } | null {
  const credPath = path.resolve(__dirname, "../smoke/credentials.json");
  if (fs.existsSync(credPath)) {
    try {
      const cred = JSON.parse(fs.readFileSync(credPath, "utf8"));
      if (cred.email && cred.password) return cred;
    } catch {
      /* ignore */
    }
  }
  const email = process.env.SMOKE_EMAIL;
  const password = process.env.SMOKE_PASSWORD ?? process.env.DEFAULT_ADMIN_PASSWORD;
  return email && password ? { email, password } : null;
}

/**
 * API 登录，拿到可复用的会话 Cookie（推荐，快且稳）。
 *
 * 为什么不用 UI 登录（loginAndGetCookies）：
 * UI 登录需 goto /login → 填表 → waitForURL("**\/agent-console/**")，
 * 登录页同样挂载了 SSE 长连接，跳转等待经常挂满 60s；跑批量用例时
 * 多次 UI 登录会连锁拖垮整轮测试。API 登录实测 ~200ms 且不受影响。
 */
export async function loginViaApi(browser: Browser): Promise<Cookie[]> {
  const cred = loadCredentials();
  if (!cred) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");

  const context = await browser.newContext();
  let lastStatus = 0;
  for (let i = 0; i < 3; i++) {
    const r = await context.request.post("/api/auth", {
      data: { action: "login", email: cred.email, password: cred.password },
    });
    lastStatus = r.status();
    if (lastStatus < 300) break;
    await new Promise((res) => setTimeout(res, 1500));
  }
  if (lastStatus >= 300) {
    await context.close();
    throw new Error(`API 登录失败（HTTP ${lastStatus}）`);
  }
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

/**
 * 取会话 Cookie：优先读磁盘缓存，缓存缺失/过期才真正登录。
 *
 * 为什么必须缓存：登录接口有较严的限流（多次登录后返回 429）。
 * 若每个 spec / 每轮都重新登录，会在第 N 次突然 429 导致整轮测试失败。
 * 缓存有效期 6 小时，过期后自动重新登录并刷新缓存。
 */
export async function getSessionCookies(browser: Browser): Promise<Cookie[]> {
  const CACHE = "tests/e2e/.auth/cookies.json";
  const MAX_AGE = 6 * 3600 * 1000;
  try {
    const raw = await fs.promises.readFile(CACHE, "utf8");
    const j = JSON.parse(raw) as { at?: number; cookies?: Cookie[] };
    if (j.cookies?.length && Date.now() - (j.at ?? 0) < MAX_AGE) {
      // 缓存未必仍然有效：access_token 可能已过期。
      // 不校验直接使用会让列表页拿到 401（表现为"按钮找不到"而非"登录失败"，很难排查）。
      if (await isSessionAlive(browser, j.cookies)) return j.cookies;
    }
  } catch {
    /* 缓存不存在或已损坏，走登录 */
  }

  const cookies = await loginViaApi(browser);
  try {
    await fs.promises.mkdir(path.dirname(CACHE), { recursive: true });
    await fs.promises.writeFile(CACHE, JSON.stringify({ at: Date.now(), cookies }), "utf8");
  } catch {
    /* 写缓存失败不影响本次运行 */
  }
  return cookies;
}

/** 探活：缓存里的 access_token 是否仍被服务端认可 */
async function isSessionAlive(browser: Browser, cookies: Cookie[]): Promise<boolean> {
  let ctx: Awaited<ReturnType<Browser["newContext"]>> | undefined;
  try {
    ctx = await browser.newContext();
    await ctx.addCookies(cookies);
    const r = await ctx.request.get("/api/auth");
    return r.ok();
  } catch {
    return false;
  } finally {
    await ctx?.close().catch(() => {});
  }
}

/** UI 登录一次，拿到可复用的会话 Cookie */
export async function loginAndGetCookies(browser: Browser): Promise<Cookie[]> {
  const cred = loadCredentials();
  if (!cred) throw new Error("缺少测试账号（tests/e2e/smoke/credentials.json）");

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await page.fill('input[name="email"]', cred.email);
  await page.fill('input[name="password"]', cred.password);
  await page.click('button[type="submit"]');
  await page.waitForURL("**/agent-console/**", { timeout: 60_000 });

  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

/**
 * 预置 Cookie 同意状态。
 * 原因：CookieConsentBanner 是 `fixed bottom-0 z-[100]` 全宽横幅，会拦截底部交互元素
 * （真实用户首次访问时同样会遮住对话页的发送按钮）。测试需在导航前写入 localStorage。
 */
export async function acceptCookieConsent(page: Page) {
  await page.addInitScript(() => {
    try {
      const KEY = "zaep-cookie-consent";
      if (!localStorage.getItem(KEY)) {
        localStorage.setItem(
          KEY,
          JSON.stringify({
            necessary: true,
            analytics: true,
            marketing: true,
            timestamp: new Date().toISOString(),
            version: "1.0.0",
          })
        );
      }
    } catch {
      /* ignore */
    }
  });
}

/** 注入会话 Cookie + 预置 Cookie 同意，必须在 page.goto 之前调用 */
export async function applySession(page: Page, cookies: Cookie[]) {
  await page.context().addCookies(cookies);
  await acceptCookieConsent(page);
}

/** 保证至少存在一个智能体（没有则创建），返回 agentId */
export async function ensureAgent(page: Page): Promise<string> {
  const listResp = await page.request.get("/api/agents");
  const list = await listResp.json().catch(() => null);
  const items: Array<{ id: string | number }> = list?.data?.agents ?? list?.agents ?? (Array.isArray(list?.data) ? list.data : []);
  if (items.length > 0) return String(items[0].id);

  const name = `T1-测试智能体-${Date.now()}`;
  const created = await page.request.post("/api/agents", {
    data: {
      name,
      description: "T1 核心链路 E2E 自动创建",
      systemPrompt: "你是测试助手，请用简短中文回答。",
      model: process.env.E2E_LLM_MODEL || undefined,
    },
  });
  const body = await created.json().catch(() => null);
  const id = body?.data?.id ?? body?.id;
  if (!id) throw new Error(`创建智能体失败：${JSON.stringify(body).slice(0, 200)}`);
  return String(id);
}

/** 兜底：创建工作流 */
export async function createWorkflow(page: Page, name: string) {
  const resp = await page.request.post("/api/workflows", {
    data: {
      name,
      description: "T1 E2E 自动创建",
      // 默认落库为 draft，而执行接口要求 active，故显式激活
      status: "active",
      // 执行引擎要求存在 trigger 节点（trigger/webhook/schedule），否则抛 "No trigger node found"
      nodes: [
        { id: "trigger", type: "webhook", name: "触发器", position: { x: 0, y: 0 }, data: {}, config: {}, inputs: [], outputs: [] },
        { id: "start", type: "start", name: "开始", position: { x: 200, y: 0 }, data: {} },
        { id: "end", type: "end", name: "结束", position: { x: 400, y: 0 }, data: {} },
      ],
      edges: [
        { id: "e1", source: "trigger", target: "start" },
        { id: "e2", source: "start", target: "end" },
      ],
    },
  });
  return await resp.json().catch(() => null);
}

/** 兜底：创建订单 */
export async function createOrder(page: Page, orderNo: string, amount = 199.5) {
  const resp = await page.request.post("/api/trade/orders", {
    data: {
      orderNumber: orderNo,
      customerName: "E2E测试客户",
      items: [{ name: "测试商品", quantity: 1, price: amount }],
      totalAmount: amount,
      status: "pending",
      paymentStatus: "unpaid",
    },
  });
  return await resp.json().catch(() => null);
}
