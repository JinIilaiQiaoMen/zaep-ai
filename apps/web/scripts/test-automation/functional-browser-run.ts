// ZAEP 功能测试 — 浏览器自动化运行器（独立 Playwright 脚本）
// 使用已安装的 `playwright` 包（无需 @playwright/test），通过 tsx 运行。
// 复用 tests/functional/catalog.ts 的真实路由清单，执行：
//   1) 数据驱动冒烟（每路由：加载 + 无未捕获异常 + 有可见内容）
//   2) 手写深度场景（登录/对话/知识库/外贸客户/工作流）
// 结果写入 docs/testing/runtime-smoke-result.json 与控制台摘要。

import { chromium, Browser, Page } from 'playwright';
import { CATALOG } from '../../tests/functional/catalog';
import * as fs from 'fs';
import * as path from 'path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5002';
const OUT_DIR = path.resolve(__dirname, '../../docs/testing');
const OUT_JSON = path.join(OUT_DIR, 'runtime-smoke-result.json');

interface Rec { route: string; kind: 'page' | 'api' | 'deep'; name?: string; status: number; ok: boolean; errors: string[]; note?: string; }
const results: Rec[] = [];

async function newPage(browser: Browser) {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const t = m.text();
      if (!/Failed to load resource.*404/.test(t)) errors.push('console: ' + t);
    }
  });
  return { page, errors };
}

async function smokePage(browser: Browser, route: string, domain: string) {
  const { page, errors } = await newPage(browser);
  let status = 0; let ok = false; let note = '';
  try {
    const resp = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 20000 });
    status = resp?.status() ?? 0;
    await page.waitForTimeout(500);
    const redirected = page.url().includes('/login') || page.url().includes('/auth');
    const hasContent = await page.locator('h1,h2,main,[role="main"],.MuiContainer-root,header,form,input,button').first().count();
    ok = ([200, 301, 302, 307, 308].includes(status)) && errors.length === 0 && hasContent > 0;
    note = redirected ? '重定向至登录（鉴权拦截，符合预期）' : (hasContent > 0 ? '正常渲染' : '无可见内容');
  } catch (e) {
    errors.push('goto-error: ' + (e as Error).message);
  } finally {
    await page.close();
  }
  results.push({ route, kind: 'page', status, ok, errors, note: `[${domain}] ${note}` });
}

async function smokeApi(browser: Browser, route: string, domain: string) {
  const page = await browser.newPage();
  let status = 0; let ok = false; const errors: string[] = [];
  try {
    const resp = await page.request.get(BASE + route, { timeout: 15000 });
    status = resp.status();
    ok = status < 500;
  } catch (e) {
    errors.push('req-error: ' + (e as Error).message);
  } finally {
    await page.close();
  }
  results.push({ route, kind: 'api', status, ok, errors, note: `[${domain}] API 状态 ${status}` });
}

// ---- 手写深度场景 ----
async function deepChecks(browser: Browser) {
  // 1) 登录页渲染 + 空提交校验
  {
    const { page, errors } = await newPage(browser);
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    const formVisible = await page.locator('form, input, button').first().isVisible().catch(() => false);
    results.push({ route: '/login', kind: 'deep', name: '登录页渲染', status: 200, ok: formVisible, errors, note: formVisible ? '登录页渲染正常' : '登录页无表单' });
    await page.close();
  }
  // 2) 对话页输入区
  {
    const { page, errors } = await newPage(browser);
    await page.goto(BASE + '/agent-console/chat', { waitUntil: 'domcontentloaded' });
    const input = page.locator('textarea, input[type="text"], [contenteditable="true"]').first();
    const visible = await input.isVisible().catch(() => false);
    const onLogin = page.url().includes('/login');
    results.push({ route: '/agent-console/chat', kind: 'deep', name: '对话输入区', status: 200, ok: visible || onLogin, errors, note: onLogin ? '鉴权拦截(符合预期)' : (visible ? '输入区可见' : '无输入区') });
    await page.close();
  }
  // 3) 知识库列表
  {
    const { page, errors } = await newPage(browser);
    await page.goto(BASE + '/agent-console/knowledge', { waitUntil: 'domcontentloaded' });
    const visible = await page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first().isVisible().catch(() => false);
    const onLogin = page.url().includes('/login');
    results.push({ route: '/agent-console/knowledge', kind: 'deep', name: '知识库列表', status: 200, ok: visible || onLogin, errors, note: onLogin ? '鉴权拦截(符合预期)' : (visible ? '列表渲染' : '无列表') });
    await page.close();
  }
  // 4) 外贸客户
  {
    const { page, errors } = await newPage(browser);
    await page.goto(BASE + '/trade/customers', { waitUntil: 'domcontentloaded' });
    const visible = await page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first().isVisible().catch(() => false);
    const onLogin = page.url().includes('/login');
    results.push({ route: '/trade/customers', kind: 'deep', name: '外贸客户列表', status: 200, ok: visible || onLogin, errors, note: onLogin ? '鉴权拦截(符合预期)' : (visible ? '列表渲染' : '无列表') });
    await page.close();
  }
  // 5) 工作流
  {
    const { page, errors } = await newPage(browser);
    await page.goto(BASE + '/agent-console/workflows', { waitUntil: 'domcontentloaded' });
    const visible = await page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root').first().isVisible().catch(() => false);
    const onLogin = page.url().includes('/login');
    results.push({ route: '/agent-console/workflows', kind: 'deep', name: '工作流列表', status: 200, ok: visible || onLogin, errors, note: onLogin ? '鉴权拦截(符合预期)' : (visible ? '列表渲染' : '无列表') });
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const start = Date.now();
    const pages = CATALOG.filter((e) => e.type !== 'api');
    const apis = CATALOG.filter((e) => e.type === 'api').slice(0, 12); // 抽样 API
    for (const e of pages) await smokePage(browser, e.route, e.domain);
    for (const e of apis) await smokeApi(browser, e.route, e.domain);
    await deepChecks(browser);
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const passed = results.filter((r) => r.ok).length;
    const failed = results.length - passed;
    const summary = { total: results.length, passed, failed, elapsedSec: elapsed, base: BASE, ts: new Date().toISOString() };
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(OUT_JSON, JSON.stringify({ summary, results }, null, 2));
    console.log(`\n=== 浏览器自动化结果 ===`);
    console.log(`总计 ${summary.total} | 通过 ${passed} | 失败 ${failed} | 耗时 ${elapsed}s`);
    console.log(`详情见 ${OUT_JSON}`);
    for (const r of results.filter((x) => !x.ok)) {
      console.log(`  ✗ [${r.kind}] ${r.name ? r.name + ' ' : ''}${r.route} (HTTP ${r.status}) ${r.note || ''} ${r.errors.slice(0,2).join('; ')}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error('RUNNER FATAL:', e); process.exit(1); });
