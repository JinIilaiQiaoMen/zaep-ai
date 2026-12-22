import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const POSTGRES_JSON = new Set([
  'accounts.json',
  'activities.json',
  'agent_configs.json',
  'ai-models.json',
  'audit-logs.json',
  'bills.json',
  'conversations.json',
  'cross_border_content.json',
  'datasource-configs.json',
  'doc_versions.json',
  'feedback.json',
  'knowledge_bases.json',
  'knowledge_documents.json',
  'knowledge_vectors.json',
  'marketing_analytics.json',
  'organizations.json',
  'publish_agent_config.json',
  'publish_authorizations.json',
  'publish_content_queue.json',
  'publish_tasks.json',
  'subscriptions.json',
  'supply_chain.json',
  'users.json',
  'user_activity.json',
]);

const OBJECT_PREFIXES = ['agent_skills/', 'reports/', 'test-files/', 'uploads/'];
const SQLITE_DATABASES = new Set(['zaep.db', 'vector-store.db']);

function normalizePath(fileName) {
  return String(fileName).replaceAll('\\', '/').replace(/^\.\//, '');
}

function excluded(reason) {
  return { action: 'exclude', target: 'none', reason };
}

export function classifySourcePath(fileName) {
  const normalized = normalizePath(fileName);
  if (!normalized || normalized.endsWith('/')) throw new Error(`UNKNOWN_SOURCE: ${normalized || '(empty)'}`);
  if (normalized.startsWith('_backup_before_restore_20261003/')) return excluded('historical_backup');
  if (/\.bak(?:-|$)/.test(normalized) || normalized.includes('.bak-before-')) return excluded('file_backup');
  if (normalized === 'metrics.json') return excluded('runtime_metrics_cache');
  if (normalized === 'mcp-servers.example.json') return excluded('example_configuration');
  if (normalized === 'api-baseline.json') return excluded('migration_api_baseline_artifact');
  if (normalized === 'manifest.json') return excluded('migration_snapshot_manifest');
  if (normalized.startsWith('browser-profiles/')) return excluded('browser_runtime_profile');
  if (/-(?:wal|shm)$/.test(normalized) && SQLITE_DATABASES.has(normalized.slice(0, normalized.lastIndexOf('-')))) {
    return excluded('included_in_sqlite_backup');
  }
  if (SQLITE_DATABASES.has(normalized)) return { action: 'import', target: 'postgresql', reason: 'sqlite_database' };
  if (POSTGRES_JSON.has(normalized)) return { action: 'import', target: 'postgresql', reason: 'authoritative_json' };
  if (OBJECT_PREFIXES.some((prefix) => normalized.startsWith(prefix))) {
    return { action: 'import', target: 's3', reason: 'persistent_object' };
  }
  throw new Error(`UNKNOWN_SOURCE: ${normalized}`);
}

async function sha256(filePath) {
  return createHash('sha256').update(await readFile(filePath)).digest('hex');
}

async function walk(sourceDir, current = '') {
  const entries = await readdir(path.join(sourceDir, current), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = current ? `${current}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error(`UNKNOWN_SOURCE: symbolic link ${relative}`);
    if (entry.isDirectory()) files.push(...await walk(sourceDir, relative));
    else if (entry.isFile()) files.push(relative);
    else throw new Error(`UNKNOWN_SOURCE: unsupported file type ${relative}`);
  }
  return files;
}

async function describeJson(filePath) {
  const value = JSON.parse(await readFile(filePath, 'utf8'));
  return Array.isArray(value)
    ? { kind: 'array', records: value.length }
    : { kind: 'object', records: Object.keys(value).length };
}

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function describeSqlite(filePath) {
  const db = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    return db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all()
      .map(({ name }) => ({
        name,
        records: db.prepare(`SELECT COUNT(*) AS count FROM ${quoteIdentifier(name)}`).get().count,
        columns: db.prepare(`PRAGMA table_info(${quoteIdentifier(name)})`).all().map((column) => column.name),
      }));
  } finally {
    db.close();
  }
}

export async function createSourceSnapshot({ sourceDir, targetDir }) {
  const source = path.resolve(sourceDir);
  const target = path.resolve(targetDir);
  const files = (await walk(source)).sort();
  const classified = files.map((file) => ({ path: file, ...classifySourcePath(file) }));
  const imports = classified.filter((entry) => entry.action === 'import');
  const exclusions = classified.filter((entry) => entry.action === 'exclude');

  await mkdir(target, { recursive: false });
  try {
    const entries = [];
    for (const entry of imports) {
      const sourcePath = path.join(source, ...entry.path.split('/'));
      const targetPath = path.join(target, ...entry.path.split('/'));
      await mkdir(path.dirname(targetPath), { recursive: true });
      if (SQLITE_DATABASES.has(entry.path)) {
        const db = new Database(sourcePath, { readonly: true, fileMustExist: true });
        try {
          await db.backup(targetPath);
        } finally {
          db.close();
        }
      } else {
        await copyFile(sourcePath, targetPath);
      }
      const info = await stat(targetPath);
      entries.push({
        path: entry.path,
        target: entry.target,
        reason: entry.reason,
        size: info.size,
        sha256: await sha256(targetPath),
        ...(entry.target === 'postgresql' && entry.path.endsWith('.json') ? await describeJson(targetPath) : {}),
        ...(SQLITE_DATABASES.has(entry.path) ? { tables: describeSqlite(targetPath) } : {}),
      });
    }

    const excludedEntries = [];
    for (const entry of exclusions) {
      const sourcePath = path.join(source, ...entry.path.split('/'));
      const info = await stat(sourcePath);
      excludedEntries.push({
        path: entry.path,
        reason: entry.reason,
        size: info.size,
        sha256: await sha256(sourcePath),
      });
    }

    const manifest = {
      formatVersion: 1,
      createdAt: new Date().toISOString(),
      entries,
      excluded: excludedEntries,
      summary: {
        classified: classified.length,
        imported: entries.length,
        excluded: excludedEntries.length,
        unknown: 0,
      },
    };
    await writeFile(path.join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    return manifest;
  } catch (error) {
    await rm(target, { recursive: true, force: true });
    throw error;
  }
}
