/**
 * 只读数据源访问层
 *
 * 约束：
 *  - 源目录（apps/web/data 或冻结快照）只读：SQLite 以 readonly + fileMustExist 打开，
 *    JSON/对象文件只读读取，绝不写回；
 *  - 复用 scripts/migration-source.mjs 的 classifySourcePath 做源分类，
 *    未知源文件一律报错（dry-run 失败），不得静默跳过；
 *  - 提供文件 SHA-256 清单与聚合树 hash，用于「源数据只读」证明；
 *  - 快照根目录的 manifest.json 是快照工具产物，显式排除。
 */

import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
// 复用 p1 的源分类器（只读，不改其行为）
import { classifySourcePath } from '../migration-source.mjs';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

/** 快照工具生成的清单文件（不是业务数据） */
export const SNAPSHOT_MANIFEST_FILE = 'manifest.json';
const MAIN_SQLITE = 'zaep.db';
const VECTOR_SQLITE = 'vector-store.db';

/** 源目录不存在或不是目录 */
export class SourceAccessError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SourceAccessError';
  }
}

function normalizePath(fileName) {
  return String(fileName).replaceAll('\\', '/').replace(/^\.\//, '');
}

/** 在 classifySourcePath 基础上补充快照工具产物 / 基线报告的显式排除 */
export function classifySourceEntry(fileName) {
  const normalized = normalizePath(fileName);
  if (normalized === SNAPSHOT_MANIFEST_FILE) {
    return { action: 'exclude', target: 'none', reason: 'source_snapshot_manifest' };
  }
  // p1 生成的 API 基线报告（快照目录中的工具产物，不是业务持久数据），显式排除并计入报告
  if (normalized === 'api-baseline.json') {
    return { action: 'exclude', target: 'none', reason: 'api_baseline_report' };
  }
  return classifySourcePath(normalized);
}

async function walk(sourceDir, current = '') {
  const entries = await readdir(path.join(sourceDir, current), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = current ? current + '/' + entry.name : entry.name;
    if (entry.isSymbolicLink()) {
      throw new SourceAccessError('UNKNOWN_SOURCE: 不支持符号链接 ' + relative);
    }
    if (entry.isDirectory()) files.push(...(await walk(sourceDir, relative)));
    else if (entry.isFile()) files.push(relative);
    else throw new SourceAccessError('UNKNOWN_SOURCE: 不支持的文件类型 ' + relative);
  }
  return files;
}

/**
 * 创建只读源上下文。
 *
 * @param {{sourceDir: string, dimension?: number}} options
 * @returns {Promise<object>} 源上下文（entries/imported/excluded/errors/treeHash/fileHashes/sqlite/json）
 */
export async function createSourceContext({ sourceDir }) {
  const resolvedDir = path.resolve(sourceDir);
  let info;
  try {
    info = await stat(resolvedDir);
  } catch {
    throw new SourceAccessError('源目录不存在：' + resolvedDir);
  }
  if (!info.isDirectory()) throw new SourceAccessError('源路径不是目录：' + resolvedDir);

  const files = (await walk(resolvedDir)).sort();
  const entries = [];
  const errors = [];
  for (const file of files) {
    try {
      entries.push({ path: file, ...classifySourceEntry(file) });
    } catch (error) {
      errors.push({ path: file, message: error instanceof Error ? error.message : String(error) });
      entries.push({ path: file, action: 'unknown', target: 'none', reason: 'unknown_source' });
    }
  }

  // 计算每个文件的 sha256/size（只读）
  const fileHashes = {};
  for (const entry of entries) {
    const buffer = await readFile(path.join(resolvedDir, ...entry.path.split('/')));
    fileHashes[entry.path] = {
      size: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    };
    entry.size = buffer.length;
    entry.sha256 = fileHashes[entry.path].sha256;
  }

  const imported = entries.filter((entry) => entry.action === 'import');
  const excluded = entries.filter((entry) => entry.action === 'exclude');

  // 主库与向量库必须存在且被分类为导入，否则不是可迁移的完整源
  const importedPaths = new Set(imported.map((entry) => entry.path));
  for (const requiredFile of [MAIN_SQLITE, VECTOR_SQLITE]) {
    if (!importedPaths.has(requiredFile)) {
      errors.push({ path: requiredFile, message: '缺少必需的源数据库：' + requiredFile });
    }
  }

  const treeHash = createHash('sha256')
    .update(
      Object.keys(fileHashes)
        .sort()
        .map((file) => file + ':' + fileHashes[file].sha256)
        .join('\n'),
    )
    .digest('hex');

  const databases = new Map();
  const jsonCache = new Map();

  function sqlite(fileName) {
    if (!databases.has(fileName)) {
      const filePath = path.join(resolvedDir, ...fileName.split('/'));
      const db = new Database(filePath, { readonly: true, fileMustExist: true });
      databases.set(fileName, db);
    }
    return databases.get(fileName);
  }

  function sqliteTables(fileName) {
    return sqlite(fileName)
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map((row) => row.name);
  }

  function sqliteRows(fileName, tableName) {
    try {
      return sqlite(fileName).prepare('SELECT * FROM "' + tableName.replaceAll('"', '""') + '"').all();
    } catch (error) {
      throw new SourceAccessError(
        '读取源数据库表失败 ' + fileName + ':' + tableName + ' — ' + (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  function sqlitePrimaryKeyColumns(fileName, tableName) {
    const columns = sqlite(fileName).prepare('PRAGMA table_info("' + tableName.replaceAll('"', '""') + '")').all();
    const pk = columns.filter((column) => column.pk > 0).sort((left, right) => left.pk - right.pk).map((column) => column.name);
    return pk.length > 0 ? pk : ['id'];
  }

  function json(fileName) {
    const normalized = normalizePath(fileName);
    if (!jsonCache.has(normalized)) {
      if (!fileHashes[normalized]) {
        throw new SourceAccessError('源 JSON 文件不存在：' + normalized);
      }
      const filePath = path.join(resolvedDir, ...normalized.split('/'));
      try {
        jsonCache.set(normalized, JSON.parse(readFileSyncUtf8(filePath)));
      } catch (error) {
        throw new SourceAccessError('解析源 JSON 失败 ' + normalized + '：' + (error instanceof Error ? error.message : String(error)));
      }
    }
    return jsonCache.get(normalized);
  }

  function readObjectFile(relativePath) {
    const normalized = normalizePath(relativePath);
    if (!fileHashes[normalized]) throw new SourceAccessError('源对象文件不存在：' + normalized);
    return readFile(path.join(resolvedDir, ...normalized.split('/')));
  }

  function close() {
    for (const db of databases.values()) {
      try {
        db.close();
      } catch {
        // 忽略关闭失败
      }
    }
    databases.clear();
  }

  return {
    sourceDir: resolvedDir,
    entries,
    imported,
    excluded,
    errors,
    fileHashes,
    treeHash,
    sqlite,
    sqliteTables,
    sqliteRows,
    sqlitePrimaryKeyColumns,
    json,
    readObjectFile,
    close,
    mainSqlite: MAIN_SQLITE,
    vectorSqlite: VECTOR_SQLITE,
  };
}

function readFileSyncUtf8(filePath) {
  // 延迟 require fs.readFileSync（保持模块顶层只依赖 promises 版本）
  const { readFileSync } = require('node:fs');
  return readFileSync(filePath, 'utf8');
}

/** 判断某个源文件是否在导入清单中 */
export function isImportedEntry(context, relativePath) {
  return context.imported.some((entry) => entry.path === normalizePath(relativePath));
}
