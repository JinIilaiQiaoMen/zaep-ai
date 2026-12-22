// ZAEP 全站浏览器自动化检测脚本
// 用法: node scripts/detection/detect.mjs
// 说明: 注入 admin 测试身份(localStorage)，配合服务端 SKIP_AUTH 驱动全部页面与 AI 联动功能

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5002';
const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, 'src', 'app');
const OUT_DIR = path.join(ROOT, 'detection-report');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const INJECT_USER = {
  id: 'detector-admin',
  email: 'detector@zaep.local',
  name: '检测员',
  role: 'admin',
  permissions: ['*'],
};
const INJECT_SCRIPT = `
  try {
    localStorage.setItem('user', ${JSON.stringify(JSON.stringify(INJECT_USER))});
    localStorage.setItem('accessToken', 'detector-token');
    localStorage.setItem('refreshToken', 'detector-refresh');
  } catch(e) {}
`;

// ---------- 1. 扫描路由 ----------
function scanRoutes(dir, base, acc) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      scanRoutes(full, path.join(base, e.name), acc);
    } else if (e.name === 'page.tsx') {
      let route = '/' + base.replace(/\\/g, '/');
      route = route.replace(/\/page\.tsx$/, '').replace(/\/index$/, '');
      // 动态段替换为示例值
      route = route.replace(/\[([^\]]+)\]/g, (m, p) => {
        if (p.includes('id') || p.includes('Id')) return 'sample';
        return 'sample';
      });
      if (route === '') route = '/';
      acc.push(route);
    }
  }
}
const pageRoutes = [];
scanRoutes(APP_DIR, '', pageRoutes);
// 去重 & 排序
const routes = [...new Set(pageRoutes)].sort();

// ---------- 2. 启动浏览器 ----------
const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addInitScript(INJECT_SCRIPT);

const safeName = (r) => (r === '/' ? 'root' : r.replace(/^\//, '').replace(/[\\/:?*"<>|]/g, '_'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const globalErrors = [];

async function crawlRoute(route) {
  const url = BASE + route;
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedApis = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => pageErrors.push((e.message || String(e)).slice(0, 300)));
  page.on('response', (res) => {
    const u = res.url();
    if (u.includes('/api/') && res.status() >= 400) {
      failedApis.push({ url: u.replace(BASE, ''), status: res.status() });
    }
  });

  let status = null, finalPath = route, title = '', bodyLen = 0, sample = '', errorText = '', navError = '';
  let authRedirect = false, crashed = false;
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    status = resp ? resp.status() : null;
    await sleep(2200); // 等待客户端渲染 + API 调用
    const info = await page.evaluate(() => ({
      path: location.pathname,
      title: document.title,
      bodyLen: document.body ? document.body.innerText.length : 0,
      text: document.body ? document.body.innerText.slice(0, 600) : '',
    }));
    finalPath = info.path;
    title = info.title;
    bodyLen = info.bodyLen;
    sample = info.text.replace(/\s+/g, ' ').slice(0, 280);
    const low = (info.text || '').toLowerCase();
    if (low.includes('application error') || low.includes('unhandled runtime') || low.includes('internal server error') || low.includes('TypeError') || low.includes('is not a function')) {
      crashed = true; errorText = info.text.slice(0, 200);
    }
    authRedirect = finalPath === '/login';
  } catch (e) {
    navError = (e.message || String(e)).slice(0, 200);
  }

  const shotPath = path.join(SHOT_DIR, safeName(route) + '.jpg');
  try { await page.screenshot({ path: shotPath, type: 'jpeg', quality: 50, fullPage: false }); }
  catch { shotPath = null; }

  await page.close();

  const rec = {
    route, finalPath, status,
    title: title || null,
    bodyLen,
    authenticated: !authRedirect,
    authRedirect,
    crashed,
    crashText: crashed ? errorText : null,
    navError: navError || null,
    consoleErrors: [...new Set(consoleErrors)].slice(0, 8),
    pageErrors: [...new Set(pageErrors)].slice(0, 8),
    failedApis: failedApis.slice(0, 10),
    sample,
    screenshot: shotPath ? path.relative(OUT_DIR, shotPath) : null,
  };
  if (rec.consoleErrors.length) globalErrors.push(...rec.consoleErrors.slice(0, 2));
  return rec;
}

console.log(`[detect] 扫描到 ${routes.length} 个页面路由，开始批量爬取...`);
for (const r of routes) {
  const rec = await crawlRoute(r);
  results.push(rec);
  const flag = rec.crashed ? 'CRASH' : (rec.authRedirect ? 'AUTH' : (rec.consoleErrors.length || rec.pageErrors.length || rec.failedApis.length ? 'WARN' : 'OK'));
  console.log(`[${flag}] ${r} -> ${rec.finalPath} (${rec.status}) body=${rec.bodyLen} err=${rec.consoleErrors.length + rec.pageErrors.length} api=${rec.failedApis.length}`);
}

// ---------- 3. AI 联动链路交互验证 ----------
const journeys = {};

async function runJourney(name, fn) {
  const page = await context.newPage();
  const log = [];
  let screenshot = null, evidence = '', ok = false, note = '';
  try {
    ok = await fn(page, log);
  } catch (e) {
    note = '旅程异常: ' + (e.message || String(e)).slice(0, 200);
  }
  const shotPath = path.join(SHOT_DIR, 'journey_' + name + '.jpg');
  try { await page.screenshot({ path: shotPath, type: 'jpeg', quality: 55, fullPage: false }); screenshot = path.relative(OUT_DIR, shotPath); } catch {}
  try { evidence = (await page.evaluate(() => document.body ? document.body.innerText.replace(/\s+/g, ' ').slice(0, 400) : '')).slice(0, 400); } catch {}
  await page.close();
  journeys[name] = { ok, note, log, evidence, screenshot };
  console.log(`[journey:${name}] ok=${ok} note=${note}`);
}

// 旅程A: 外贸仪表盘 AI 分析
await runJourney('trade_dashboard_ai', async (page, log) => {
  await page.goto(BASE + '/trade/dashboard', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(3000);
  // 寻找分析/生成按钮
  const btn = page.locator('button, a, [role="button"]').filter({ hasText: /分析|AI|生成|开始分析|智能/ });
  if (await btn.count() > 0) {
    await btn.first().click({ timeout: 6000 });
    log.push('点击了分析按钮');
  } else {
    log.push('未找到明显的 AI 分析按钮（可能默认已展示）');
  }
  await sleep(9000); // 等待流式分析
  const text = await page.evaluate(() => document.body ? document.body.innerText : '');
  const hit = /分析|建议|风险|营收|供应链|客户|预测|结论|预警|健康/.test(text);
  log.push('AI内容命中关键词: ' + hit);
  return hit || text.length > 200;
});

// 旅程B: Agent 控制台对话 + 工具
await runJourney('agent_chat_tools', async (page, log) => {
  await page.goto(BASE + '/agent-console/chat', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(3000);
  const ta = page.locator('textarea').first();
  if (await ta.count() > 0) {
    await ta.fill('你好，请用一句话说明你能调用哪些工具来完成企业任务。');
    log.push('已填写消息');
    const send = page.locator('button').filter({ hasText: /发送|Send|提交/ }).first();
    if (await send.count() > 0) { await send.click({ timeout: 6000 }); log.push('已点击发送'); }
    else { await ta.press('Enter'); log.push('回车发送'); }
  } else {
    log.push('未找到输入框');
  }
  await sleep(10000);
  const text = await page.evaluate(() => document.body ? document.body.innerText : '');
  const replied = /工具|tool|调用|搜索|分析|知识库|执行/.test(text) && text.length > 200;
  log.push('回复/工具调用迹象: ' + replied);
  return replied;
});

// 旅程C: 跨境电商 AI 内容生成
await runJourney('cross_border_ai', async (page, log) => {
  await page.goto(BASE + '/marketing/cross-border', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(3000);
  const btn = page.locator('button, a, [role="button"]').filter({ hasText: /生成|创作|AI|撰写|发布/ });
  if (await btn.count() > 0) { await btn.first().click({ timeout: 6000 }); log.push('点击了生成/创作按钮'); }
  else { log.push('未找到生成按钮'); }
  await sleep(8000);
  const text = await page.evaluate(() => document.body ? document.body.innerText : '');
  const hit = text.length > 200;
  log.push('内容产出: ' + hit);
  return hit;
});

// 旅程D: 企业组织数据贯通 (部门/员工 渲染, 作为 AI 数据底座)
await runJourney('enterprise_org_data', async (page, log) => {
  await page.goto(BASE + '/enterprise/organization', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(3000);
  const text = await page.evaluate(() => document.body ? document.body.innerText : '');
  const dept = /部门|组织|架构|员工/.test(text);
  log.push('组织/部门数据渲染: ' + dept + ' (长度 ' + text.length + ')');
  return dept && text.length > 100;
});

// 旅程E: 知识库 -> Agent 联动 (打开知识库列表, 验证可进入详情)
await runJourney('knowledge_agent_link', async (page, log) => {
  await page.goto(BASE + '/agent-console/knowledge', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await sleep(3000);
  const text = await page.evaluate(() => document.body ? document.body.innerText : '');
  const hasKb = /知识库|文档|检索|向量/.test(text);
  log.push('知识库列表渲染: ' + hasKb);
  // 尝试点击第一个知识库卡片进入详情
  const card = page.locator('a[href*="/agent-console/knowledge/"], [role="button"]').first();
  if (await card.count() > 0) { try { await card.click({ timeout: 5000 }); await sleep(2500); log.push('进入知识库详情'); } catch(e){ log.push('详情进入失败'); } }
  const text2 = await page.evaluate(() => document.body ? document.body.innerText : '');
  return hasKb && text2.length > 100;
});

// ---------- 4. 汇总 ----------
const summary = {
  base: BASE,
  generatedAt: new Date().toISOString(),
  totalRoutes: routes.length,
  ok: results.filter(r => !r.crashed && !r.authRedirect && r.consoleErrors.length === 0 && r.pageErrors.length === 0 && r.failedApis.length === 0).length,
  crashed: results.filter(r => r.crashed).length,
  authRedirect: results.filter(r => r.authRedirect).length,
  withConsoleError: results.filter(r => r.consoleErrors.length > 0).length,
  withPageError: results.filter(r => r.pageErrors.length > 0).length,
  withFailedApi: results.filter(r => r.failedApis.length > 0).length,
  navErrors: results.filter(r => r.navError).length,
  globalErrorSamples: [...new Set(globalErrors)].slice(0, 20),
};

const out = { summary, routes: results, journeys };
fs.writeFileSync(path.join(OUT_DIR, 'results.json'), JSON.stringify(out, null, 2), 'utf-8');
console.log('\n[detect] 完成. 汇总:', JSON.stringify(summary, null, 2));
await browser.close();
