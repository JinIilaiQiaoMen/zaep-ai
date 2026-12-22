#!/usr/bin/env node

/**
 * API 冒烟测试（CI 门禁用）
 *
 * 目标：验证生产构建 + 启动后的 API 契约，而不是「所有路由都必须 200」。
 *
 * 断言规则：
 *   1. 服务必须先就绪：GET /api/health 返回 200，且数据库连接正常。
 *   2. GET /api/ready 返回 200，且迁移已应用。
 *   3. GET /api/auth 未携带令牌返回 401 JSON。
 *   4. 其余 /api 路由未携带令牌时一律返回 401 JSON（认证边界生效）。
 *   5. 公开路由（landing/onboarding 等）返回 JSON，且不得出现 5xx。
 *
 * 只测 GET 路由（幂等、无副作用）；动态段用固定占位符替换。
 * 任一断言失败 → 退出码 1。
 *
 * 环境变量：
 *   BASE_URL            服务地址，默认 http://127.0.0.1:5000
 *   SERVER_WAIT_SECONDS 等待服务就绪的最长秒数，默认 120
 *   API_CONCURRENCY     并发请求数，默认 4
 */

import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');
const WAIT_SECONDS = Number(process.env.SERVER_WAIT_SECONDS || 120);
const CONCURRENCY = Math.max(1, Number(process.env.API_CONCURRENCY || 4));
const API_DIR = path.join(process.cwd(), 'src', 'app', 'api');

/** 与 middleware.ts 的 PUBLIC_PATHS 保持一致的 API 前缀 */
const PUBLIC_PREFIXES = ['/api/health', '/api/ready', '/api/auth', '/api/landing', '/api/onboarding'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 递归扫描 export GET 的 API 路由 */
function findGetRoutes(dir, base = '') {
  const routes = [];
  for (const item of fs.readdirSync(dir)) {
    // Next 私有目录（_xxx）不参与路由
    if (item.startsWith('_')) continue;

    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      routes.push(...findGetRoutes(fullPath, path.join(base, item)));
      continue;
    }

    if (item !== 'route.ts') continue;

    const source = fs.readFileSync(fullPath, 'utf8');
    // 仅测试显式导出 GET 的路由：POST-only 路由对 GET 返回 405，不属于冒烟范围
    if (!/\bexport\s+(?:const|async\s+function|function)\s+GET\b/.test(source)) continue;

    const segments = base
      .split(path.sep)
      .filter(Boolean)
      // 路由组 (group) 不出现在 URL 中
      .filter((segment) => !/^\(.+\)$/.test(segment))
      .map((segment) => {
        if (segment.startsWith('[') && segment.endsWith(']')) return 'ci-smoke';
        return segment;
      });

    routes.push(`/api/${segments.join('/')}`);
  }
  return routes;
}

/** 等待服务就绪（只要 HTTP 有响应即视为进程已启动，健康断言交给后续用例） */
async function waitForServer() {
  const deadline = Date.now() + WAIT_SECONDS * 1000;
  let lastError = '无响应';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE_URL}/api/health`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3000),
      });
      console.log(`[smoke] 服务已响应 /api/health (HTTP ${response.status})`);
      return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await sleep(2000);
    }
  }
  throw new Error(`等待服务就绪超时（${WAIT_SECONDS}s）：${lastError}`);
}

function classify(route) {
  if (route === '/api/health') return 'health';
  if (route === '/api/ready') return 'ready';
  if (route === '/api/auth') return 'auth';
  if (PUBLIC_PREFIXES.some((prefix) => route === prefix || route.startsWith(`${prefix}/`))) {
    return 'public';
  }
  return 'protected';
}

async function request(route) {
  try {
    const response = await fetch(`${BASE_URL}${route}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    let body = null;
    if (isJson) {
      try {
        body = await response.json();
      } catch {
        body = null;
      }
    }
    return { route, status: response.status, isJson, contentType, body, error: null };
  } catch (error) {
    return {
      route,
      status: 0,
      isJson: false,
      contentType: '',
      body: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/** 按预期校验单个路由，返回失败原因（null 表示通过） */
function verify(result) {
  const kind = classify(result.route);

  if (result.error) return `请求失败: ${result.error}`;
  if (!result.isJson) return `响应不是 JSON（content-type=${result.contentType || 'N/A'}）`;

  switch (kind) {
    case 'health':
      if (result.status !== 200) return `存活探针应返回 200，实际 ${result.status}`;
      if (result.body?.success !== true) return '存活探针 success 不为 true';
      if (result.body?.data?.services?.database?.status !== 'connected') {
        return `数据库未连接: ${JSON.stringify(result.body?.data?.services?.database ?? null)}`;
      }
      return null;
    case 'ready':
      if (result.status !== 200) return `就绪探针应返回 200，实际 ${result.status}`;
      if (result.body?.data?.ready !== true) return '就绪探针 ready 不为 true（迁移可能未应用）';
      return null;
    case 'auth':
      if (result.status !== 401) return `未登录访问 /api/auth 应返回 401，实际 ${result.status}`;
      return null;
    case 'public':
      if (result.status >= 500) return `公开路由出现 5xx（${result.status}）`;
      return null;
    case 'protected':
    default:
      if (result.status !== 401) return `受保护路由未登录应返回 401，实际 ${result.status}`;
      return null;
  }
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next));
  return results;
}

async function main() {
  if (!fs.existsSync(API_DIR)) {
    console.error(`[smoke] API 目录不存在: ${API_DIR}`);
    process.exit(1);
  }

  console.log(`[smoke] 目标服务: ${BASE_URL}`);

  const routes = findGetRoutes(API_DIR).sort();
  if (routes.length === 0) {
    console.error('[smoke] 未发现任何 GET API 路由，测试无意义，判定失败');
    process.exit(1);
  }
  console.log(`[smoke] 发现 ${routes.length} 个 GET 路由`);

  await waitForServer();
  console.log(`[smoke] 开始并发 ${CONCURRENCY} 校验`);

  const results = await runWithConcurrency(routes, CONCURRENCY, async (route) => {
    const result = await request(route);
    return { ...result, failure: verify(result) };
  });

  const failures = results.filter((result) => result.failure);
  const byKind = results.reduce((acc, result) => {
    const kind = classify(result.route);
    acc[kind] = (acc[kind] || 0) + 1;
    return acc;
  }, {});

  console.log('\n[smoke] 结果汇总');
  console.log(`  路由总数: ${results.length}`);
  console.log(`  分类: ${JSON.stringify(byKind)}`);
  console.log(`  通过: ${results.length - failures.length}`);
  console.log(`  失败: ${failures.length}`);

  if (failures.length > 0) {
    console.error('\n[smoke] 失败详情（最多展示 50 条）:');
    for (const failure of failures.slice(0, 50)) {
      console.error(`  - ${failure.route} [HTTP ${failure.status}] ${failure.failure}`);
    }
    process.exit(1);
  }

  console.log('\n[smoke] 全部通过');
}

main().catch((error) => {
  console.error('[smoke] 执行失败:', error);
  process.exit(1);
});
