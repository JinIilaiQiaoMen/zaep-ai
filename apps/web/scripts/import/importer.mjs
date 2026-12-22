/**
 * 导入 apply 实现
 *
 * 关键语义：
 *  - 每批业务记录 + 导入映射行在同一事务提交；进程被 kill 时已提交批次保留，重跑跳过；
 *  - 稳定源键 + 内容 hash 幂等：已导入且 hash 相同 -> skip；
 *  - 同键不同 hash -> 写入冲突清单（不做 last-write-wins，也不覆盖已导入数据）；
 *  - 上传的 S3 对象在数据库事务失败时补偿删除（尽力而为）；
 *  - 全程不执行 DDL（复用版本化迁移创建的表）。
 */

import path from 'node:path';
import { requireTable } from './schema.mjs';
import {
  buildManifestPayload,
  insertManifestRows,
  manifestRecordId,
  readManifestRows,
} from './manifest.mjs';
import { createBatchId, sha256Buffer, sha256Text, sanitizeMessage } from './util.mjs';
import { loadS3Config, tryDeleteObject, uploadObject } from './s3.mjs';

const IMPORT_LOCK_KEY = 'zaep_data_import';

function quoteIdent(name) {
  return '"' + String(name).replaceAll('"', '""') + '"';
}

/** 参数序列化：jsonb 对象转 JSON 文本，其它交给 node-postgres */
function serializeParam(value) {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value) || value instanceof Date) return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

/** 主键值 -> 稳定字符串，用于 RETURNING 比对 */
function pkString(values) {
  return values.map((value) => (value instanceof Date ? value.toISOString() : String(value))).join('\u0001');
}

function chunk(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

/** 断言目标库已迁移（缺表说明用户忘了先跑 migrate CLI） */
export async function assertSchemaReady(pool) {
  const result = await pool.query(
    "SELECT to_regclass('public._migrations') AS migrations, to_regclass('public.users') AS users",
  );
  if (!result.rows[0]?.migrations || !result.rows[0]?.users) {
    throw new Error('目标库尚未迁移：请先执行 node scripts/migrate-postgres.mjs');
  }
}

/** 获取导入专用的 advisory lock 客户端；并发 apply 会等待而不是互相覆盖 */
export async function acquireImportLock(pool) {
  const client = await pool.connect();
  await client.query('SELECT pg_advisory_lock(hashtext($1))', [IMPORT_LOCK_KEY]);
  return client;
}

export async function releaseImportLock(client) {
  try {
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', [IMPORT_LOCK_KEY]);
  } catch {
    // 连接断开时会话锁自动释放
  } finally {
    client.release();
  }
}

/** 批量插入业务表行（同表同列签名合并为多行 INSERT）；返回实际插入/冲突记录 */
async function insertTableRows(client, schema, records) {
  const inserted = [];
  const conflicted = [];
  const byTable = new Map();
  for (const record of records) {
    if (!byTable.has(record.target.table)) byTable.set(record.target.table, []);
    byTable.get(record.target.table).push(record);
  }
  for (const [table, tableRecords] of byTable) {
    const pkColumns = requireTable(schema, table).primaryKey;
    const groups = new Map();
    for (const record of tableRecords) {
      const columns = Object.keys(record.target.values).sort();
      const signature = columns.join('|');
      if (!groups.has(signature)) groups.set(signature, { columns, records: [] });
      groups.get(signature).records.push(record);
    }
    for (const group of groups.values()) {
      const params = [];
      const tuples = [];
      for (const record of group.records) {
        const placeholders = group.columns.map((column) => {
          params.push(serializeParam(record.target.values[column]));
          return '$' + params.length;
        });
        tuples.push('(' + placeholders.join(', ') + ')');
      }
      const sql =
        'INSERT INTO ' +
        quoteIdent(table) +
        ' (' +
        group.columns.map(quoteIdent).join(', ') +
        ') VALUES ' +
        tuples.join(', ') +
        ' ON CONFLICT (' +
        pkColumns.map(quoteIdent).join(', ') +
        ') DO NOTHING RETURNING ' +
        pkColumns.map(quoteIdent).join(', ');
      const result = await client.query(sql, params);
      const returned = new Set(result.rows.map((row) => pkString(pkColumns.map((column) => row[column]))));
      for (const record of group.records) {
        const key = pkString(pkColumns.map((column) => record.target.pk[column]));
        if (returned.has(key)) inserted.push(record);
        else conflicted.push({ record, reason: '目标行已存在但无导入映射（可能为外部写入），按不做 last-write-wins 进入冲突清单' });
      }
    }
  }
  return { inserted, conflicted };
}

/** 批量插入 app_state_records（归档/配置快照） */
async function insertAppStateRows(client, records) {
  const params = [];
  const tuples = [];
  for (const record of records) {
    const base = params.length;
    tuples.push('($' + (base + 1) + ', $' + (base + 2) + ', $' + (base + 3) + '::jsonb, 1)');
    params.push(record.target.collection, record.target.recordId, JSON.stringify(record.target.payload));
  }
  const result = await client.query(
    'INSERT INTO app_state_records (collection, record_id, payload, version) VALUES ' +
      tuples.join(', ') +
      ' ON CONFLICT (collection, record_id) DO NOTHING RETURNING collection, record_id',
    params,
  );
  const returned = new Set(result.rows.map((row) => row.collection + '\u0001' + row.record_id));
  const inserted = [];
  const conflicted = [];
  for (const record of records) {
    const key = record.target.collection + '\u0001' + record.target.recordId;
    if (returned.has(key)) inserted.push(record);
    else conflicted.push({ record, reason: 'app_state_records 目标键已存在但无导入映射，不做覆盖' });
  }
  return { inserted, conflicted };
}

/** 单个批次处理：分类 -> 映射查重 -> 写入 -> 映射写入（同一事务） */
async function processBatch({ client, schema, dataset, records, batchId, options, context, stats, conflicts, rejected, uploads, log }) {
  const candidates = [];
  for (const record of records) {
    if (record.resolution === 'rejected') {
      rejected.push({ dataset: dataset.id, sourceKey: record.sourceKey, reason: record.rejectReason ?? '源记录不满足迁移约束' });
      stats.rejected += 1;
      continue;
    }
    if (record.resolution === 'conflict') {
      conflicts.push({
        dataset: dataset.id,
        sourceKey: record.sourceKey,
        target: record.targetKey,
        reason:
          '源内同一目标键存在不同内容（与数据集 ' +
          (record.conflictWith?.datasetId ?? '?') +
          ' 冲突），按不做 last-write-wins 约定进入清单',
        existingHash: record.conflictWith?.hash ?? null,
        incomingHash: record.hash,
      });
      stats.conflicts += 1;
      continue;
    }
    if (record.resolution === 'duplicate') {
      stats.skipped += 1;
      stats.duplicates += 1;
      continue;
    }
    candidates.push(record);
  }

  const manifestMap = await readManifestRows(client, dataset.id, candidates.map((record) => record.sourceKey));
  const toInsert = [];
  for (const record of candidates) {
    const manifestKey = manifestRecordId(dataset.id, record.sourceKey);
    const existing = manifestMap.get(manifestKey);
    if (existing) {
      const retryUpload = dataset.kind === 'storage_object' && existing.status === 's3_skipped' && !options.skipS3;
      if (retryUpload) {
        toInsert.push(record);
        continue;
      }
      if (existing.hash === record.hash) {
        stats.skipped += 1;
        continue;
      }
      conflicts.push({
        dataset: dataset.id,
        sourceKey: record.sourceKey,
        target: record.targetKey,
        reason: '源内容 hash 与已导入记录不一致（源数据在导入后被修改），按不做 last-write-wins 进入清单',
        existingHash: existing.hash,
        incomingHash: record.hash,
      });
      stats.conflicts += 1;
      continue;
    }
    toInsert.push(record);
  }
  if (toInsert.length === 0) return;

  if (dataset.kind === 'metadata_patch') {
    await processPatchRecords({ client, dataset, records: toInsert, batchId, stats, rejected, conflicts });
    return;
  }
  if (dataset.kind === 'storage_object') {
    await processObjectRecords({ client, dataset, records: toInsert, batchId, options, context, stats, uploads, conflicts });
    return;
  }

  const result =
    dataset.kind === 'app_state'
      ? await insertAppStateRows(client, toInsert)
      : await insertTableRows(client, schema, toInsert);

  for (const conflict of result.conflicted) {
    conflicts.push({
      dataset: dataset.id,
      sourceKey: conflict.record.sourceKey,
      target: conflict.record.targetKey,
      reason: conflict.reason,
      existingHash: null,
      incomingHash: conflict.record.hash,
    });
    stats.conflicts += 1;
  }

  const manifestEntries = result.inserted.map((record) => ({
    recordId: manifestRecordId(dataset.id, record.sourceKey),
    payload: buildManifestPayload(dataset, record, 'imported', batchId),
  }));
  const written = await insertManifestRows(client, manifestEntries);
  for (const record of result.inserted) {
    const recordId = manifestRecordId(dataset.id, record.sourceKey);
    if (written.has(recordId)) stats.inserted += 1;
    else stats.skipped += 1; // 并发导入写入映射：视为已存在
  }
}

/** 平台账号关联补丁：追加到既有 platform_accounts.metadata.accountLinks */
async function processPatchRecords({ client, dataset, records, batchId, stats, rejected, conflicts }) {
  const rowIds = [...new Set(records.map((record) => record.target.rowId))];
  const existing = await client.query(
    'SELECT id FROM ' + quoteIdent(dataset.target.table) + ' WHERE id = ANY($1::text[])',
    [rowIds],
  );
  const existingIds = new Set(existing.rows.map((row) => row.id));
  const applied = [];
  for (const record of records) {
    if (!existingIds.has(record.target.rowId)) {
      rejected.push({
        dataset: dataset.id,
        sourceKey: record.sourceKey,
        reason: '关联记录指向的目标行不存在：' + dataset.target.table + '.' + record.target.rowId,
      });
      stats.rejected += 1;
      continue;
    }
    await client.query(
      'UPDATE ' +
        quoteIdent(dataset.target.table) +
        " SET metadata = jsonb_set(COALESCE(metadata, '{}'::jsonb), ARRAY[$2]::text[], COALESCE(metadata -> $2, '[]'::jsonb) || $3::jsonb, true) " +
        'WHERE id = $1',
      [record.target.rowId, record.target.field, JSON.stringify([record.target.append])],
    );
    applied.push(record);
  }
  if (applied.length > 0) {
    const entries = applied.map((record) => ({
      recordId: manifestRecordId(dataset.id, record.sourceKey),
      payload: buildManifestPayload(dataset, record, 'imported', batchId),
    }));
    const written = await insertManifestRows(client, entries);
    for (const record of applied) {
      if (written.has(manifestRecordId(dataset.id, record.sourceKey))) stats.inserted += 1;
      else stats.skipped += 1;
    }
  }
}

/** 文件对象：--skip-s3 只记录待上传清单（不造假成功）；否则上传 + storage_objects 落库 */
async function processObjectRecords({ client, dataset, records, batchId, options, context, stats, uploads, conflicts }) {
  const s3Config = options.skipS3 ? null : loadS3Config(process.env, options.s3 ?? {});
  const entries = [];
  for (const record of records) {
    const data = await context.readObjectFile(record.target.sourcePath);
    const actualHash = sha256Buffer(data);
    if (actualHash !== record.target.contentSha256) {
      conflicts.push({
        dataset: dataset.id,
        sourceKey: record.sourceKey,
        target: record.targetKey,
        reason: '源文件在规划后被修改（SHA-256 不一致），拒绝导入以保持一致性',
        existingHash: record.target.contentSha256,
        incomingHash: actualHash,
      });
      stats.conflicts += 1;
      continue;
    }
    if (options.skipS3) {
      entries.push({
        recordId: manifestRecordId(dataset.id, record.sourceKey),
        payload: buildManifestPayload(dataset, record, 's3_skipped', batchId),
      });
      stats.s3Skipped += 1;
      continue;
    }
    const originalName = path.posix.basename(record.target.sourcePath);
    const uploaded = await uploadObject({
      config: s3Config,
      key: record.target.objectKey,
      data,
      originalName,
      sha256: actualHash,
    });
    uploads.push({ key: uploaded.key });
    await client.query(
      'INSERT INTO storage_objects (id, bucket, key, original_name, content_type, size, sha256, status, business_ref, created_at, updated_at) ' +
        'VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now()) ' +
        'ON CONFLICT (bucket, key) DO UPDATE SET size = EXCLUDED.size, sha256 = EXCLUDED.sha256, status = EXCLUDED.status, updated_at = now()',
      [
        'mig-' + sha256Text(record.target.sourcePath).slice(0, 28),
        uploaded.bucket,
        uploaded.key,
        originalName,
        options.contentTypeOf ? options.contentTypeOf(originalName) : null,
        data.length,
        actualHash,
        'active',
        'import-source:' + record.target.sourcePath,
      ],
    );
    entries.push({
      recordId: manifestRecordId(dataset.id, record.sourceKey),
      payload: buildManifestPayload(dataset, record, 'active', batchId),
    });
    stats.s3Uploaded += 1;
  }
  if (entries.length > 0) {
    const written = await insertManifestRows(client, entries);
    for (const entry of entries) {
      if (written.has(entry.recordId)) stats.inserted += 0; // 对象不计入业务行插入数
      else stats.skipped += 1;
    }
    // retry 场景需要更新已有映射（s3_skipped -> active / s3_skipped 重写）
    for (const entry of entries) {
      await client.query(
        'UPDATE app_state_records SET payload = $3::jsonb, updated_at = now() WHERE collection = $1 AND record_id = $2',
        ['import.manifest', entry.recordId, JSON.stringify(entry.payload)],
      );
    }
  }
}

/** 执行导入 apply */
export async function runApply({ pool, context, plan, schema, options, log = console.log }) {
  await assertSchemaReady(pool);
  const lockClient = await acquireImportLock(pool);
  const startedAt = Date.now();
  const conflicts = [];
  const rejected = [];
  const summary = {
    inserted: 0,
    skipped: 0,
    duplicates: 0,
    conflicts: 0,
    rejected: 0,
    s3Uploaded: 0,
    s3Skipped: 0,
    objectBytes: plan.summary.objectBytes,
  };
  const datasets = [];

  try {
    for (const dataset of plan.datasets) {
      const datasetStats = {
        id: dataset.id,
        label: dataset.label,
        kind: dataset.kind,
        source: dataset.source,
        target: dataset.target,
        sourceCount: dataset.sourceCount,
        records: dataset.records.length,
        inserted: 0,
        skipped: 0,
        duplicates: 0,
        conflicts: 0,
        rejected: 0,
        s3Uploaded: 0,
        s3Skipped: 0,
      };
      const batchSize = Math.max(1, Number(options.batchSize ?? 200));
      const batches = chunk(dataset.records, batchSize);
      for (let index = 0; index < batches.length; index += 1) {
        const batchId = createBatchId(dataset.id, index);
        const client = await pool.connect();
        const uploads = [];
        try {
          await client.query('BEGIN');
          await processBatch({
            client,
            schema,
            dataset,
            records: batches[index],
            batchId,
            options,
            context,
            stats: datasetStats,
            conflicts,
            rejected,
            uploads,
            log,
          });
          await client.query('COMMIT');
        } catch (error) {
          try {
            await client.query('ROLLBACK');
          } catch {
            // 忽略回滚失败
          }
          if (!options.skipS3) {
            try {
              const s3Config = loadS3Config(process.env, options.s3 ?? {});
              for (const upload of uploads) await tryDeleteObject({ config: s3Config, key: upload.key });
            } catch {
              // 配置错误时无需补偿
            }
          }
          throw new Error(
            '数据集 ' + dataset.id + ' 第 ' + (index + 1) + ' 批提交失败：' + (error instanceof Error ? error.message : String(error)),
          );
        } finally {
          client.release();
        }
      }
      summary.inserted += datasetStats.inserted;
      summary.skipped += datasetStats.skipped;
      summary.conflicts += datasetStats.conflicts;
      summary.rejected += datasetStats.rejected;
      summary.s3Uploaded += datasetStats.s3Uploaded;
      summary.s3Skipped += datasetStats.s3Skipped;
      datasets.push(datasetStats);
      if (dataset.records.length > 0) {
        log(
          '数据集 ' +
            dataset.id +
            '：源 ' +
            dataset.sourceCount +
            ' 条，插入 ' +
            datasetStats.inserted +
            '，跳过 ' +
            datasetStats.skipped +
            '，冲突 ' +
            datasetStats.conflicts +
            '，拒绝 ' +
            datasetStats.rejected +
            (datasetStats.s3Uploaded || datasetStats.s3Skipped
              ? '，S3 上传 ' + datasetStats.s3Uploaded + '，S3 跳过 ' + datasetStats.s3Skipped
              : ''),
        );
      }
    }
  } finally {
    await releaseImportLock(lockClient);
  }

  summary.duplicates = datasets.reduce((total, dataset) => total + (dataset.duplicates ?? 0), 0);
  return { summary, datasets, conflicts, rejected, elapsedMs: Date.now() - startedAt };
}
