#!/usr/bin/env node
/**
 * 影子双跑 · 真实数据执行脚本（外部调度入口）
 *
 * 由系统级定时器（cron / systemd timer / K8s CronJob）周期性调用，或由运维手工试跑。职责：
 *   1. 按「结算周期窗口」从真实数据源抽取「主路径（老系统，权威）」与
 *      「影子路径（新系统 ZAEP）」的逐笔记录；
 *   2. 调 POST /api/gray/shadow 落库本轮比对结果与逐笔差异；
 *   3. 可选把逐笔差异导出 CSV，交财务 / 仓配逐笔核对；
 *   4. 调 POST /api/gray/metrics 落一条指标快照（apply=false，只记录不放量）。
 *
 * 设计约束（勿破坏）：
 *   - 差异率口径与闸门阈值只在服务端 @/lib/gray/* 内，本脚本不参与放量决策。
 *     `--dry-run` 的本地预览仅为试跑自检，最终判定一律以服务端返回为准。
 *   - 失败必须非零退出，让调度器能告警——静默成功会让「双跑没在跑」被误判为「没有差异」。
 *   - 机器调用凭据走 x-gray-ops-token（对应服务端 GRAY_OPS_TOKEN），不携带人工会话。
 *
 * 数据源类型（在 sources.json 里按维度配置，详见 scripts/gray/sources.example.json）：
 *   sqlite    直连 SQLite 文件（better-sqlite3）——ZAEP 自身库与老系统导出的 .db 都适用
 *   postgres  直连 PostgreSQL（pg）
 *   http      调用接口，返回数组或 { data: [...] }
 *   file      读取 CSV / Excel（xlsx），按 timeColumn 在脚本侧过滤窗口
 *
 * 占位符（SQL / URL / body 中通用，脚本按结算窗口注入）：
 *   {{from}} {{to}} {{tenantId}} {{dimension}}
 *
 * 用法示例：
 *   # 试跑：只抽取 + 本地预览 + 导出差异，不落库
 *   node scripts/gray-shadow-runner.mjs --config scripts/gray/sources.json \
 *        --from 2026-09-01 --to 2026-10-01 --export-csv data/reports/gray --dry-run
 *
 *   # 正式一轮（跑满一个结算周期后由调度器驱动）
 *   node scripts/gray-shadow-runner.mjs --config scripts/gray/sources.json \
 *        --from 2026-09-01T00:00:00+08:00 --to 2026-10-01T00:00:00+08:00
 *
 * 环境变量：见 scripts/gray/gray.env.example
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(SCRIPT_DIR, '..');

const KNOWN_DIMENSIONS = ['inventory', 'order', 'finance'];
const DIMENSION_LABELS = { inventory: '库存', order: '订单', finance: '财务' };
const DIFF_TYPE_LABELS = {
  missing_in_shadow: '新系统漏记',
  missing_in_primary: '新系统多记',
  value_mismatch: '数值不一致',
};
const DIFF_COLUMNS = [
  'key',
  'dimension',
  'type',
  'typeLabel',
  'primaryQuantity',
  'shadowQuantity',
  'quantityDiff',
  'primaryAmount',
  'shadowAmount',
  'amountDiff',
  'detail',
];

// ============================================================
// 0. .env 装载（零依赖，process.env 优先）
// ============================================================

function parseEnvText(text) {
  const out = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && out[key] === undefined) out[key] = value;
  }
  return out;
}

function loadDotEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = resolve(APP_ROOT, name);
    if (!existsSync(file)) continue;
    const parsed = parseEnvText(readFileSync(file, 'utf8'));
    for (const [key, value] of Object.entries(parsed)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}
loadDotEnv();

// ============================================================
// 1. 参数与配置
// ============================================================

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (args.help || args.h) {
  process.stdout.write(
    [
      '影子双跑 · 真实数据执行脚本',
      '',
      '选项：',
      '  --config <path>        数据源配置 JSON（默认 $GRAY_SHADOW_SOURCE_CONFIG）',
      '  --from <iso>           结算窗口起点（默认 $GRAY_SHADOW_WINDOW_FROM，或最近 N 天）',
      '  --to <iso>             结算窗口终点（默认 $GRAY_SHADOW_WINDOW_TO，或当前时刻）',
      '  --days <n>             未指定 --from 时，向前回看天数（默认 $GRAY_SHADOW_WINDOW_DAYS 或 30）',
      '  --dimensions <list>    参与比对的维度，逗号分隔（默认取配置里出现的维度）',
      '  --tenant <id>          租户，注入 {{tenantId}} 并归属指标快照（默认 default）',
      '  --export-csv <dir>     把逐笔差异导出 CSV 到该目录',
      '  --epsilon <num>        数值容差，默认 1e-6（仅试跑预览用；正式以服务端口径为准）',
      '  --note <text>          落库备注',
      '  --check                预检：只连数据源、跑各维度查询并报告行数，不比对、不落库',
      '  --dry-run              只抽取 + 本地预览 + 导出，不调 /api/gray/shadow 与 /api/gray/metrics',
      '  --summary              额外打印人类可读汇总（--dry-run 时默认开启）',
      '  --help                 显示本帮助',
      '',
    ].join('\n')
  );
  process.exit(0);
}

const truthy = (v) => v === true || v === '1' || v === 'true' || v === 'yes';
const splitList = (v) =>
  String(v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const BASE_URL = (process.env.ZAEP_BASE_URL || 'http://127.0.0.1:5002').replace(/\/+$/, '');
const OPS_TOKEN = process.env.GRAY_OPS_TOKEN || '';
const TENANT_ID = String(args.tenant || process.env.GRAY_SHADOW_TENANT_ID || 'default');
const TIMEOUT_MS = Number(process.env.GRAY_SHADOW_TIMEOUT_MS) || 15000;
const DRY_RUN = truthy(args['dry-run'] !== undefined ? args['dry-run'] : process.env.GRAY_SHADOW_DRY_RUN);
const CHECK = truthy(args.check !== undefined ? args.check : process.env.GRAY_SHADOW_CHECK);
const EXPORT_DIR = args['export-csv'] || process.env.GRAY_SHADOW_EXPORT_DIR || '';
const EPSILON = Number.isFinite(Number(args.epsilon)) ? Number(args.epsilon) : undefined;

const CONFIG_PATH = args.config || process.env.GRAY_SHADOW_SOURCE_CONFIG || '';
const LEGACY_PRIMARY_URL = process.env.GRAY_SHADOW_PRIMARY_URL || '';
const LEGACY_SHADOW_URL = process.env.GRAY_SHADOW_SHADOW_URL || '';

function log(level, message, extra) {
  const line = {
    ts: new Date().toISOString(),
    level,
    scope: 'gray-shadow-runner',
    message,
    ...(extra || {}),
  };
  console.log(JSON.stringify(line));
}

function fail(message, code = 1) {
  log('error', message, {});
  process.exit(code);
}

function resolvePath(p) {
  if (!p) return p;
  return isAbsolute(p) ? p : resolve(APP_ROOT, p);
}

/** 结算周期窗口：默认最近 N 天，必须 from < to */
function resolveWindow() {
  const toRaw = args.to || process.env.GRAY_SHADOW_WINDOW_TO;
  const to = toRaw ? new Date(toRaw) : new Date();
  if (Number.isNaN(to.getTime())) fail(`--to / GRAY_SHADOW_WINDOW_TO 不是合法时间：${toRaw}`, 2);

  const fromRaw = args.from || process.env.GRAY_SHADOW_WINDOW_FROM;
  let from;
  if (fromRaw) {
    from = new Date(fromRaw);
    if (Number.isNaN(from.getTime())) fail(`--from / GRAY_SHADOW_WINDOW_FROM 不是合法时间：${fromRaw}`, 2);
  } else {
    const days = Number(args.days || process.env.GRAY_SHADOW_WINDOW_DAYS || 30);
    if (!Number.isFinite(days) || days <= 0) fail(`--days 必须是正数，收到：${args.days}`, 2);
    from = new Date(to.getTime() - days * 86400000);
  }
  if (from.getTime() >= to.getTime()) fail('结算窗口非法：--from 必须早于 --to', 2);
  return { from, to };
}

function readConfig() {
  if (!CONFIG_PATH) return null;
  const file = resolvePath(CONFIG_PATH);
  if (!existsSync(file)) fail(`数据源配置不存在：${file}`, 2);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`数据源配置不是合法 JSON：${file} — ${error instanceof Error ? error.message : error}`, 2);
  }
  if (!parsed || typeof parsed !== 'object') fail(`数据源配置格式错误：${file}`, 2);
  return { file, config: parsed };
}

// ============================================================
// 2. 数据源适配：sqlite / postgres / http / file
// ============================================================

function requireDep(name, hint) {
  try {
    return require(name);
  } catch {
    throw new Error(`缺少依赖 ${name}（${hint}）。请在 apps/web 下执行 pnpm install 后重试。`);
  }
}

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function buildPlaceholders(window, dimension) {
  return {
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    tenantId: TENANT_ID,
    dimension,
  };
}

function renderSql(sql, dialect, placeholders) {
  if (!sql || typeof sql !== 'string') throw new Error('数据源缺少 sql 字段');

  if (dialect === 'postgres') {
    const values = [];
    const text = sql.replace(PLACEHOLDER_RE, (_m, name) => {
      if (!(name in placeholders)) throw new Error(`SQL 中未知占位符 {{${name}}}`);
      values.push(placeholders[name]);
      return `$${values.length}`;
    });
    return { sql: text, params: values };
  }

  if (dialect === 'mysql') {
    // mysql2 的位置参数：按出现顺序压栈，统一替换为 ?
    const values = [];
    const text = sql.replace(PLACEHOLDER_RE, (_m, name) => {
      if (!(name in placeholders)) throw new Error(`SQL 中未知占位符 {{${name}}}`);
      values.push(placeholders[name]);
      return '?';
    });
    return { sql: text, params: values };
  }

  const used = new Set();
  const text = sql.replace(PLACEHOLDER_RE, (_m, name) => {
    if (!(name in placeholders)) throw new Error(`SQL 中未知占位符 {{${name}}}`);
    used.add(name);
    return `@${name}`;
  });
  const params = {};
  for (const name of used) params[name] = placeholders[name];
  return { sql: text, params };
}

function renderTemplate(text, placeholders) {
  return String(text).replace(PLACEHOLDER_RE, (_m, name) => {
    if (!(name in placeholders)) throw new Error(`模板中未知占位符 {{${name}}}`);
    return encodeURIComponent(String(placeholders[name]));
  });
}

function renderDeep(value, placeholders) {
  if (typeof value === 'string') return renderTemplate(value, placeholders);
  if (Array.isArray(value)) return value.map((v) => renderDeep(v, placeholders));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderDeep(v, placeholders)]));
  }
  return value;
}

function extractArray(body, dataPath, dimension) {
  let cur = body;
  if (dataPath) {
    for (const seg of String(dataPath).split('.')) {
      cur = cur == null ? undefined : cur[seg];
    }
  }
  if (Array.isArray(cur)) return cur;
  if (Array.isArray(body)) return body;
  // 按维度分组的响应：{ order: [...], inventory: [...], finance: [...] }（兼容旧接口形态）
  if (cur && typeof cur === 'object' && Array.isArray(cur[dimension])) return cur[dimension];
  if (body && typeof body === 'object' && Array.isArray(body[dimension])) return body[dimension];
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.records)) return body.records;
  throw new Error('接口返回不是数组，且未能定位到数组（可用 dataPath 指定路径，或返回按维度分组的对象）');
}

async function withTimeout(fn, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fn(controller.signal);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`${label} 超时（${TIMEOUT_MS}ms）`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonBody(url, spec = {}) {
  return withTimeout(async (signal) => {
    const method = String(spec.method || 'GET').toUpperCase();
    const headers = { accept: 'application/json', ...(spec.headers || {}) };
    const init = { method, headers, signal };
    if (method !== 'GET' && spec.body !== undefined) {
      headers['content-type'] = headers['content-type'] || 'application/json';
      init.body = typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body);
    }
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`拉取失败 ${res.status} ${url}`);
    return res.json();
  }, `拉取 ${url}`);
}

async function fetchHttp(spec, placeholders, dimension) {
  const url = renderTemplate(spec.url, placeholders);
  const body =
    spec.body !== undefined && typeof spec.body !== 'string'
      ? renderDeep(spec.body, placeholders)
      : spec.body;
  const json = await fetchJsonBody(url, { ...spec, body });
  return extractArray(json, spec.dataPath, dimension);
}

async function fetchSqlite(spec, placeholders) {
  const Database = requireDep('better-sqlite3', '直连 SQLite');
  const file = resolvePath(spec.dsn || spec.path);
  if (!file || !existsSync(file)) throw new Error(`SQLite 文件不存在：${file}`);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const { sql, params } = renderSql(spec.sql, 'sqlite', placeholders);
    const stmt = db.prepare(sql);
    return Object.keys(params).length ? stmt.all(params) : stmt.all();
  } finally {
    db.close();
  }
}

async function fetchPostgres(spec, placeholders) {
  const { Client } = requireDep('pg', '直连 PostgreSQL');
  const client = new Client({
    connectionString: spec.dsn || spec.connectionString,
    ...(spec.ssl ? { ssl: spec.ssl } : {}),
  });
  await client.connect();
  try {
    const { sql, params } = renderSql(spec.sql, 'postgres', placeholders);
    const res = params.length ? await client.query(sql, params) : await client.query(sql);
    return res.rows;
  } finally {
    await client.end();
  }
}

async function fetchMysql(spec, placeholders) {
  const mysql = requireDep('mysql2/promise', '直连 MySQL（需先 pnpm add mysql2）');
  const conn = await mysql.createConnection(spec.dsn || spec.connectionString);
  try {
    const { sql, params } = renderSql(spec.sql, 'mysql', placeholders);
    const [rows] = await conn.query(sql, params);
    return rows;
  } finally {
    await conn.end();
  }
}

async function fetchFile(spec, placeholders) {
  const XLSX = requireDep('xlsx', '读取 CSV / Excel');
  const file = resolvePath(spec.path);
  if (!file || !existsSync(file)) throw new Error(`数据文件不存在：${file}`);
  const workbook = XLSX.readFile(file, { cellDates: true, raw: true });
  const sheetName = spec.sheet || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error(`工作表不存在：${sheetName}（可选：${workbook.SheetNames.join(', ')}）`);
  return XLSX.utils.sheet_to_json(sheet, { defval: null, raw: true });
}

async function fetchRows(spec, placeholders, dimension) {
  const type = String(spec.type || '').toLowerCase();
  switch (type) {
    case 'sqlite':
      return fetchSqlite(spec, placeholders);
    case 'postgres':
    case 'pg':
      return fetchPostgres(spec, placeholders);
    case 'mysql':
    case 'mariadb':
      return fetchMysql(spec, placeholders);
    case 'http':
    case 'https':
      return fetchHttp(spec, placeholders, dimension);
    case 'file':
    case 'csv':
    case 'xlsx':
      return fetchFile(spec, placeholders);
    default:
      throw new Error(`不支持的数据源类型：${spec.type}（可选 sqlite / mysql / postgres / http / file）`);
  }
}

// ============================================================
// 3. 行 → ShadowRecord（列映射 + 可选窗口过滤）
// ============================================================

function pickNumber(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function toTimeMs(value) {
  if (value === undefined || value === null || value === '') return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value < 1e12 ? value * 1000 : value;
  const text = String(value).trim();
  if (/^\d{10,13}$/.test(text)) {
    const n = Number(text);
    return text.length <= 10 ? n * 1000 : n;
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}

function toRecords(rows, spec, dimension, window) {
  const keyColumn = spec.keyColumn || 'key';
  const keyColumns = Array.isArray(spec.keyColumns) ? spec.keyColumns : null;
  const separator = spec.keySeparator || '::';
  const quantityColumn = spec.quantityColumn || 'quantity';
  const amountColumn = spec.amountColumn || 'amount';
  const timeColumn = spec.timeColumn;
  const keyPrefix = spec.keyPrefix || '';

  const filterByTime = Boolean(timeColumn) && String(spec.type || '').toLowerCase() !== 'http';
  const fromMs = window.from.getTime();
  const toMs = window.to.getTime();

  const records = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;

    if (filterByTime) {
      const ts = toTimeMs(row[timeColumn]);
      if (ts === null || ts < fromMs || ts >= toMs) continue;
    }

    let key;
    if (keyColumns) {
      const parts = keyColumns.map((c) => (row[c] === undefined || row[c] === null ? '' : String(row[c])));
      if (parts.some((p) => p === '')) continue;
      key = parts.join(separator);
    } else {
      const raw = row[keyColumn];
      if (raw === undefined || raw === null || raw === '') continue;
      key = String(raw);
    }

    records.push({
      key: `${keyPrefix}${key}`,
      dimension,
      quantity: pickNumber(row[quantityColumn]),
      amount: pickNumber(row[amountColumn]),
    });
  }
  return records;
}

// ============================================================
// 4. 逐笔比对（镜像 src/lib/gray/shadow.ts#compareShadowRecords）
//    仅用于 --dry-run 试跑预览；正式判定以服务端返回为准。
// ============================================================

const DEFAULT_EPSILON = 1e-6;

function round4(n) {
  return Math.round((n + Number.EPSILON) * 1e4) / 1e4;
}

function previewCompare(primary, shadow, dimension, epsilon) {
  const eps = Number.isFinite(epsilon) ? epsilon : DEFAULT_EPSILON;
  const primaryMap = new Map();
  for (const r of primary) if (r?.key) primaryMap.set(String(r.key), r);
  const shadowMap = new Map();
  for (const r of shadow) if (r?.key) shadowMap.set(String(r.key), r);

  const keys = new Set([...primaryMap.keys(), ...shadowMap.keys()]);
  const diffs = [];
  const byType = { missing_in_shadow: 0, missing_in_primary: 0, value_mismatch: 0 };
  let matchedCount = 0;

  const num = (v) => (v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Number(v));
  const differs = (a, b) => {
    if (a === null && b === null) return false;
    if (a === null || b === null) return true;
    return Math.abs(a - b) > eps;
  };

  for (const key of keys) {
    const p = primaryMap.get(key);
    const s = shadowMap.get(key);
    const pQty = num(p?.quantity);
    const sQty = num(s?.quantity);
    const pAmt = num(p?.amount);
    const sAmt = num(s?.amount);
    const quantityDiff = round4((pQty ?? 0) - (sQty ?? 0));
    const amountDiff = round4((pAmt ?? 0) - (sAmt ?? 0));

    let diff = null;
    if (!s) {
      diff = {
        key, dimension, type: 'missing_in_shadow',
        primaryQuantity: pQty, shadowQuantity: null, quantityDiff,
        primaryAmount: pAmt, shadowAmount: null, amountDiff,
        detail: `主路径存在但新系统缺失：${key}`,
      };
    } else if (!p) {
      diff = {
        key, dimension, type: 'missing_in_primary',
        primaryQuantity: null, shadowQuantity: sQty, quantityDiff,
        primaryAmount: null, shadowAmount: sAmt, amountDiff,
        detail: `新系统多记但主路径没有：${key}`,
      };
    } else if (differs(pQty, sQty) || differs(pAmt, sAmt)) {
      diff = {
        key, dimension, type: 'value_mismatch',
        primaryQuantity: pQty, shadowQuantity: sQty, quantityDiff,
        primaryAmount: pAmt, shadowAmount: sAmt, amountDiff,
        detail: `数值不一致：${key}（数量差 ${quantityDiff}，金额差 ${amountDiff}）`,
      };
    }

    if (diff) {
      diffs.push(diff);
      byType[diff.type]++;
    } else {
      matchedCount++;
    }
  }

  const union = keys.size;
  return {
    dimension,
    primaryCount: primaryMap.size,
    shadowCount: shadowMap.size,
    matchedCount,
    diffCount: diffs.length,
    diffRate: union === 0 ? 0 : round4((diffs.length / union) * 100),
    byType,
    diffs,
  };
}

// ============================================================
// 5. CSV 导出
// ============================================================

function csvCell(value) {
  if (value === undefined || value === null) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(columns, rows) {
  const lines = [columns.join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}

function exportDiffs(result, dir, stamp) {
  const diffs = (result.diffs || []).map((d) => ({ ...d, typeLabel: DIFF_TYPE_LABELS[d.type] || d.type }));
  const file = resolve(dir, `shadow-diff-${result.dimension}-${stamp}.csv`);
  writeFileSync(file, '\uFEFF' + toCsv(DIFF_COLUMNS, diffs), 'utf8');
  log('info', '差异明细已导出', { dimension: result.dimension, rows: diffs.length, file });
  return file;
}

// ============================================================
// 6. 服务端调用
// ============================================================

async function postJson(path, payload) {
  return withTimeout(async (signal) => {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        'x-gray-ops-token': OPS_TOKEN,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    if (!res.ok) {
      const message = body?.error || body?.message || res.statusText;
      throw new Error(`${path} 返回 ${res.status}：${typeof message === 'string' ? message : JSON.stringify(message)}`);
    }
    return body;
  }, `POST ${path}`);
}

// ============================================================
// 7. 主流程
// ============================================================

function normalizeSpec(raw, dimension) {
  if (!raw) return null;
  if (typeof raw === 'string') return { type: 'http', url: raw, dimension };
  return { dimension, ...raw };
}

async function collectSide(specs, window, side) {
  const byDimension = {};
  for (const [dimension, raw] of Object.entries(specs)) {
    const spec = normalizeSpec(raw, dimension);
    if (!spec) continue;
    const placeholders = buildPlaceholders(window, dimension);
    let rows;
    try {
      rows = await fetchRows(spec, placeholders, dimension);
    } catch (error) {
      throw new Error(`${side} 侧「${DIMENSION_LABELS[dimension] || dimension}」取数失败：${error instanceof Error ? error.message : error}`);
    }
    byDimension[dimension] = toRecords(rows, spec, dimension, window);
    log('info', '取数完成', {
      side,
      dimension,
      type: spec.type,
      rows: Array.isArray(rows) ? rows.length : 0,
      records: byDimension[dimension].length,
    });
  }
  return byDimension;
}

async function runDimension(dimension, primary, shadow, note) {
  if (primary.length === 0 && shadow.length === 0) {
    log('warn', '该维度两侧均无数据，跳过（避免产生 0 差异的假阳性）', { dimension });
    return null;
  }

  if (DRY_RUN) {
    const preview = previewCompare(primary, shadow, dimension, EPSILON);
    log('info', '试跑预览（未落库；最终判定以服务端为准）', {
      dimension,
      primaryCount: preview.primaryCount,
      shadowCount: preview.shadowCount,
      matchedCount: preview.matchedCount,
      diffCount: preview.diffCount,
      diffRate: preview.diffRate,
      byType: preview.byType,
    });
    return preview;
  }

  const res = await postJson('/api/gray/shadow', {
    dimension,
    primary,
    shadow,
    note,
    epsilon: EPSILON,
  });
  const result = res?.data?.result ?? {};
  log('info', '影子比对已落库', {
    dimension,
    primaryCount: result.primaryCount,
    shadowCount: result.shadowCount,
    diffCount: result.diffCount,
    diffRate: result.diffRate,
    runId: res?.data?.run?.id,
  });
  return { ...result, dimension };
}

function printSummary(results, window) {
  const rows = results.filter(Boolean);
  const lines = [
    '',
    '================ 影子双跑汇总 ================',
    `窗口：${window.from.toISOString()}  ~  ${window.to.toISOString()}`,
    `模式：${DRY_RUN ? '试跑（未落库）' : '正式（已落库）'}`,
    '维度      主路径   影子    匹配    差异   差异率',
  ];
  let unionSum = 0;
  let diffSum = 0;
  for (const r of rows) {
    // 并集 = 匹配笔数 + 差异笔数（与 src/lib/gray/shadow.ts#aggregateShadowDiffRate 同口径）
    const union = (r.matchedCount || 0) + (r.diffCount || 0);
    unionSum += union;
    diffSum += r.diffCount || 0;
    lines.push(
      `${(DIMENSION_LABELS[r.dimension] || r.dimension).padEnd(8, ' ')}` +
        `${String(r.primaryCount ?? 0).padStart(6, ' ')}` +
        `${String(r.shadowCount ?? 0).padStart(7, ' ')}` +
        `${String(r.matchedCount ?? 0).padStart(8, ' ')}` +
        `${String(r.diffCount ?? 0).padStart(7, ' ')}` +
        `${String(r.diffRate ?? 0).padStart(9, ' ')}%`
    );
    if (r.byType) {
      lines.push(
        `         其中 漏记=${r.byType.missing_in_shadow} 多记=${r.byType.missing_in_primary} 数值不一致=${r.byType.value_mismatch}`
      );
    }
  }
  const aggregate = unionSum === 0 ? 0 : round4((diffSum / unionSum) * 100);
  lines.push(`合并差异率（按并集加权）：${aggregate}%`);
  lines.push('==============================================');
  lines.push('');
  process.stdout.write(lines.join('\n') + '\n');
}

function printCheckReport(dimensions, primaryAll, shadowAll, window) {
  const lines = [
    '',
    '=========== 数据源预检（--check）===========',
    `窗口：${window.from.toISOString()}  ~  ${window.to.toISOString()}`,
    `租户：${TENANT_ID}`,
  ];
  let problems = 0;
  for (const dimension of dimensions) {
    const label = DIMENSION_LABELS[dimension] || dimension;
    const p = primaryAll[dimension] || [];
    const s = shadowAll[dimension] || [];
    const stat = (arr) =>
      `记录数=${arr.length} 带金额=${arr.filter((r) => r.amount !== undefined).length} 带数量=${arr.filter((r) => r.quantity !== undefined).length}`;
    lines.push(`[${label}]`);
    lines.push(`  主路径  ${stat(p)}`);
    lines.push(`  影子    ${stat(s)}`);
    lines.push(`  主路径键样例：${p.slice(0, 3).map((r) => r.key).join(', ') || '(空)'}`);
    if (p.length === 0) {
      lines.push('  ⚠ 主路径无数据：检查 --from/--to 窗口，或 SQL 的时间列与时间格式');
      problems++;
    } else if (p.every((r) => r.amount === undefined && r.quantity === undefined)) {
      lines.push('  ⚠ 主路径金额与数量全为空：检查金额/数量列名映射');
      problems++;
    }
    if (s.length === 0) {
      lines.push('  ⚠ 影子路径无数据：确认 ZAEP 库是否已写入该维度数据');
      problems++;
    }
  }
  lines.push(problems === 0 ? '结论：数据源连接与取数正常' : `结论：发现 ${problems} 处可疑点，先修正再正式跑`);
  lines.push('===========================================');
  lines.push('');
  process.stdout.write(lines.join('\n') + '\n');
}

async function main() {
  const window = resolveWindow();
  const loaded = readConfig();

  let primarySpecs;
  let shadowSpecs;
  let dimensions;

  if (loaded) {
    primarySpecs = loaded.config.primary || {};
    shadowSpecs = loaded.config.shadow || {};
    const configured = [...new Set([...Object.keys(primarySpecs), ...Object.keys(shadowSpecs)])];
    const requested = splitList(args.dimensions || process.env.GRAY_SHADOW_DIMENSIONS);
    dimensions = requested.length > 0 ? requested : configured;
    log('info', '装载真实数据源配置', { file: loaded.file, dimensions });
  } else {
    if (!LEGACY_PRIMARY_URL || !LEGACY_SHADOW_URL) {
      fail(
        '未提供数据源：请用 --config / GRAY_SHADOW_SOURCE_CONFIG 指定 sources.json，' +
          '或配置 GRAY_SHADOW_PRIMARY_URL + GRAY_SHADOW_SHADOW_URL 走接口取数',
        2
      );
    }
    dimensions = splitList(args.dimensions || process.env.GRAY_SHADOW_DIMENSIONS);
    if (dimensions.length === 0) dimensions = [...KNOWN_DIMENSIONS];
    primarySpecs = Object.fromEntries(dimensions.map((d) => [d, { type: 'http', url: LEGACY_PRIMARY_URL }]));
    shadowSpecs = Object.fromEntries(dimensions.map((d) => [d, { type: 'http', url: LEGACY_SHADOW_URL }]));
    log('warn', '未提供 sources.json，回退到接口取数模式（GRAY_SHADOW_*_URL）', { dimensions });
  }

  if (!DRY_RUN && !CHECK && !OPS_TOKEN) {
    fail('缺少 GRAY_OPS_TOKEN，机器调用无法通过鉴权（试跑可加 --dry-run / --check）', 2);
  }

  for (const d of dimensions) {
    if (!KNOWN_DIMENSIONS.includes(d)) log('warn', '维度名不在已知集合内，服务端可能拒绝', { dimension: d });
    if (!primarySpecs[d]) log('warn', '主路径缺少该维度数据源，将视为空集', { dimension: d });
    if (!shadowSpecs[d]) log('warn', '影子路径缺少该维度数据源，将视为空集', { dimension: d });
  }

  log('info', '本轮开始', {
    windowFrom: window.from.toISOString(),
    windowTo: window.to.toISOString(),
    dimensions,
    tenantId: TENANT_ID,
    dryRun: DRY_RUN,
    baseUrl: BASE_URL,
  });

  const primaryAll = await collectSide(primarySpecs, window, 'primary');
  const shadowAll = await collectSide(shadowSpecs, window, 'shadow');

  if (CHECK) {
    printCheckReport(dimensions, primaryAll, shadowAll, window);
    log('info', '数据源预检完成（未比对、未落库）', { dimensions: dimensions.length });
    process.exit(0);
  }

  const note =
    typeof args.note === 'string'
      ? args.note
      : `影子双跑 ${new Date().toISOString()}（窗口 ${window.from.toISOString()} ~ ${window.to.toISOString()}）`;

  const results = [];
  for (const dimension of dimensions) {
    const result = await runDimension(
      dimension,
      primaryAll[dimension] || [],
      shadowAll[dimension] || [],
      note
    );
    if (result) results.push(result);
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  if (EXPORT_DIR) {
    const dir = resolvePath(EXPORT_DIR);
    mkdirSync(dir, { recursive: true });
    for (const result of results) exportDiffs(result, dir, stamp);
  }

  if (!DRY_RUN) {
    const metrics = await postJson('/api/gray/metrics', { tenantId: TENANT_ID, apply: false });
    log('info', '指标快照已采集', {
      tenantId: TENANT_ID,
      verdict: metrics?.data?.gate?.verdict,
      decision: metrics?.data?.decision?.action,
    });
  }

  if (args.summary || DRY_RUN) printSummary(results, window);

  log('info', '本轮影子双跑完成', { dimensions: results.length, dryRun: DRY_RUN });
}

main().catch((error) => {
  log('error', '影子双跑作业失败', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
