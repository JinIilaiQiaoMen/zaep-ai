// ZAEP 功能测试 — 浏览器自动化运行器（CommonJS 版，配合已编译 catalog/generator）
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { CATALOG } = require(path.resolve(__dirname, '../../.tmp-funcjs/catalog.js'));

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5002';
const OUT_DIR = path.resolve(__dirname, '../../docs/testing');
const OUT_JSON = path.join(OUT_DIR, 'runtime-smoke-result.json');

const results = [];
async function newPage(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const t = m.text();
      if (!/Failed to load resource.*404/.test(t)) errors.push('console: ' + t);
    }
  });
  return { page, errors };
}

async function smokePage(browser, route, domain) {
  const { page, errors } = await newPage(browser);
  let status = 0, ok = false, note = '';
  try {
    const resp = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
    status = resp ? resp.status() : 0;
    await page.waitForTimeout(500);
    const redirected = page.url().includes('/login') || page.url().includes('/auth');
    const hasContent = await page.locator('h1,h2,main,[role="main"],.MuiContainer-root,header,form,input,button').first().count();
    ok = [200, 301, 302, 307, 308].includes(status) && errors.length === 0 && hasContent > 0;
    note = redirected ? '重定向至登录(鉴权拦截，符合预期)' : (hasContent > 0 ? '正常渲染' : '无可见内容');
  } catch (e) { errors.push('goto-error: ' + e.message); }
  finally { await page.close(); }
  results.push({ route, kind: 'page', status, ok, errors, note: `[${domain}] ${note}` });
}

async function smokeApi(browser, route, domain) {
  const page = await browser.newPage();
  let status = 0, ok = false; const errors = [];
  try {
    const resp = await page.request.get(BASE + route, { timeout: 15000 });
    status = resp.status(); ok = status < 500;
  } catch (e) { errors.push('req-error: ' + e.message); }
  finally { await page.close(); }
  results.push({ route, kind: 'api', status, ok, errors, note: `[${domain}] API 状态 ${status}` });
}

async function deep(browser, route, name) {
  const { page, errors } = await newPage(browser);
  await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);
  const visible = await page.locator('h1,h2,main,table,.MuiTable-root,.MuiContainer-root,textarea,input').first().isVisible().catch(() => false);
  const onLogin = page.url().includes('/login');
  results.push({ route, kind: 'deep', name, status: 200, ok: visible || onLogin, errors, note: onLogin ? '鉴权拦截(符合预期)' : (visible ? '元素可见' : '无关键元素') });
  await page.close();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const start = Date.now();
    const pages = CATALOG.filter((e) => e.type !== 'api');
    const apis = CATALOG.filter((e) => e.type === 'api').slice(0, 12);
    for (const e of pages) await smokePage(browser, e.route, e.domain);
    for (const e of apis) await smokeApi(browser, e.route, e.domain);
    await deep(browser, '/login', '登录页渲染');
    await deep(browser, '/agent-console/chat', '对话输入区');
    await deep(browser, '/agent-console/knowledge', '知识库列表');
    await deep(browser, '/trade/customers', '外贸客户列表');
    await deep(browser, '/agent-console/workflows', '工作流列表');
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const passed = results.filter((r) => r.ok).length;
    const summary = { total: results.length, passed, failed: results.length - passed, elapsedSec: elapsed, base: BASE, ts: new Date().toISOString() };
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(OUT_JSON, JSON.stringify({ summary, results }, null, 2));
    console.log(`\n=== 浏览器自动化结果 ===`);
    console.log(`总计 ${summary.total} | 通过 ${passed} | 失败 ${summary.failed} | 耗时 ${elapsed}s`);
    console.log(`详情见 ${OUT_JSON}`);
    for (const r of results.filter((x) => !x.ok))
      console.log(`  x [${r.kind}] ${r.name ? r.name + ' ' : ''}${r.route} (HTTP ${r.status}) ${r.note || ''} ${(r.errors || []).slice(0, 2).join('; ')}`);
  } finally { await browser.close(); }
}
main().catch((e) => { console.error('RUNNER FATAL:', e); process.exit(1); });
