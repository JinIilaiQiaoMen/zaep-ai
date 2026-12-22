/**
 * 导入映射表（app_state_records collection = import.manifest）
 *
 * 设计说明：
 *  - 不新增数据库表/迁移（运行时禁止 DDL），复用既有 app_state_records；
 *  - collection 使用独立的 import.manifest 命名空间，与权威配置集合隔离，不污染业务数据；
 *  - 每条源记录一行，记录稳定源键、目标表/主键、内容 hash 与状态，用于幂等续跑与数量守恒核验。
 */

import { MANIFEST_COLLECTION } from './datasets.mjs';

/** 映射表主键：数据集 + 稳定源键 */
export function manifestRecordId(datasetId, sourceKey) {
  return datasetId + '#' + sourceKey;
}

/** 构建映射表 payload（jsonb） */
export function buildManifestPayload(dataset, record, status, batchId) {
  const target = record.target;
  let targetTable = null;
  let pk = null;
  if (target.kind === 'table' || target.kind === 'rag_vectors' || target.kind === 'rag_keywords') {
    targetTable = target.table;
    pk = target.pk;
  } else if (target.kind === 'app_state') {
    targetTable = 'app_state_records';
    pk = { collection: target.collection, recordId: target.recordId };
  } else if (target.kind === 'metadata_patch') {
    targetTable = target.table;
    pk = { rowId: target.rowId, field: target.field };
  } else if (target.kind === 'storage_object') {
    targetTable = 'storage_objects';
    pk = { key: target.objectKey };
  }
  return {
    dataset: dataset.id,
    sourceKey: record.sourceKey,
    kind: target.kind,
    targetTable,
    pk,
    hash: record.hash,
    ...(target.kind === 'storage_object' ? { contentSha256: target.contentSha256, size: target.size } : {}),
    status,
    sourceRecords: record.sourceRecords ?? 1,
    importedAt: new Date().toISOString(),
    batchId,
  };
}

/** 批量读取映射行：返回 Map<record_id, payload> */
export async function readManifestRows(client, datasetId, sourceKeys) {
  const map = new Map();
  if (sourceKeys.length === 0) return map;
  const recordIds = sourceKeys.map((sourceKey) => manifestRecordId(datasetId, sourceKey));
  const result = await client.query(
    'SELECT record_id, payload FROM app_state_records WHERE collection = $1 AND record_id = ANY($2::text[])',
    [MANIFEST_COLLECTION, recordIds],
  );
  for (const row of result.rows) {
    map.set(row.record_id, row.payload);
  }
  return map;
}

/**
 * 批量写入映射行（与业务写入同一事务）。
 * @param {object[]} entries [{ recordId, payload }]
 * @returns {Promise<Set<string>>} 实际写入的 record_id 集合
 */
export async function insertManifestRows(client, entries) {
  if (entries.length === 0) return new Set();
  const params = [];
  const valueGroups = [];
  for (const entry of entries) {
    const base = params.length;
    valueGroups.push(
      '($' + (base + 1) + '::text, $' + (base + 2) + '::text, $' + (base + 3) + '::jsonb, 1)',
    );
    params.push(MANIFEST_COLLECTION, entry.recordId, JSON.stringify(entry.payload));
  }
  const result = await client.query(
    'INSERT INTO app_state_records (collection, record_id, payload, version) VALUES ' +
      valueGroups.join(', ') +
      ' ON CONFLICT (collection, record_id) DO NOTHING RETURNING record_id',
    params,
  );
  return new Set(result.rows.map((row) => row.record_id));
}

/** 读取全部映射行（verify 用）：返回 { total, byDataset: Map<datasetId, payload[]> } */
export async function readAllManifest(pool) {
  const result = await pool.query('SELECT record_id, payload FROM app_state_records WHERE collection = $1', [
    MANIFEST_COLLECTION,
  ]);
  const byDataset = new Map();
  for (const row of result.rows) {
    const payload = row.payload;
    if (!payload || typeof payload !== 'object' || typeof payload.dataset !== 'string') {
      throw new Error('映射表存在非法 payload：' + row.record_id);
    }
    if (!byDataset.has(payload.dataset)) byDataset.set(payload.dataset, []);
    byDataset.get(payload.dataset).push({ recordId: row.record_id, ...payload });
  }
  return { total: result.rows.length, byDataset };
}

export { MANIFEST_COLLECTION };
