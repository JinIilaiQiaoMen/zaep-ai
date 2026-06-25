import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import http from 'node:http';

const BASE_URL = 'http://localhost:5003';
const SCREENSHOT_DIR = 'C:/Users/rcg16/Downloads/project_20260427_023528/projects/deliverables/screenshots';
mkdirSync(SCREENSHOT_DIR, { recursive: true });

const PAGES = [
  { path: '/marketing/cross-border', name: '29-marketing-cross-border' },
  { path: '/support/knowledge', name: '32-support-knowledge' },
  { path: '/support/monitoring', name: '35-support-monitoring' },
  { path: '/support/governance', name: '36-support-governance' },
  { path: '/support/compliance', name: '37-support-compliance' },
];

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      await fetch(`${BASE_URL}/`);
      console.log('Server ready');
      return true;
    } catch {}
    await new Promise(r => setTimeout(r, 2000));
  }
  return false;
}

async function main() {
  if (!(await waitForServer())) {
    console.log('Server not ready');
    process.exit(1);
  }

  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    for (let i = 0; i < PAGES.length; i++) {
      const { path, name } = PAGES[i];
      const url = `${BASE_URL}${path}`;
      console.log(`[${i + 1}/${PAGES.length}] ${path}...`);

      const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, ignoreHTTPSErrors: true });
      const page = await ctx.newPage();

      try {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        const status = resp?.status() ?? 'unknown';
        await page.waitForTimeout(4000);
        
        const title = await page.title();
        await page.screenshot({ path: join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
        
        const ok = status === 200;
        console.log(`  [${ok ? 'OK' : status}] "${title.substring(0, 60)}"`);
        results.push({ name, status, title: title.substring(0, 80), ok });
      } catch (err) {
        console.log(`  [ERR] ${err.message.substring(0, 100)}`);
        results.push({ name, status: 'error', title: err.message, ok: false });
      } finally {
        await ctx.close();
      }
      await new Promise(r => setTimeout(r, 3000));
    }
  } finally {
    await browser.close();
  }

  console.log(`\n=== LAST 6 ===`);
  console.log(`OK: ${results.filter(r=>r.ok).length} / ${results.length}`);
  results.filter(r => !r.ok).forEach(r => console.log(`  FAIL: ${r.name} -> ${r.status}`));
  console.log(JSON.stringify(results, null, 2));
}

main().catch(console.error);
