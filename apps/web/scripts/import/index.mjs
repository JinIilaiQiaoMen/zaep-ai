/**
 * 一次性数据导入 CLI 主入口（dry-run / apply / verify）
 *
 * 用法：
 *   node scripts/import-cli.mjs dry-run [--source dir] [--report file] [--dimension 768]
 *   node scripts/import-cli.mjs apply   [--source dir] [--skip-s3] [--batch-size 200]
 *   node scripts/import-cli.mjs verify  [--source dir] [--skip-s3] [--conflicts file]
 *
 * 退出码：0 成功；1 域错误（未知源/映射失败等）；2 环境错误（缺 DATABASE_URL/S3 配置）；
 *        3 apply 已完成但存在冲突/拒绝记录（需人工确认）；4 verify 未通过。
 *
 * 安全约束：输出与报告不打印 DATABASE_URL、S3 密钥。
 */

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { buildPlan } from './datasets.mjs';
import { runApply } from './importer.mjs';
import { loadTargetSchema } from './schema.mjs';
import { createSourceContext } from './source.mjs';
import { formatBytes, sanitizeMessage } from './util.mjs';
import { runVerify } from './verify.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(SCRIPT_DIR, '..', '..');
const DEFAULT_SOURCE_DIR = path.join(APP_DIR, 'data');
const DEFAULT_DRIZZLE_DIR = path.join(APP_DIR, 'drizzle');

export const EXIT_OK = 0;
export const EXIT_DOMAIN_ERROR = 1;
export const EXIT_ENV_ERROR = 2;
export const EXIT_APPLIED_WITH_CONFLICTS = 3;
export const EXIT_VERIFY_FAILED = 4;

class CliUsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CliUsageError';
  }
}

/** 解析命令行参数 */
export function parseArgs(argv) {
  const args = [...argv];
  const mode = args.shift();
  if (!['dry-run', 'apply', 'verify'].includes(mode)) {
    throw new CliUsageError('缺少子命令：必须是 dry-run / apply / verify 之一');
  }
  const options = {
    mode,
    source: DEFAULT_SOURCE_DIR,
    drizzleDir: DEFAULT_DRIZZLE_DIR,
    reportPath: null,
    conflictsPath: null,
    skipS3: false,
    batchSize: 200,
    dimension: Number(process.env.EMBEDDING_DIMENSION || 768),
    bucket: process.env.S3_BUCKET || 'zaep',
    help: false,
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--source') options.source = path.resolve(requireValue(args, ++index, arg));
    else if (arg === '--drizzle-dir') options.drizzleDir = path.resolve(requireValue(args, ++index, arg));
    else if (arg === '--report') options.reportPath = path.resolve(requireValue(args, ++index, arg));
    else if (arg === '--conflicts') options.conflictsPath = path.resolve(requireValue(args, ++index, arg));
    else if (arg === '--skip-s3') options.skipS3 = true;
    else if (arg === '--batch-size') options.batchSize = Number(requireValue(args, ++index, arg));
    else if (arg === '--dimension') options.dimension = Number(requireValue(args, ++index, arg));
    else if (arg === '--bucket') options.bucket = requireValue(args, ++index, arg);
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new CliUsageError('未知参数：' + arg);
  }
  if (!Number.isInteger(options.batchSize) || options.batchSize <= 0) {
    throw new CliUsageError('--batch-size 必须为正整数');
  }
  if (!Number.isInteger(options.dimension) || options.dimension <= 0) {
    throw new CliUsageError('--dimension 必须为正整数');
  }
  return options;
}

function requireValue(argv, index, optionName) {
  const value = argv[index];
  if (!value || value.startsWith('--')) throw new CliUsageError(optionName + ' 缺少参数值');
  return value;
}

/** 时间戳（文件名安全） */
function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function resolveReportPath(options) {
  return options.reportPath ?? path.join(tmpdir(), 'zaep-migration-reports', options.mode + '-' + timestamp() + '.json');
}

function resolveConflictsPath(options) {
  return options.conflictsPath ?? path.join(tmpdir(), 'zaep-migration-reports', 'conflicts-' + timestamp() + '.json');
}

async function writeJsonFile(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function publicSourceFiles(context) {
  return context.entries.map((entry) => ({
    path: entry.path,
    size: entry.size,
    sha256: entry.sha256,
    action: entry.action,
    target: entry.target,
    reason: entry.reason ?? null,
  }));
}

function datasetPlanSummary(dataset) {
  const conflicts = dataset.records.filter((record) => record.resolution === 'conflict').length;
  const duplicates = dataset.records.filter((record) => record.resolution === 'duplicate').length;
  const rejected = dataset.records.filter((record) => record.resolution === 'rejected').length;
  return {
    id: dataset.id,
    label: dataset.label,
    kind: dataset.kind,
    source: dataset.source,
    target: dataset.target,
    sourceCount: dataset.sourceCount,
    records: dataset.records.length,
    plannedInserts: dataset.records.length - conflicts - duplicates - rejected,
    conflicts,
    duplicates,
    rejected,
    note: dataset.note ?? null,
  };
}

function buildSourceSummary(context, plan) {
  return {
    files: context.entries.length,
    imported: context.imported.length,
    excluded: context.excluded.length,
    unknown: context.entries.filter((entry) => entry.action === 'unknown').length,
    excludedReasons: context.excluded.reduce((accumulator, entry) => {
      accumulator[entry.reason] = (accumulator[entry.reason] ?? 0) + 1;
      return accumulator;
    }, {}),
    datasets: plan.summary.datasets,
    sourceRecords: plan.summary.sourceRecords,
    objectFiles: plan.summary.objectFiles,
    objectBytes: plan.summary.objectBytes,
  };
}

/** dry-run：构建计划但不连接数据库、不写库 */
async function runDryRun({ context, plan, schema, options }) {
  const startedAt = Date.now();
  const reportPath = resolveReportPath(options);
  const report = {
    mode: 'dry-run',
    source: context.sourceDir,
    generatedAt: new Date().toISOString(),
    elapsedMs: 0,
    sourceTreeSha256: context.treeHash,
    sourceSummary: buildSourceSummary(context, plan),
    sourceFiles: publicSourceFiles(context),
    datasets: plan.datasets.map(datasetPlanSummary),
    predictedConflicts: plan.predictedConflicts,
    summary: {
      ...plan.summary,
      excludedFiles: context.excluded.length,
    },
    reportPath,
    conflictsPath: null,
  };
  report.elapsedMs = Date.now() - startedAt;
  await writeJsonFile(reportPath, report);
  console.log(
    'dry-run 完成：源文件 ' +
      context.entries.length +
      ' 个（导入 ' +
      context.imported.length +
      '，排除 ' +
      context.excluded.length +
      '，未知 0），数据集 ' +
      plan.datasets.length +
      ' 个，源记录 ' +
      plan.summary.sourceRecords +
      ' 条，文件对象 ' +
      plan.summary.objectFiles +
      ' 个（' +
      formatBytes(plan.summary.objectBytes) +
      '）。',
  );
  if (plan.predictedConflicts.length > 0) {
    console.log(
      '预测目标键冲突 ' +
        plan.predictedConflicts.length +
        ' 条（不做 last-write-wins，apply 时写入冲突清单，需人工确认）。',
    );
    for (const conflict of plan.predictedConflicts) {
      console.log('  - ' + conflict.targetKey + '（' + conflict.datasets.join(' vs ') + '）');
    }
  }
  console.log('报告已写入：' + reportPath);
  console.log('dry-run 未写入数据库（未连接数据库）。');
  return { code: EXIT_OK, reportPath };
}

/** apply：分批事务写入 + 映射表 + 冲突清单 */
async function runApplyMode({ context, plan, schema, options }) {
  const connectionString = (process.env.DATABASE_URL ?? '').trim();
  if (!connectionString) {
    console.error('缺少 DATABASE_URL 环境变量，无法执行 apply。');
    return { code: EXIT_ENV_ERROR, reportPath: null };
  }
  const reportPath = resolveReportPath(options);
  const conflictsPath = resolveConflictsPath(options);
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 10_000 });
  pool.on('error', () => {
    console.error('PostgreSQL 连接池异常（连接串已隐藏）。');
  });
  try {
    const result = await runApply({ pool, context, plan, schema, options });
    const conflictFile = {
      generatedAt: new Date().toISOString(),
      source: context.sourceDir,
      total: result.conflicts.length,
      conflicts: result.conflicts,
      rejected: result.rejected,
    };
    await writeJsonFile(conflictsPath, conflictFile);
    const report = {
      mode: 'apply',
      source: context.sourceDir,
      generatedAt: new Date().toISOString(),
      elapsedMs: result.elapsedMs,
      sourceTreeSha256: context.treeHash,
      sourceSummary: buildSourceSummary(context, plan),
      sourceFiles: publicSourceFiles(context),
      summary: {
        ...result.summary,
        sourceRecords: plan.summary.sourceRecords,
        objectFiles: plan.summary.objectFiles,
        objectBytes: plan.summary.objectBytes,
        predictedConflicts: plan.predictedConflicts.length,
        conflictRecords: result.conflicts.length,
        rejectedRecords: result.rejected.length,
        skipS3: Boolean(options.skipS3),
      },
      datasets: result.datasets.map((dataset) => ({
        ...datasetPlanSummary(plan.datasets.find((entry) => entry.id === dataset.id) ?? dataset),
        ...dataset,
      })),
      conflictsPath,
      reportPath,
    };
    await writeJsonFile(reportPath, report);
    console.log(
      '导入完成：插入 ' +
        result.summary.inserted +
        ' 条，跳过 ' +
        result.summary.skipped +
        ' 条，冲突 ' +
        result.conflicts.length +
        ' 条，拒绝 ' +
        result.rejected.length +
        ' 条，耗时 ' +
        result.elapsedMs +
        ' ms。',
    );
    console.log('冲突清单：' + conflictsPath);
    console.log('报告已写入：' + reportPath);
    if (options.skipS3) {
      console.log(
        'S3 未验证（--skip-s3）：' + plan.summary.objectFiles + ' 个文件对象仅记录待上传清单，未上传、未写 storage_objects。',
      );
    }
    if (result.conflicts.length > 0 || result.rejected.length > 0) {
      console.log('注意：存在冲突/拒绝记录（返回值 3），未覆盖任何已导入数据，请人工确认冲突清单。');
      return { code: EXIT_APPLIED_WITH_CONFLICTS, reportPath };
    }
    return { code: EXIT_OK, reportPath };
  } finally {
    await pool.end().catch(() => undefined);
  }
}

/** verify：只读校验 */
async function runVerifyMode({ context, plan, schema, options }) {
  const connectionString = (process.env.DATABASE_URL ?? '').trim();
  if (!connectionString) {
    console.error('缺少 DATABASE_URL 环境变量，无法执行 verify。');
    return { code: EXIT_ENV_ERROR, reportPath: null };
  }
  const reportPath = resolveReportPath(options);
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 10_000 });
  pool.on('error', () => {
    console.error('PostgreSQL 连接池异常（连接串已隐藏）。');
  });
  try {
    const startedAt = Date.now();
    const result = await runVerify({
      pool,
      schema,
      context,
      plan,
      options: { ...options, conflictsPath: options.conflictsPath ?? resolveConflictsPath(options) },
    });
    const report = {
      mode: 'verify',
      source: context.sourceDir,
      generatedAt: new Date().toISOString(),
      elapsedMs: Date.now() - startedAt,
      sourceTreeSha256: context.treeHash,
      sourceSummary: buildSourceSummary(context, plan),
      checks: result.checks,
      failures: result.failures,
      summary: result.summary,
      reportPath,
    };
    await writeJsonFile(reportPath, report);
    if (result.failures.length === 0) {
      console.log('校验通过：' + result.checks.length + ' 项全部通过，耗时 ' + report.elapsedMs + ' ms。');
      if (options.skipS3) {
        console.log('未验证项：S3/MinIO 对象上传与下载 SHA-256（--skip-s3，本机无 MinIO 镜像）。');
      }
      console.log('报告已写入：' + reportPath);
      return { code: EXIT_OK, reportPath };
    }
    console.error('校验失败：' + result.failures.length + ' 项未通过。');
    for (const failure of result.failures) {
      console.error('  - ' + failure.id + '：' + failure.name);
    }
    console.log('报告已写入：' + reportPath);
    return { code: EXIT_VERIFY_FAILED, reportPath };
  } finally {
    await pool.end().catch(() => undefined);
  }
}

function printHelp() {
  console.log(
    [
      '用法：node scripts/import-cli.mjs <dry-run|apply|verify> [选项]',
      '',
      '选项：',
      '  --source <dir>       源目录（默认 apps/web/data；冻结快照同样可用）',
      '  --report <file>      JSON 报告输出路径（默认临时目录）',
      '  --conflicts <file>   冲突清单输出/读取路径',
      '  --skip-s3            跳过 S3 上传与 storage_objects 写入（本机无 MinIO 时使用）',
      '  --batch-size <n>     每批记录数（默认 200，批次内与映射同事务提交）',
      '  --dimension <n>      向量维度（默认 EMBEDDING_DIMENSION 或 768）',
      '  --drizzle-dir <dir>  drizzle SQL 目录（默认 apps/web/drizzle）',
      '  --help, -h           显示帮助',
    ].join('\n'),
  );
}

/** CLI 主流程；返回进程退出码 */
export async function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    printHelp();
    return EXIT_ENV_ERROR;
  }
  if (options.help) {
    printHelp();
    return EXIT_OK;
  }

  const schema = loadTargetSchema(options.drizzleDir);
  const context = await createSourceContext({ sourceDir: options.source });
  let plan;
  try {
    plan = await buildPlan({ context, schema, dimension: options.dimension });
  } finally {
    // 保留 context（内含已打开的只读 SQLite 句柄），在 finally 中统一关闭
  }

  try {
    const planErrors = plan.errors.length > 0 ? plan.errors : context.errors.map((error) => error.path + ': ' + error.message);
    if (planErrors.length > 0) {
      console.error('源数据校验失败，拒绝继续（未知源/未知表不得静默跳过）：');
      for (const message of planErrors) {
        console.error('  - ' + sanitizeMessage(message));
      }
      return EXIT_DOMAIN_ERROR;
    }

    if (options.mode === 'dry-run') {
      return (await runDryRun({ context, plan, schema, options })).code;
    }
    if (options.mode === 'apply') {
      return (await runApplyMode({ context, plan, schema, options })).code;
    }
    return (await runVerifyMode({ context, plan, schema, options })).code;
  } finally {
    context.close();
  }
}
