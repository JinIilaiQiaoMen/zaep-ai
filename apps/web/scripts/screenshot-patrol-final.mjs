import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import http from 'node:http';

const BASE_URL = 'http://localhost:5003';
const SCREENSHOT_DIR = 'C:/Users/rcg16/Downloads/project_20260427_023528/projects/deliverables/screenshots';

mkdirSync(SCREENSHOT_DIR, { recursive: true });

// Remaining pages: dashboard + marketing + support
const PAGES = [
  { path: '/dashboard', name: '02-dashboard' },
  { path: '/marketing/xiaohongshu-comments', name: '27-marketing-xiaohongshu-comments' },
  { path: '/marketing/supply-chain', name: '28-marketing-supply-chain' },
  { path: '/marketing/cross-border', name: '29-marketing-cross-border' },
  { path: '/marketing/publish', name: '30-marketing-publish' },
  { path: '/marketing/analytics', name: '31-marketing-analytics' },
  { path: '/support/knowledge', name: '32-support-knowledge' },
  { path: '/support/accounts', name: '33-support-accounts' },
  { path: '/support/workflows', name: '34-support-workflows' },
  { path: '/support/monitoring', name: '35-support-monitoring' },
  { path: '/support/governance', name: '36-support-governance' },
  { path: '/support/compliance', name: '37-support-compliance' },
];

async function checkServer() {
  return new Promise((resolve) => {
    const req = http.get(`${BASE_URL}/`, { timeout: 30000 }, (res) => {
      res.on('data', () => {}); // consume data
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', () => resolve(0));
    req.on('timeout', () => { req.destroy(); resolve(0); });
  });
}

async function main() {
  // Skip initial check, just go; server is known to be up
  console.log('Starting patrol...');

  console.log('Launching browser...');
  const browser = await chromium.launch({ headless: true });
  const results = [];

  try {
    for (let i = 0; i < PAGES.length; i++) {
      const { path, name } = PAGES[i];
      const url = `${BASE_URL}${path}`;
      console.log(`[${i + 1}/${PAGES.length}] ${path}...`);

      const context = await browser.newContext({
        viewport: { width: 1920, height: 1080 },
        ignoreHTTPSErrors: true,
      });
      const page = await context.newPage();

      try {
        const response = await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: 45000,
        });
        const httpStatus = response?.status() ?? 'unknown';
        await page.waitForTimeout(3000);

        const title = await page.title();
        const imgPath = join(SCREENSHOT_DIR, `${name}.png`);
        await page.screenshot({ path: imgPath, fullPage: false });

        const is404 = httpStatus === 404;
        const is5xx = httpStatus >= 500;
        const ok = !is404 && !is5xx;
        const icon = ok ? 'OK' : (is5xx ? '500' : '404');
        
        console.log(`  [${icon}] ${httpStatus} "${title.substring(0, 60)}"`);
        results.push({ name, path, url, status: httpStatus, title: title.substring(0, 80), ok });
      } catch (err) {
        const msg = err.message.substring(0, 100);
        console.log(`  [ERR] ${msg}`);
        results.push({ name, path, url, status: 'error', title: msg, ok: false });
      } finally {
        await context.close();
      }

      // Gentle delay + server health check every 3 pages
      await new Promise((r) => setTimeout(r, 2000));
      if ((i + 1) % 3 === 0) {
        const s = await checkServer();
        if (s !== 200) {
          console.log(`[FATAL] Server down after ${i + 1} pages!`);
          break;
        }
        console.log('  [Health] Server OK');
      }
    }
  } finally {
    await browser.close();
  }

  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.filter((r) => !r.ok).length;

  console.log(`\n========== FINAL PATROL ==========`);
  console.log(`Total: ${results.length} | OK: ${okCount} | Failed: ${failCount}`);
  results.filter((r) => !r.ok).forEach((r) => {
    console.log(`  FAIL: ${r.name} -> ${r.status}`);
  });

  console.log('\n---JSON_RESULT---');
  console.log(JSON.stringify(results, null, 2));
}

main().catch(console.error);
