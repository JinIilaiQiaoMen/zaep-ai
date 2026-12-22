// @vitest-environment node
/**
 * 一次性 PostgreSQL 迁移 CLI 与数据导入 CLI 集成测试
 *
 * 覆盖：
 *  1. scripts/migrate-postgres.mjs：空库迁移、幂等重跑、--status、--dry-run、checksum 校验、
 *     与 TS 入口 src/lib/db/postgres-migrations.ts 的记录/checksum 一致性。
 *  2. scripts/import-cli.mjs：真实源 dry-run（不写库）、未知源失败、apply、verify、
 *     二次 apply 幂等 skip、篡改源副本触发冲突清单、源数据只读（前后 hash 一致）。
 *
 * 测试库由 TEST_DATABASE_URL 指定（zaep_test_5），会执行 DROP SCHEMA public CASCADE。
 * S3 在本机不可用，导入测试统一使用 --skip-s3，并在报告中记录未验证项。
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getAppliedPostgresMigrations,
  POSTGRES_MIGRATIONS,
  runPostgresMigrations,
} from '../../src/lib/db/postgres-migrations';

// 迁移清单以 TS 入口注册表为单一事实来源，新增版本化迁移时本测试自动适配
const REGISTERED_MIGRATIONS = [...POSTGRES_MIGRATIONS].sort((left, right) => left.id.localeCompare(right.id));
// 迁移脚本为纯 ESM（.mjs），此处仅复用已实现的源快照工具
import { createSourceSnapshot } from '../../scripts/migration-source.mjs';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const APP_DIR = process.cwd();
const DATA_DIR = path.join(APP_DIR, 'data');
const MIGRATE_CLI = path.join(APP_DIR, 'scripts', 'migrate-postgres.mjs');
const IMPORT_CLI = path.join(APP_DIR, 'scripts', 'import-cli.mjs');
const DRIZZLE_DIR = path.join(APP_DIR, 'drizzle');
const execFileAsync = promisify(execFile);

interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function runCli(
  script: string,
  args: string[],
  options: { env?: Record<string, string | undefined>; timeout?: number } = {},
): Promise<CliResult> {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (connectionString) env.DATABASE_URL = connectionString;
  for (const [key, value] of Object.entries(options.env ?? {})) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  try {
    const { stdout, stderr } = await execFileAsync(process.execPath, [script, ...args], {
      cwd: APP_DIR,
      env,
      timeout: options.timeout ?? 180_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failure = error as { code?: number | string; stdout?: string; stderr?: string };
    return {
      code: typeof failure.code === 'number' ? failure.code : -1,
      stdout: failure.stdout ?? '',
      stderr: failure.stderr ?? '',
    };
  }
}

async function resetSchema(pool: Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
}

async function readJsonFile<T = Record<string, unknown>>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, 'utf8')) as T;
}

interface SourceTreeHash {
  files: Record<string, string>;
  treeHash: string;
}

/** 递归计算源目录文件 SHA-256 与聚合树哈希（只读证明用） */
async function hashSourceTree(root: string): Promise<SourceTreeHash> {
  const files: Record<string, string> = {};
  async function walk(current: string, relative: string): Promise<void> {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const rel = relative ? relative + '/' + entry.name : entry.name;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full, rel);
      } else if (entry.isFile()) {
        files[rel] = createHash('sha256').update(await readFile(full)).digest('hex');
      }
    }
  }
  await walk(root, '');
  const treeHash = createHash('sha256')
    .update(
      Object.keys(files)
        .sort()
        .map((key) => key + ':' + files[key])
        .join('\n'),
    )
    .digest('hex');
  return { files, treeHash };
}

/** 读取源 SQLite 表行数（只读） */
function readSourceCounts(relativeDb: string, tables: string[]): Record<string, number> {
  const db = new Database(path.join(DATA_DIR, relativeDb), { readonly: true, fileMustExist: true });
  try {
    const counts: Record<string, number> = {};
    for (const table of tables) {
      counts[table] = (db.prepare('SELECT COUNT(*) AS count FROM "' + table.replaceAll('"', '""') + '"').get() as { count: number }).count;
    }
    return counts;
  } finally {
    db.close();
  }
}

async function countRows(pool: Pool, table: string): Promise<number> {
  const result = await pool.query<{ count: number }>('SELECT COUNT(*)::integer AS count FROM "' + table + '"');
  return result.rows[0].count;
}

describePostgres('p6-1 PostgreSQL 迁移 CLI（migrate-postgres.mjs）', () => {
  let pool: Pool;
  let workDir: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString, max: 4 });
    workDir = await mkdtemp(path.join(tmpdir(), 'zaep-migrate-cli-'));
  });

  afterAll(async () => {
    await pool.end();
    await rm(workDir, { recursive: true, force: true });
  });

  it('缺少 DATABASE_URL 时退出码为 2，且不打印连接串', async () => {
    const result = await runCli(MIGRATE_CLI, [], { env: { DATABASE_URL: undefined } });
    expect(result.code).toBe(2);
    expect(result.stdout + result.stderr).toMatch(/DATABASE_URL/);
    expect(result.stdout + result.stderr).not.toMatch(/postgresql:\/\//);
  });

  it('空库迁移成功、重复执行 no-op，并与 TS 入口记录/checksum 一致', async () => {
    await resetSchema(pool);

    const first = await runCli(MIGRATE_CLI, []);
    expect(first.code).toBe(0);
    expect(first.stdout).toContain('已应用');
    expect(first.stdout).not.toMatch(/postgresql:\/\//);

    const appliedAfterCli = await getAppliedPostgresMigrations(pool);
    expect(appliedAfterCli.map((row) => row.id)).toEqual(REGISTERED_MIGRATIONS.map((migration) => migration.id));

    // CLI 的 checksum 必须与 TS 入口一致：sha256(UTF-8 SQL 文件内容)
    expect(appliedAfterCli).toHaveLength(REGISTERED_MIGRATIONS.length);
    for (const row of appliedAfterCli) {
      const migration = REGISTERED_MIGRATIONS.find((entry) => entry.id === row.id);
      expect(migration).toBeTruthy();
      const expected = createHash('sha256').update(migration!.sql, 'utf8').digest('hex');
      expect(row.checksum).toBe(expected);
    }

    // 重复执行应为 no-op：不重复建表、不重复写迁移记录
    const second = await runCli(MIGRATE_CLI, []);
    expect(second.code).toBe(0);
    expect(second.stdout).toMatch(/跳过|无需迁移/);
    expect(await getAppliedPostgresMigrations(pool)).toEqual(appliedAfterCli);

    // TS 入口在 CLI 迁移之后必须是 no-op（交叉验证，不产生 checksum 冲突）
    await expect(runPostgresMigrations({ pool })).resolves.toBeUndefined();
    expect(await getAppliedPostgresMigrations(pool)).toEqual(appliedAfterCli);
  });

  it('--status 只读打印已应用迁移，不建表', async () => {
    await resetSchema(pool);

    const before = await runCli(MIGRATE_CLI, ['--status']);
    expect(before.code).toBe(0);
    expect(before.stdout).toMatch(/尚未应用|无已应用迁移/);

    const table = await pool.query<{ name: string | null }>("SELECT to_regclass('public._migrations') AS name");
    expect(table.rows[0].name).toBeNull();

    expect((await runCli(MIGRATE_CLI, [])).code).toBe(0);
    const after = await runCli(MIGRATE_CLI, ['--status']);
    expect(after.code).toBe(0);
    for (const migration of REGISTERED_MIGRATIONS) {
      expect(after.stdout).toContain(migration.id);
    }
  });

  it('--dry-run 只校验不写入', async () => {
    await resetSchema(pool);

    const result = await runCli(MIGRATE_CLI, ['--dry-run']);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(REGISTERED_MIGRATIONS[0].id);
    expect(result.stdout).toMatch(/未写入|dry-run|试运行/);

    const table = await pool.query<{ name: string | null }>("SELECT to_regclass('public._migrations') AS name");
    expect(table.rows[0].name).toBeNull();
  });

  it('迁移文件 checksum 变化时失败并回滚，不覆盖已应用记录', async () => {
    await resetSchema(pool);

    // 复制一份 drizzle 目录到临时目录，避免修改真实迁移文件
    const tempDrizzle = path.join(workDir, 'drizzle-' + Date.now());
    await mkdtemp(tempDrizzle).catch(() => undefined);
    await rm(tempDrizzle, { recursive: true, force: true });
    const { mkdir } = await import('node:fs/promises');
    await mkdir(tempDrizzle, { recursive: true });
    const sqlFiles = (await readdir(DRIZZLE_DIR)).filter((name) => name.endsWith('.sql')).sort();
    expect(sqlFiles.length).toBeGreaterThan(0);
    for (const name of sqlFiles) {
      await writeFile(path.join(tempDrizzle, name), await readFile(path.join(DRIZZLE_DIR, name), 'utf8'));
    }

    const first = await runCli(MIGRATE_CLI, ['--drizzle-dir', tempDrizzle]);
    expect(first.code).toBe(0);
    const applied = await getAppliedPostgresMigrations(pool);
    expect(applied).toHaveLength(REGISTERED_MIGRATIONS.length);

    const tamperTarget = sqlFiles[sqlFiles.length - 1];
    await writeFile(
      path.join(tempDrizzle, tamperTarget),
      (await readFile(path.join(tempDrizzle, tamperTarget), 'utf8')) + '\n-- 人为篡改内容\nCREATE TABLE tamper_probe (id integer);\n',
    );

    const second = await runCli(MIGRATE_CLI, ['--drizzle-dir', tempDrizzle]);
    expect(second.code).not.toBe(0);
    expect(second.stdout + second.stderr).toMatch(/checksum|校验和/i);
    expect(await getAppliedPostgresMigrations(pool)).toEqual(applied);
    const probe = await pool.query<{ name: string | null }>("SELECT to_regclass('public.tamper_probe') AS name");
    expect(probe.rows[0].name).toBeNull();
  });
});

describePostgres('p6-2 一次性数据导入 CLI（import-cli.mjs）', () => {
  let pool: Pool;
  let workDir: string;
  let snapshotDir: string;
  let snapshotBefore: SourceTreeHash;
  let snapshotReport: {
    summary: {
      sourceRecords: number;
      plannedRecords: number;
      objectFiles: number;
      rejectedRecords: number;
      duplicateRecords: number;
      conflictRecords: number;
    };
    predictedConflicts: Array<{ targetKey: string; datasets: string[] }>;
    datasets: Array<{
      id: string;
      kind: string;
      plannedInserts: number;
      conflicts: number;
      duplicates: number;
      rejected: number;
      target: { type: string; table?: string };
    }>;
  };
  const reports = new Map<string, string>();

  /** 快照中的 SQLite 表行数（只读） */
  function snapshotSqliteCounts(tables: string[]): Record<string, number> {
    const db = new Database(path.join(snapshotDir, 'zaep.db'), { readonly: true, fileMustExist: true });
    try {
      const counts: Record<string, number> = {};
      for (const table of tables) {
        counts[table] = (db.prepare('SELECT COUNT(*) AS count FROM "' + table.replaceAll('"', '""') + '"').get() as { count: number }).count;
      }
      return counts;
    } finally {
      db.close();
    }
  }

  /** 由 dry-run 计划推导每张目标表的期望行数（多个数据集写同一表时相加） */
  function expectedTableRows(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const dataset of snapshotReport.datasets) {
      if (!['table', 'rag_vectors', 'rag_keywords'].includes(dataset.kind)) continue;
      const table = dataset.target.table;
      if (!table) continue;
      counts.set(table, (counts.get(table) ?? 0) + dataset.plannedInserts);
    }
    return counts;
  }

  /** 快照中的向量 collection 期望数量（SQLite 向量库 + 维度合法的 JSON 向量） */
  async function expectedVectorCollections(): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    const vectorDb = new Database(path.join(snapshotDir, 'vector-store.db'), { readonly: true, fileMustExist: true });
    try {
      const tables = (
        vectorDb.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>
      ).map((row) => row.name);
      for (const table of tables) {
        const match = table.match(/^vectors_(.+)$/);
        if (!match) continue;
        const count = (vectorDb.prepare('SELECT COUNT(*) AS count FROM "' + table.replaceAll('"', '""') + '"').get() as { count: number }).count;
        result.set(match[1], count);
      }
    } finally {
      vectorDb.close();
    }
    const dimension = Number(process.env.EMBEDDING_DIMENSION || 768);
    const jsonVectors = JSON.parse(await readFile(path.join(snapshotDir, 'knowledge_vectors.json'), 'utf8')) as Array<{
      vector?: number[];
      knowledgeBaseId?: string;
    }>;
    for (const item of jsonVectors) {
      if (!Array.isArray(item.vector) || item.vector.length !== dimension) continue;
      const collection = item.knowledgeBaseId || 'kb_default';
      result.set(collection, (result.get(collection) ?? 0) + 1);
    }
    return result;
  }

  beforeAll(async () => {
    pool = new Pool({ connectionString, max: 4 });
    workDir = await mkdtemp(path.join(tmpdir(), 'zaep-import-cli-'));

    // 按迁移计划第 5 节：先对真实源（只读）生成一致性强快照，后续写操作全部基于冻结快照，
    // 避免真实目录被其他进程并发写入导致数量/冲突漂移。
    snapshotDir = path.join(workDir, 'source-snapshot');
    await createSourceSnapshot({ sourceDir: DATA_DIR, targetDir: snapshotDir });
    snapshotBefore = await hashSourceTree(snapshotDir);

    const baselinePath = path.join(workDir, 'snapshot-dry-run.json');
    const baseline = await runCli(IMPORT_CLI, ['dry-run', '--source', snapshotDir, '--report', baselinePath]);
    expect(baseline.code, baseline.stdout + baseline.stderr).toBe(0);
    snapshotReport = await readJsonFile(baselinePath);
    reports.set('snapshot-dry-run', baselinePath);

    await resetSchema(pool);
    expect((await runCli(MIGRATE_CLI, [])).code).toBe(0);
  }, 180_000);

  afterAll(async () => {
    // 全部写操作均基于冻结快照：快照源 hash 必须与开始时完全一致（只读证明）
    const snapshotAfter = await hashSourceTree(snapshotDir);
    expect(snapshotAfter.treeHash).toBe(snapshotBefore.treeHash);
    expect(snapshotAfter.files).toEqual(snapshotBefore.files);
    await pool.end();
    await rm(workDir, { recursive: true, force: true });
  });

  function reportPath(name: string): string {
    return path.join(workDir, name + '.json');
  }

  it('对真实 apps/web/data 的 dry-run 成功、不写库且不修改真实源', async () => {
    const before = {
      users: await countRows(pool, 'users'),
      agents: await countRows(pool, 'agents'),
      appState: await countRows(pool, 'app_state_records'),
      ragVectors: await countRows(pool, 'rag_vectors'),
      storage: await countRows(pool, 'storage_objects'),
    };
    const realSourceBefore = await hashSourceTree(DATA_DIR);

    const file = reportPath('dry-run');
    const result = await runCli(IMPORT_CLI, ['dry-run', '--source', DATA_DIR, '--report', file]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('dry-run');
    expect(result.stdout).not.toMatch(/postgresql:\/\//);

    const report = await readJsonFile<{
      mode: string;
      datasets: Array<{ id: string }>;
      summary: { sourceRecords: number; objectFiles: number };
      predictedConflicts: Array<{ targetKey: string; datasets: string[] }>;
    }>(file);
    reports.set('dry-run', file);
    expect(report.mode).toBe('dry-run');
    expect(report.datasets.length).toBeGreaterThanOrEqual(20);
    expect(report.summary.sourceRecords).toBeGreaterThan(500);
    expect(report.summary.objectFiles).toBeGreaterThanOrEqual(20);

    // dry-run 前后真实源 hash 一致（只读证明）
    const realSourceAfter = await hashSourceTree(DATA_DIR);
    expect(realSourceAfter.treeHash).toBe(realSourceBefore.treeHash);

    // dry-run 不得写库
    expect(await countRows(pool, 'users')).toBe(before.users);
    expect(await countRows(pool, 'agents')).toBe(before.agents);
    expect(await countRows(pool, 'app_state_records')).toBe(before.appState);
    expect(await countRows(pool, 'rag_vectors')).toBe(before.ragVectors);
    expect(await countRows(pool, 'storage_objects')).toBe(before.storage);
    expect((await getAppliedPostgresMigrations(pool)).length).toBe(REGISTERED_MIGRATIONS.length);
  }, 120_000);

  it('未知源文件使 dry-run 失败（不得静默跳过）', async () => {
    const fakeSource = await mkdtemp(path.join(tmpdir(), 'zaep-unknown-source-'));
    try {
      await writeFile(path.join(fakeSource, 'unexpected.json'), '[]');
      const result = await runCli(IMPORT_CLI, ['dry-run', '--source', fakeSource]);
      expect(result.code).not.toBe(0);
      expect(result.stdout + result.stderr).toContain('UNKNOWN_SOURCE');
    } finally {
      await rm(fakeSource, { recursive: true, force: true });
    }
  });

  it('apply --skip-s3 后可 verify 通过，关键域数量与冻结源快照一致', async () => {
    const expectedConflicts = snapshotReport.predictedConflicts.length;
    const expectedRejected = snapshotReport.summary.rejectedRecords;
    const expectedObjectFiles = snapshotReport.summary.objectFiles;
    const expectedInserted = snapshotReport.summary.plannedRecords - expectedObjectFiles;
    const expectedExit = expectedConflicts > 0 || expectedRejected > 0 ? 3 : 0;

    const report = reportPath('apply');
    const conflicts = reportPath('conflicts');
    const applyResult = await runCli(IMPORT_CLI, [
      'apply', '--source', snapshotDir, '--skip-s3', '--report', report, '--conflicts', conflicts,
    ]);
    reports.set('apply', report);
    reports.set('conflicts', conflicts);
    expect(applyResult.code, applyResult.stdout + applyResult.stderr).toBe(expectedExit);
    if (expectedConflicts > 0 || expectedRejected > 0) {
      expect(applyResult.stdout).toContain('冲突');
    }

    const applyReport = await readJsonFile<{
      mode: string;
      sourceTreeSha256: string;
      summary: {
        inserted: number;
        skipped: number;
        conflicts: number;
        rejected: number;
        s3Skipped: number;
        objectFiles: number;
      };
      conflictsPath: string;
    }>(report);
    expect(applyReport.mode).toBe('apply');
    expect(applyReport.sourceTreeSha256).toBe(snapshotBefore.treeHash);
    expect(applyReport.summary.inserted).toBe(expectedInserted);
    expect(applyReport.summary.conflicts).toBe(expectedConflicts);
    expect(applyReport.summary.rejected).toBe(expectedRejected);
    expect(applyReport.summary.s3Skipped).toBe(expectedObjectFiles);
    expect(applyReport.conflictsPath).toBe(conflicts);

    const conflictFile = await readJsonFile<{
      conflicts: Array<{ dataset: string; sourceKey: string; reason: string }>;
      rejected: Array<{ dataset: string; sourceKey: string; reason: string }>;
    }>(conflicts);
    expect(conflictFile.conflicts).toHaveLength(expectedConflicts);
    expect(conflictFile.conflicts.every((item) => typeof item.reason === 'string' && item.reason.length > 0)).toBe(true);
    expect(conflictFile.rejected).toHaveLength(expectedRejected);
    expect(conflictFile.rejected.every((item) => typeof item.reason === 'string' && item.reason.length > 0)).toBe(true);

    // 数量守恒：每张目标表行数 = dry-run 计划中写入该表的记录数
    const tableRows = expectedTableRows();
    for (const [table, expected] of tableRows.entries()) {
      expect(await countRows(pool, table), table).toBe(expected);
    }

    // 平台账号关联已按 p3 设计合并进 platform_accounts.metadata.accountLinks
    const accountsJson = await readJsonFile<{
      accounts?: Array<{ id: string }>;
      accountLinks?: Array<{ platformAccountId: string }>;
    }>(path.join(snapshotDir, 'accounts.json'));
    const firstAccount = accountsJson.accounts?.[0];
    if (firstAccount) {
      const expectedLinks = (accountsJson.accountLinks ?? []).filter(
        (link) => link.platformAccountId === firstAccount.id,
      ).length;
      const links = await pool.query<{ count: number }>(
        "SELECT jsonb_array_length(COALESCE(metadata->'accountLinks', '[]'::jsonb))::integer AS count FROM platform_accounts WHERE id = $1",
        [firstAccount.id],
      );
      expect(links.rows[0].count).toBeGreaterThanOrEqual(expectedLinks);
    }

    // 向量以 Float32 bytea 存储：字节数 = 维度 * 4；collection 数量与源一致
    const dimension = Number(process.env.EMBEDDING_DIMENSION || 768);
    const vectorStats = await pool.query<{ collection: string; count: number; min_bytes: number; max_bytes: number }>(
      'SELECT collection, COUNT(*)::integer AS count, MIN(octet_length(vector))::integer AS min_bytes, MAX(octet_length(vector))::integer AS max_bytes FROM rag_vectors GROUP BY collection ORDER BY collection',
    );
    const expectedCollections = await expectedVectorCollections();
    for (const [collection, count] of [...expectedCollections.entries()]) {
      if (count === 0) expectedCollections.delete(collection);
    }
    const actualCollections = new Map(vectorStats.rows.map((row) => [row.collection, row.count]));
    expect(actualCollections).toEqual(expectedCollections);
    for (const row of vectorStats.rows) {
      expect(row.min_bytes, row.collection).toBe(dimension * 4);
      expect(row.max_bytes, row.collection).toBe(dimension * 4);
    }

    // 文档内容落库（不再是本地 JSON）
    const documentsJson = await readJsonFile<Array<{ id: string; filePath?: string; content?: string; fullContent?: string }>>(
      path.join(snapshotDir, 'knowledge_documents.json'),
    );
    const firstDocument = documentsJson[0];
    const document = await pool.query<{ file_path: string; content: string }>(
      'SELECT file_path, content FROM documents WHERE id = $1',
      [firstDocument.id],
    );
    expect(document.rowCount).toBe(1);
    expect(document.rows[0].file_path).toBe(firstDocument.filePath ?? '');
    expect(document.rows[0].content).toBe(firstDocument.fullContent ?? firstDocument.content ?? '');

    // verify 通过
    const verifyReport = reportPath('verify');
    const verifyResult = await runCli(IMPORT_CLI, [
      'verify', '--source', snapshotDir, '--skip-s3', '--report', verifyReport, '--conflicts', conflicts,
    ]);
    reports.set('verify', verifyReport);
    expect(verifyResult.code, verifyResult.stdout + verifyResult.stderr).toBe(0);
    expect(verifyResult.stdout).toContain('校验通过');

    const verify = await readJsonFile<{
      mode: string;
      checks: Array<{ id: string; passed: boolean; detail: unknown }>;
      failures: unknown[];
    }>(verifyReport);
    expect(verify.mode).toBe('verify');
    expect(verify.failures).toEqual([]);
    const checkIds = verify.checks.map((check) => check.id);
    for (const id of [
      'source-classification', 'dataset-conservation', 'target-rows', 'foreign-orphans',
      'inventory-decimal', 'idempotency-keys', 'vector-dimension', 'file-sha256', 'conflict-review',
    ]) {
      expect(checkIds).toContain(id);
    }
    expect(verify.checks.every((check) => check.passed)).toBe(true);
  }, 180_000);

  it('再次 apply 全部 skip（幂等）：插入 0、行数不变', async () => {
    const before = {
      agents: await countRows(pool, 'agents'),
      documents: await countRows(pool, 'documents'),
      ragVectors: await countRows(pool, 'rag_vectors'),
      appState: await countRows(pool, 'app_state_records'),
    };
    const expectedConflicts = snapshotReport.predictedConflicts.length;
    const expectedRejected = snapshotReport.summary.rejectedRecords;

    const report = reportPath('apply-again');
    const conflicts = reportPath('conflicts-again');
    const result = await runCli(IMPORT_CLI, [
      'apply', '--source', snapshotDir, '--skip-s3', '--report', report, '--conflicts', conflicts,
    ]);
    const expectedExit = expectedConflicts > 0 || expectedRejected > 0 ? 3 : 0;
    expect(result.code).toBe(expectedExit);
    const again = await readJsonFile<{
      summary: { inserted: number; skipped: number; conflicts: number; rejected: number };
    }>(report);
    expect(again.summary.inserted).toBe(0);
    expect(again.summary.skipped).toBe(
      snapshotReport.summary.plannedRecords + snapshotReport.summary.duplicateRecords,
    );
    expect(again.summary.conflicts).toBe(expectedConflicts);
    expect(again.summary.rejected).toBe(expectedRejected);

    expect(await countRows(pool, 'agents')).toBe(before.agents);
    expect(await countRows(pool, 'documents')).toBe(before.documents);
    expect(await countRows(pool, 'rag_vectors')).toBe(before.ragVectors);
    expect(await countRows(pool, 'app_state_records')).toBe(before.appState);
  }, 180_000);

  it('篡改源快照副本触发冲突清单，且不覆盖已导入数据', async () => {
    const tamperDir = path.join(workDir, 'tamper-source');
    try {
      await cp(snapshotDir, tamperDir, { recursive: true });

      // 在临时副本上篡改一条 agents 记录（冻结快照与真实源均不受影响）
      const sourceDb = new Database(path.join(snapshotDir, 'zaep.db'), { readonly: true, fileMustExist: true });
      const targetAgent = sourceDb.prepare('SELECT id, name FROM agents ORDER BY id LIMIT 1').get() as { id: string; name: string };
      sourceDb.close();

      const tamperDb = new Database(path.join(tamperDir, 'zaep.db'));
      try {
        tamperDb.prepare('UPDATE agents SET name = ? WHERE id = ?').run(targetAgent.name + '（篡改）', targetAgent.id);
      } finally {
        tamperDb.close();
      }

      const conflicts = reportPath('conflicts-tamper');
      const report = reportPath('apply-tamper');
      const result = await runCli(IMPORT_CLI, [
        'apply', '--source', tamperDir, '--skip-s3', '--report', report, '--conflicts', conflicts,
      ]);
      const expectedConflicts = snapshotReport.predictedConflicts.length + 1;
      expect(result.code).toBe(3);

      const conflictFile = await readJsonFile<{
        conflicts: Array<{ dataset: string; sourceKey: string; targetTable: string; reason: string }>;
      }>(conflicts);
      // 已知镜像冲突（快照基线） + 1 条被篡改的 agents 记录
      expect(conflictFile.conflicts).toHaveLength(expectedConflicts);
      const tampered = conflictFile.conflicts.find((item) => item.dataset === 'agents');
      expect(tampered).toBeTruthy();
      expect(tampered!.sourceKey).toBe(targetAgent.id);

      const persisted = await pool.query<{ name: string }>('SELECT name FROM agents WHERE id = $1', [targetAgent.id]);
      expect(persisted.rows[0].name).toBe(targetAgent.name);
      expect(persisted.rows[0].name).not.toContain('篡改');
    } finally {
      await rm(tamperDir, { recursive: true, force: true });
    }
  }, 180_000);
});
