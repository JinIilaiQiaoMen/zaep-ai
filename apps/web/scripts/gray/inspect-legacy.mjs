#!/usr/bin/env node
/**
 * 老系统数据源探查工具（影子双跑接线第一步）
 *
 * 作用：连上老系统（自建/第三方 ERP 的库），把「有哪些表、每张表有哪些列、各有多少行、
 * 长什么样」列清楚，再用启发式规则猜出订单 / 库存 / 结算三个维度的主键、金额、时间列，
 * 并直接生成一份可用的 sources.json 草稿（primary 指向老系统，shadow 指向 ZAEP）。
 *
 * 只读：SQLite 以 readonly 打开；MySQL/PG 只发 SELECT，绝不写老系统。
 *
 * 用法：
 *   # 1) 探查老系统库并生成草稿（推荐先看报告，再决定是否 --out 落盘）
 *   node scripts/gray/inspect-legacy.mjs --dsn /path/to/legacy-erp.db
 *   node scripts/gray/inspect-legacy.mjs --dsn "mysql://user:pass@127.0.0.1:3306/erp"
 *   node scripts/gray/inspect-legacy.mjs --dsn "postgres://user:pass@127.0.0.1:5432/erp"
 *
 *   # 2) 确认无误后落盘，再跑预检
 *   node scripts/gray/inspect-legacy.mjs --dsn ... --out scripts/gray/sources.json
 *   node scripts/gray-shadow-runner.mjs --config scripts/gray/sources.json --check
 *
 * 常用参数：
 *   --type <sqlite|mysql|postgres>  未给则按 DSN 自动判断
 *   --tables <a,b,c>                只探查指定表
 *   --sample <n>                    每表抽样行数，默认 3（0 表示不抽样）
 *   --shadow-dsn <path|url>         ZAEP 侧库，默认 data/zaep.db
 *   --tenant <id>                   注入 {{tenantId}}，默认 default
 *   --out <path>                    把 sources.json 草稿写到该路径（默认只打印）
 *   --json                          额外输出机器可读的完整探查结果
 *   --help
 *
 * 注意：本工具只负责「猜 + 生成草稿」，生成的列映射务必人工复核（尤其金额/时间列），
 *       再用 runner 的 --check 验证取数是否正常。
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(SCRIPT_DIR, '..', '..');

// ============================================================
// 参数
// ============================================================

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.help || args.h) {
  process.stdout.write(
    [
      '老系统数据源探查工具',
      '',
      '  --dsn <path|url>        老系统库连接串（必填）',
      '  --type <sqlite|mysql|postgres>  未给则按 DSN 自动判断',
      '  --tables <a,b,c>        只探查指定表',
      '  --sample <n>            每表抽样行数，默认 3',
      '  --shadow-dsn <path|url> ZAEP 侧库，默认 data/zaep.db',
      '  --tenant <id>           默认 default',
      '  --out <path>            写出 sources.json 草稿',
      '  --json                  额外输出完整探查结果（JSON）',
      '  --help',
      '',
    ].join('\n')
  );
  process.exit(0);
}

const DSN = args.dsn;
if (!DSN || DSN === true) {
  process.stderr.write('缺少 --dsn。示例：--dsn data/legacy-erp.db 或 --dsn "mysql://user:pass@127.0.0.1:3306/erp"\n');
  process.exit(2);
}

const SAMPLE_N = Number.isFinite(Number(args.sample)) ? Number(args.sample) : 3;
const TENANT_ID = String(args.tenant || 'default');
const SHADOW_DSN = String(args['shadow-dsn'] || 'data/zaep.db');
const OUT_PATH = args.out && args.out !== true ? String(args.out) : '';
const EMIT_JSON = Boolean(args.json);
const ONLY_TABLES = args.tables && args.tables !== true
  ? String(args.tables).split(',').map((s) => s.trim()).filter(Boolean)
  : null;

function resolvePath(p) {
  return isAbsolute(p) ? p : resolve(APP_ROOT, p);
}

function detectDialect(dsn, explicit) {
  if (explicit && explicit !== true) {
    const t = String(explicit).toLowerCase();
    if (t === 'pg') return 'postgres';
    if (t === 'mariadb') return 'mysql';
    return t;
  }
  const s = String(dsn).toLowerCase();
  if (s.startsWith('postgres://') || s.startsWith('postgresql://')) return 'postgres';
  if (s.startsWith('mysql://') || s.startsWith('mariadb://')) return 'mysql';
  if (/\.(db|sqlite|sqlite3)$/.test(s)) return 'sqlite';
  if (existsSync(resolvePath(dsn))) return 'sqlite';
  return '';
}

function requireDep(name, hint) {
  try {
    return require(name);
  } catch {
    throw new Error(`缺少依赖 ${name}（${hint}）。请在 apps/web 下执行 pnpm install 后重试。`);
  }
}

// ============================================================
// 各库的只读适配器：listTables / listColumns / countRows / sampleRows
// ============================================================

async function openSqlite(dsn) {
  const Database = requireDep('better-sqlite3', '直连 SQLite');
  const file = resolvePath(dsn);
  if (!existsSync(file)) throw new Error(`SQLite 文件不存在：${file}`);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  return {
    dialect: 'sqlite',
    listTables: async () =>
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all()
        .map((r) => r.name),
    listColumns: async (table) =>
      db.prepare(`PRAGMA table_info("${table.replace(/"/g, '""')}")`).all().map((c) => ({ name: c.name, type: c.type || '' })),
    countRows: async (table) => db.prepare(`SELECT COUNT(*) c FROM "${table.replace(/"/g, '""')}"`).get().c,
    sampleRows: async (table, n) => db.prepare(`SELECT * FROM "${table.replace(/"/g, '""')}" LIMIT ${Number(n) || 0}`).all(),
    close: async () => db.close(),
  };
}

async function openMysql(dsn) {
  const mysql = requireDep('mysql2/promise', '直连 MySQL（需先 pnpm add mysql2）');
  const conn = await mysql.createConnection(dsn);
  const q = (sql, params) => conn.query(sql, params).then(([rows]) => rows);
  return {
    dialect: 'mysql',
    listTables: async () => (await q('SHOW TABLES')).map((r) => Object.values(r)[0]),
    listColumns: async (table) =>
      (
        await q(
          'SELECT COLUMN_NAME AS name, DATA_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
          [table]
        )
      ).map((c) => ({ name: c.name, type: c.type || '' })),
    countRows: async (table) => Number(Object.values((await q(`SELECT COUNT(*) AS c FROM \`${table.replace(/`/g, '``')}\``))[0])[0]),
    sampleRows: async (table, n) => q(`SELECT * FROM \`${table.replace(/`/g, '``')}\` LIMIT ${Number(n) || 0}`),
    close: async () => conn.end(),
  };
}

async function openPostgres(dsn) {
  const { Client } = requireDep('pg', '直连 PostgreSQL');
  const client = new Client({ connectionString: dsn });
  await client.connect();
  const q = (sql, params) => client.query(sql, params).then((r) => r.rows);
  return {
    dialect: 'postgres',
    listTables: async () =>
      (
        await q(
          "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name"
        )
      ).map((r) => r.table_name),
    listColumns: async (table) =>
      (
        await q(
          'SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position',
          ['public', table]
        )
      ).map((c) => ({ name: c.name, type: c.type || '' })),
    countRows: async (table) => Number((await q(`SELECT COUNT(*) AS c FROM "${table.replace(/"/g, '""')}"`))[0].c),
    sampleRows: async (table, n) => q(`SELECT * FROM "${table.replace(/"/g, '""')}" LIMIT ${Number(n) || 0}`),
    close: async () => client.end(),
  };
}

async function openAdapter(dsn, dialect) {
  if (dialect === 'sqlite') return openSqlite(dsn);
  if (dialect === 'mysql') return openMysql(dsn);
  if (dialect === 'postgres') return openPostgres(dsn);
  throw new Error(`不支持的库类型：${dialect || '(未识别)'}（可用 --type sqlite|mysql|postgres 指定）`);
}

// ============================================================
// 启发式列映射
// ============================================================

const NOISE_TABLES = /^(_|sqlite_|alembic|migrations?$|schema_)/i;

// 表名用「包含」匹配：老系统普遍带 t_ / tb_ / erp_ 前缀，锚定 ^order 会漏掉 t_order_main
const TABLE_HINTS = {
  order: [/order/i, /sales/i, /trade/i, /订单/, /^so_/i],
  inventory: [/stock/i, /inventory/i, /ledger/i, /库存/, /流水/, /warehouse/i, /wms/i],
  finance: [/settle/i, /结算/, /finance/i, /财务/, /recon/i, /bill/i, /账单/],
};

const COL_HINTS = {
  orderKey: [/order_?no$/i, /order_?number$/i, /^order_?id$/i, /^so_?no$/i, /订单号/, /订单编号/, /单号/],
  settleKey: [/settle_?no$/i, /settlement_?number$/i, /settlement_?no$/i, /结算单号/, /^bill_?no$/i, /^recon_?no$/i],
  amount: [/total_?amount$/i, /pay_?amount$/i, /^amount$/i, /total_?price$/i, /^total$/i, /金额/, /总额/, /应收/],
  qty: [/^qty$/i, /quantity$/i, /^num$/i, /数量/, /stock_?qty/i],
  sku: [/^sku$/i, /sku_?no$/i, /item_?no$/i, /product_?no$/i, /商品编码/, /货号/, /goods_?no$/i],
  warehouse: [/warehouse_?id$/i, /^warehouse$/i, /wh_?id$/i, /仓库/],
  time: [
    /created_?at$/i, /create_?time$/i, /^created$/i, /occurred_?at$/i, /^occurred$/i,
    /settled_?at$/i, /settle_?time$/i, /结算时间/, /下单时间/, /_at$/i, /_time$/i, /时间/,
  ],
};

function findCol(columns, patterns, exclude = []) {
  for (const p of patterns) {
    const hit = columns.find((c) => p.test(c.name) && !exclude.includes(c.name));
    if (hit) return hit;
  }
  return null;
}

function scoreTable(tableName, columns, dimension, rowCount) {
  const has = (patterns) => Boolean(findCol(columns, patterns));
  let score = 0;
  if (TABLE_HINTS[dimension].some((p) => p.test(tableName))) score += 2;
  // 金额 / 数量 / 时间 是比对的必备列，权重必须高于表名与主键，
  // 否则会出现「order_item 与 t_order_main 同分、按字母序选中没有金额时间的明细表」这类错选。
  if (dimension === 'order') {
    if (has(COL_HINTS.orderKey)) score += 2;
    if (has(COL_HINTS.amount)) score += 3;
    if (has(COL_HINTS.time)) score += 3;
  } else if (dimension === 'inventory') {
    if (has(COL_HINTS.sku)) score += 3;
    if (has(COL_HINTS.qty)) score += 3;
    if (has(COL_HINTS.warehouse)) score += 1;
    if (has(COL_HINTS.time)) score += 2;
  } else {
    if (has(COL_HINTS.settleKey)) score += 3;
    if (has(COL_HINTS.amount)) score += 3;
    if (has(COL_HINTS.time)) score += 3;
  }
  // 有数据的表优先（事实表通常有数据，配置/字典表没有）
  if (Number(rowCount) > 0) score += 1;
  return score;
}

function suggestMapping(dimension, tableName, columns) {
  if (dimension === 'inventory') {
    const sku = findCol(columns, COL_HINTS.sku);
    const wh = findCol(columns, COL_HINTS.warehouse);
    return {
      table: tableName,
      keyColumns: [sku?.name, wh?.name].filter(Boolean),
      keyColumn: sku?.name || null,
      quantityColumn: findCol(columns, COL_HINTS.qty)?.name || null,
      timeColumn: findCol(columns, COL_HINTS.time)?.name || null,
    };
  }
  const key = findCol(columns, dimension === 'finance' ? COL_HINTS.settleKey : COL_HINTS.orderKey);
  return {
    table: tableName,
    keyColumns: null,
    keyColumn: key?.name || null,
    amountColumn: findCol(columns, COL_HINTS.amount)?.name || null,
    timeColumn: findCol(columns, COL_HINTS.time)?.name || null,
  };
}

// ============================================================
// SQL 生成（方言正确）
// ============================================================

function quoteId(name, dialect) {
  if (dialect === 'mysql') return '`' + String(name).replace(/`/g, '``') + '`';
  return '"' + String(name).replace(/"/g, '""') + '"';
}

function concatKey(parts, dialect) {
  if (dialect === 'mysql') return `CONCAT(${parts.join(", '::', ")})`;
  return parts.join(" || '::' || ");
}

/** MySQL 的 'YYYY-MM-DDTHH:MM:SS.sssZ' 直接与 DATETIME 比较可能解析异常，用 STR_TO_DATE 显式归一化 */
function timePredicate(colExpr, dialect, colType, placeholder, op) {
  const t = String(colType || '').toLowerCase();
  if (dialect === 'mysql' && /date|time/.test(t)) {
    return `${colExpr} ${op} STR_TO_DATE({{${placeholder}}}, '%Y-%m-%dT%H:%i:%s.%fZ')`;
  }
  return `${colExpr} ${op} {{${placeholder}}}`;
}

function buildSql(dimension, mapping, columns, dialect) {
  const q = (n) => quoteId(n, dialect);
  const table = q(mapping.table);
  const timeCol = mapping.timeColumn;
  const timeMeta = columns.find((c) => c.name === timeCol);
  const window = timeCol
    ? `${timePredicate(q(timeCol), dialect, timeMeta?.type, 'from', '>=')} AND ${timePredicate(q(timeCol), dialect, timeMeta?.type, 'to', '<')}`
    : '1=1';

  const warnings = [];
  if (!timeCol) warnings.push('未找到时间列，已用 1=1 兜底：将无法按结算窗口取数，请手工补时间列');
  if (dialect === 'mysql' && timeMeta && /int|decimal|float|double/.test(String(timeMeta.type).toLowerCase())) {
    warnings.push(`时间列 ${timeCol} 是数值型（疑似时间戳），窗口比较可能不准，请人工确认`);
  }

  if (dimension === 'inventory') {
    const keys = mapping.keyColumns;
    if (!keys || keys.length === 0) {
      warnings.push('未找到 sku / 仓库列，无法构造库存主键');
      return { sql: null, warnings };
    }
    if (keys.length < 2) warnings.push('库存主键缺少仓库列，仅按 sku 聚合，可能跨仓合并，请确认');
    const keyExpr = concatKey(keys.map(q), dialect);
    const qtyCol = mapping.quantityColumn;
    if (!qtyCol) warnings.push('未找到数量列，库存将无法比对');
    const groupBy = keys.map(q).join(', ');
    const sql =
      `SELECT ${keyExpr} AS key, SUM(${qtyCol ? q(qtyCol) : '0'}) AS quantity ` +
      `FROM ${table} WHERE ${window} GROUP BY ${groupBy}`;
    return { sql, warnings };
  }

  if (!mapping.keyColumn) {
    warnings.push(`未找到${dimension === 'finance' ? '结算单号' : '订单号'}列，无法构造主键`);
    return { sql: null, warnings };
  }
  if (!mapping.amountColumn) warnings.push('未找到金额列，该维度将只比条数不比金额');
  const sql =
    `SELECT ${q(mapping.keyColumn)} AS key, ${mapping.amountColumn ? q(mapping.amountColumn) : 'NULL'} AS amount ` +
    `FROM ${table} WHERE ${window}`;
  return { sql, warnings };
}

// ZAEP 侧固定 schema（见 src/storage/migrations/index.ts）
function buildShadowSide(shadowDsn) {
  return {
    order: {
      type: 'sqlite',
      dsn: shadowDsn,
      sql: 'SELECT orderNumber AS key, totalAmount AS amount FROM sales_orders WHERE createdAt >= {{from}} AND createdAt < {{to}}',
    },
    inventory: {
      type: 'sqlite',
      dsn: shadowDsn,
      sql: "SELECT sku || '::' || warehouseId AS key, SUM(quantity) AS quantity FROM inventory_ledger WHERE occurredAt >= {{from}} AND occurredAt < {{to}} GROUP BY sku, warehouseId",
    },
    finance: {
      type: 'sqlite',
      dsn: shadowDsn,
      sql: 'SELECT settlementNumber AS key, totalAmount AS amount FROM settlements WHERE settledAt >= {{from}} AND settledAt < {{to}}',
    },
  };
}

// ============================================================
// 主流程
// ============================================================

function fmtCell(v, max = 40) {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString() : String(v);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

async function main() {
  const dialect = detectDialect(DSN, args.type);
  if (!dialect) {
    process.stderr.write(`无法识别 DSN 类型：${DSN}\n请用 --type sqlite|mysql|postgres 明确指定。\n`);
    process.exit(2);
  }

  process.stdout.write(`\n连接 ${dialect}：${DSN}\n`);
  const db = await openAdapter(DSN, dialect);

  try {
    let tables = await db.listTables();
    if (ONLY_TABLES) tables = tables.filter((t) => ONLY_TABLES.includes(t));
    tables = tables.filter((t) => !NOISE_TABLES.test(t));

    const schema = [];
    for (const table of tables) {
      const columns = await db.listColumns(table);
      let count = null;
      let sample = [];
      try { count = await db.countRows(table); } catch { count = null; }
      if (SAMPLE_N > 0) {
        try { sample = await db.sampleRows(table, SAMPLE_N); } catch { sample = []; }
      }
      schema.push({ table, columns, count, sample });
    }

    // 表清单
    process.stdout.write(`\n共 ${schema.length} 张表：\n`);
    for (const s of schema) {
      process.stdout.write(
        `  ${s.table.padEnd(28, ' ')} 行数=${String(s.count ?? '?').padStart(8, ' ')}  列数=${s.columns.length}\n`
      );
    }

    // 每张表列与抽样
    process.stdout.write('\n---- 列与抽样 ----\n');
    for (const s of schema) {
      process.stdout.write(`\n[${s.table}] 行数=${s.count ?? '?'}\n`);
      process.stdout.write(`  列：${s.columns.map((c) => `${c.name}(${c.type || '?'})`).join(', ')}\n`);
      for (const row of s.sample) {
        const pairs = Object.entries(row).map(([k, v]) => `${k}=${fmtCell(v)}`);
        process.stdout.write(`  · ${pairs.join(' | ')}\n`);
      }
    }

    // 维度映射建议
    const suggestions = {};
    process.stdout.write('\n---- 维度映射建议（启发式，务必人工复核）----\n');
    for (const dimension of ['order', 'inventory', 'finance']) {
      const scored = schema
        .map((s) => ({ ...s, score: scoreTable(s.table, s.columns, dimension, s.count) }))
        .sort((a, b) => b.score - a.score || Number(b.count || 0) - Number(a.count || 0));
      const best = scored[0];
      if (!best || best.score <= 0) {
        process.stdout.write(`  [${dimension}] 未找到候选表，请手工指定\n`);
        continue;
      }
      const mapping = suggestMapping(dimension, best.table, best.columns);
      const built = buildSql(dimension, mapping, best.columns, dialect);
      suggestions[dimension] = { ...mapping, sql: built.sql, warnings: built.warnings };

      process.stdout.write(`  [${dimension}] → 表 ${best.table}（得分 ${best.score}）\n`);
      process.stdout.write(`      主键=${mapping.keyColumns ? mapping.keyColumns.join(' + ') : mapping.keyColumn}\n`);
      if (dimension === 'inventory') process.stdout.write(`      数量列=${mapping.quantityColumn}  时间列=${mapping.timeColumn}\n`);
      else process.stdout.write(`      金额列=${mapping.amountColumn}  时间列=${mapping.timeColumn}\n`);
      if (built.sql) process.stdout.write(`      SQL：${built.sql}\n`);
      for (const w of built.warnings) process.stdout.write(`      ⚠ ${w}\n`);
      const alt = scored[1];
      if (alt && alt.score > 0) process.stdout.write(`      备选：${alt.table}（得分 ${alt.score}）\n`);
    }

    // 生成 sources.json 草稿
    const primary = {};
    for (const dimension of ['order', 'inventory', 'finance']) {
      const s = suggestions[dimension];
      if (s && s.sql) {
        primary[dimension] = { type: dialect, dsn: DSN, sql: s.sql };
      }
    }
    const draft = {
      _generatedBy: 'scripts/gray/inspect-legacy.mjs',
      _generatedAt: new Date().toISOString(),
      _note: 'primary 由探查工具按启发式生成，务必人工复核列映射；确认后跑 runner --check 验证取数。',
      primary,
      shadow: buildShadowSide(SHADOW_DSN),
    };

    process.stdout.write('\n---- sources.json 草稿 ----\n');
    process.stdout.write(JSON.stringify(draft, null, 2) + '\n');

    if (OUT_PATH) {
      const file = resolvePath(OUT_PATH);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(draft, null, 2) + '\n', 'utf8');
      process.stdout.write(`\n已写出：${file}\n`);
      process.stdout.write('下一步：node scripts/gray-shadow-runner.mjs --config ' + OUT_PATH + ' --check\n');
    } else {
      process.stdout.write('\n（未指定 --out，草稿仅打印，未落盘）\n');
    }

    if (EMIT_JSON) {
      process.stdout.write('\n---- 完整探查结果（JSON）----\n');
      process.stdout.write(JSON.stringify({ dialect, dsn: DSN, tenantId: TENANT_ID, schema, suggestions, draft }, null, 2) + '\n');
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  process.stderr.write(`探查失败：${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});