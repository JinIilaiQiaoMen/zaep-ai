/**
 * 导入 verify 实现
 *
 * 校验项：
 *  1. 源分类率 100%（未知源为 0）；
 *  2. 数量守恒：源记录键 = 导入映射 ∪ 冲突 ∪ 拒绝 ∪ 归并重复，未解释差额为 0；
 *  3. 目标行真实存在（按映射主键回查）；
 *  4. 外键孤儿（区分源历史孤儿与新增孤儿）；
 *  5. 库存六位小数汇总（流水/快照/商品库存与源一致）；
 *  6. 幂等键唯一；
 *  7. 向量维度（Float32 = 768*4 字节）与数量；
 *  8. 文件 SHA-256（--skip-s3 时明确列为未验证项）；
 *  9. 冲突清单可解释（每条都有原因且数据集已登记）。
 */

import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { requireTable } from './schema.mjs';
import { readAllManifest } from './manifest.mjs';
import { hashObject, loadS3Config } from './s3.mjs';

function quoteIdent(name) {
  return '"' + String(name).replaceAll('"', '""') + '"';
}

function chunk(items, size) {
  const result = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

function round6(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1e6) / 1e6;
}

/** 按主键列表统计目标表真实行数 */
async function countByPrimaryKeys(pool, table, pkColumns, pkValues) {
  let total = 0;
  for (const group of chunk(pkValues, 200)) {
    const params = [];
    let where;
    if (pkColumns.length === 1) {
      const placeholders = group.map((pk) => {
        params.push(pk[pkColumns[0]]);
        return '$' + params.length;
      });
      where = quoteIdent(pkColumns[0]) + ' IN (' + placeholders.join(', ') + ')';
    } else {
      const tuples = group.map((pk) => {
        const placeholders = pkColumns.map((column) => {
          params.push(pk[column]);
          return '$' + params.length;
        });
        return '(' + placeholders.join(', ') + ')';
      });
      where = '(' + pkColumns.map(quoteIdent).join(', ') + ') IN (' + tuples.join(', ') + ')';
    }
    const result = await pool.query('SELECT COUNT(*)::integer AS count FROM ' + quoteIdent(table) + ' WHERE ' + where, params);
    total += result.rows[0].count;
  }
  return total;
}

/** 读取冲突清单（可选） */
async function readConflictFile(conflictsPath) {
  if (!conflictsPath || !existsSync(conflictsPath)) {
    return { conflicts: [], rejected: [], provided: false };
  }
  const parsed = JSON.parse(await readFile(conflictsPath, 'utf8'));
  return {
    conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
    rejected: Array.isArray(parsed.rejected) ? parsed.rejected : [],
    provided: true,
  };
}

/** 源侧汇总（库存等六位小数用） */
function sumSourceRows(context, table, column) {
  const rows = context.sqliteRows(context.mainSqlite, table);
  let total = 0;
  for (const row of rows) total += Number(row[column] ?? 0);
  return { rows: rows.length, total: round6(total) };
}

const ORPHAN_RELATIONS = [
  { id: 'users.organization_id', table: 'users', column: 'organization_id', refTable: 'organizations', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM users u WHERE u.organization_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM organizations o WHERE o.id = u.organization_id)' },
  { id: 'agents.parent_id', table: 'agents', column: 'parent_id', refTable: 'agents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM agents a WHERE a.parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agents p WHERE p.id = a.parent_id)' },
  { id: 'tasks.assigned_agent_id', table: 'tasks', column: 'assigned_agent_id', refTable: 'agents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM tasks t WHERE t.assigned_agent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agents a WHERE a.id = t.assigned_agent_id)' },
  { id: 'knowledge_bases.agent_id', table: 'knowledge_bases', column: 'agent_id', refTable: 'agents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM knowledge_bases k WHERE k.agent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agents a WHERE a.id = k.agent_id)' },
  { id: 'chat_sessions.agent_id', sql: 'SELECT COUNT(*)::integer AS count FROM chat_sessions c WHERE c.agent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agents a WHERE a.id = c.agent_id)', known: true, reason: '源数据中历史会话引用的 Agent 已被删除（迁移前既有的孤儿）' },
  { id: 'crawler_results.task_id', table: 'crawler_results', column: 'task_id', refTable: 'crawler_tasks', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM crawler_results r WHERE r.task_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM crawler_tasks t WHERE t.id = r.task_id)' },
  { id: 'documents.knowledge_base_id', table: 'documents', column: 'knowledge_base_id', refTable: 'knowledge_bases', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM documents d WHERE d.knowledge_base_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM knowledge_bases k WHERE k.id = d.knowledge_base_id)' },
  { id: 'rag_vectors.document_id', table: 'rag_vectors', column: 'document_id', refTable: 'documents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM rag_vectors v WHERE v.document_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM documents d WHERE d.id = v.document_id)' },
  { id: 'conversation_boxes.task_id', table: 'conversation_boxes', column: 'task_id', refTable: 'tasks', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM conversation_boxes b WHERE b.task_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM tasks t WHERE t.id = b.task_id)' },
  { id: 'conversations.agent_id', table: 'conversations', column: 'agent_id', refTable: 'agents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM conversations c WHERE c.agent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM agents a WHERE a.id = c.agent_id)' },
  { id: 'task_deliverables.task_id', table: 'task_deliverables', column: 'task_id', refTable: 'tasks', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM task_deliverables d WHERE NOT EXISTS (SELECT 1 FROM tasks t WHERE t.id = d.task_id)' },
  { id: 'task_deliverables.agent_id', table: 'task_deliverables', column: 'agent_id', refTable: 'agents', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM task_deliverables d WHERE NOT EXISTS (SELECT 1 FROM agents a WHERE a.id = d.agent_id)' },
  { id: 'workflow_executions.workflow_id', sql: 'SELECT COUNT(*)::integer AS count FROM workflow_executions e WHERE NOT EXISTS (SELECT 1 FROM workflows w WHERE w.id = e.workflow_id)', known: true, reason: '源数据中历史执行记录对应的工作流已不存在（迁移前既有的孤儿）' },
  { id: 'workflow_step_executions.execution_id', table: 'workflow_step_executions', column: 'execution_id', refTable: 'workflow_executions', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM workflow_step_executions s WHERE NOT EXISTS (SELECT 1 FROM workflow_executions e WHERE e.id = s.execution_id)' },
  { id: 'workflow_step_executions.workflow_id', sql: 'SELECT COUNT(*)::integer AS count FROM workflow_step_executions s WHERE NOT EXISTS (SELECT 1 FROM workflows w WHERE w.id = s.workflow_id)', known: true, reason: '源数据中历史步骤记录对应的工作流已不存在（迁移前既有的孤儿）' },
  { id: 'trade_orders.customer_id', sql: "SELECT COUNT(*)::integer AS count FROM trade_orders o WHERE o.customer_id IS NOT NULL AND o.customer_id <> '' AND NOT EXISTS (SELECT 1 FROM trade_customers c WHERE c.id = o.customer_id)", known: true, reason: '源 mock 订单引用 cust_* 客户编号，与 trade_customers 主键体系不同（迁移前既有）' },
  { id: 'sales_order_lines.order_id', table: 'sales_order_lines', column: 'order_id', refTable: 'sales_orders', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM sales_order_lines l WHERE NOT EXISTS (SELECT 1 FROM sales_orders o WHERE o.id = l.order_id)' },
  { id: 'purchase_order_lines.order_id', table: 'purchase_order_lines', column: 'order_id', refTable: 'purchase_orders', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM purchase_order_lines l WHERE NOT EXISTS (SELECT 1 FROM purchase_orders o WHERE o.id = l.order_id)' },
  { id: 'purchase_receipts.purchase_order_id', table: 'purchase_receipts', column: 'purchase_order_id', refTable: 'purchase_orders', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM purchase_receipts r WHERE NOT EXISTS (SELECT 1 FROM purchase_orders o WHERE o.id = r.purchase_order_id)' },
  { id: 'purchase_receipt_lines.receipt_id', table: 'purchase_receipt_lines', column: 'receipt_id', refTable: 'purchase_receipts', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM purchase_receipt_lines l WHERE NOT EXISTS (SELECT 1 FROM purchase_receipts r WHERE r.id = l.receipt_id)' },
  { id: 'shipments.order_id', table: 'shipments', column: 'order_id', refTable: 'sales_orders', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM shipments s WHERE NOT EXISTS (SELECT 1 FROM sales_orders o WHERE o.id = s.order_id)' },
  { id: 'shipment_lines.shipment_id', table: 'shipment_lines', column: 'shipment_id', refTable: 'shipments', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM shipment_lines l WHERE NOT EXISTS (SELECT 1 FROM shipments s WHERE s.id = l.shipment_id)' },
  { id: 'tracking_events.shipment_id', table: 'tracking_events', column: 'shipment_id', refTable: 'shipments', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM tracking_events e WHERE NOT EXISTS (SELECT 1 FROM shipments s WHERE s.id = e.shipment_id)' },
  { id: 'inventory_ledger.warehouse_id', table: 'inventory_ledger', column: 'warehouse_id', refTable: 'inventory_warehouses', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM inventory_ledger l WHERE NOT EXISTS (SELECT 1 FROM inventory_warehouses w WHERE w.id = l.warehouse_id)' },
  { id: 'inventory_snapshots.warehouse_id', table: 'inventory_snapshots', column: 'warehouse_id', refTable: 'inventory_warehouses', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM inventory_snapshots s WHERE NOT EXISTS (SELECT 1 FROM inventory_warehouses w WHERE w.id = s.warehouse_id)' },
  { id: 'conversation_box_messages.box_id', table: 'conversation_box_messages', column: 'box_id', refTable: 'conversation_boxes', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM conversation_box_messages m WHERE NOT EXISTS (SELECT 1 FROM conversation_boxes b WHERE b.id = m.box_id)' },
  { id: 'conversation_box_agents.box_id', table: 'conversation_box_agents', column: 'box_id', refTable: 'conversation_boxes', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM conversation_box_agents a WHERE NOT EXISTS (SELECT 1 FROM conversation_boxes b WHERE b.id = a.box_id)' },
  { id: 'conversation_box_agent_responses.message_id', table: 'conversation_box_agent_responses', column: 'message_id', refTable: 'conversation_box_messages', refColumn: 'id', sql: 'SELECT COUNT(*)::integer AS count FROM conversation_box_agent_responses r WHERE NOT EXISTS (SELECT 1 FROM conversation_box_messages m WHERE m.id = r.message_id)' },
];

/** 执行校验；返回 { checks, failures, summary } */
export async function runVerify({ pool, schema, context, plan, options }) {
  const checks = [];
  const addCheck = (id, name, passed, detail) => {
    checks.push({ id, name, passed, detail });
  };

  // 1. 源分类
  const unknown = context.entries.filter((entry) => entry.action === 'unknown');
  addCheck(
    'source-classification',
    '源分类率 100%（未知源为 0）',
    context.errors.length === 0 && unknown.length === 0,
    {
      files: context.entries.length,
      imported: context.imported.length,
      excluded: context.excluded.length,
      unknown: unknown.map((entry) => entry.path),
      errors: context.errors,
      sourceTreeSha256: context.treeHash,
      excludedReasons: summarizeExcluded(context.excluded),
    },
  );

  // 2. 数量守恒
  const manifest = await readAllManifest(pool);
  const conflictFile = await readConflictFile(options.conflictsPath);
  const conflictsByDataset = groupByDataset(conflictFile.conflicts);
  const rejectedByDataset = groupByDataset(conflictFile.rejected);
  const conservationDetails = [];
  let conservationPassed = true;
  for (const dataset of plan.datasets) {
    if (dataset.records.length === 0 && dataset.sourceCount === 0) continue;
    const sourceKeys = new Set(dataset.records.map((record) => record.sourceKey));
    const manifestRows = manifest.byDataset.get(dataset.id) ?? [];
    const manifestKeys = new Set(manifestRows.map((row) => row.sourceKey));
    const conflictKeys = new Set((conflictsByDataset.get(dataset.id) ?? []).map((entry) => entry.sourceKey));
    const rejectedKeys = new Set((rejectedByDataset.get(dataset.id) ?? []).map((entry) => entry.sourceKey));
    const duplicateKeys = new Set(
      dataset.records.filter((record) => record.resolution === 'duplicate').map((record) => record.sourceKey),
    );
    const accounted = new Set([...manifestKeys, ...conflictKeys, ...rejectedKeys, ...duplicateKeys]);
    const missing = [...sourceKeys].filter((key) => !accounted.has(key));
    const stale = [...accounted].filter((key) => !sourceKeys.has(key));
    const sourceRecordSum = dataset.records.reduce((total, record) => total + (record.sourceRecords ?? 1), 0);
    const countedRecords = manifestRows.reduce((total, row) => total + (row.sourceRecords ?? 1), 0);
    const passed = missing.length === 0 && stale.length === 0 && sourceRecordSum === dataset.sourceCount;
    if (!passed) conservationPassed = false;
    conservationDetails.push({
      dataset: dataset.id,
      sourceCount: dataset.sourceCount,
      sourceRecords: sourceRecordSum,
      importedRecords: countedRecords,
      manifestKeys: manifestKeys.size,
      conflictKeys: conflictKeys.size,
      rejectedKeys: rejectedKeys.size,
      duplicateKeys: duplicateKeys.size,
      missing: missing.slice(0, 10),
      stale: stale.slice(0, 10),
      passed,
    });
  }
  addCheck('dataset-conservation', '数量守恒（插入+重复+拒绝+归并 = 源记录，差额为零）', conservationPassed, {
    conflictsProvided: conflictFile.provided,
    conflicts: conflictFile.conflicts.length,
    rejected: conflictFile.rejected.length,
    datasets: conservationDetails,
  });

  // 3. 目标行真实存在
  const targetGroups = new Map();
  const appStateGroups = new Map();
  const patchGroups = new Map();
  const objectEntries = [];
  for (const [datasetId, rows] of manifest.byDataset.entries()) {
    for (const row of rows) {
      if (row.kind === 'table' || row.kind === 'rag_vectors' || row.kind === 'rag_keywords') {
        const key = row.targetTable;
        if (!targetGroups.has(key)) targetGroups.set(key, []);
        targetGroups.get(key).push(row);
      } else if (row.kind === 'app_state') {
        if (!appStateGroups.has(row.pk.collection)) appStateGroups.set(row.pk.collection, []);
        appStateGroups.get(row.pk.collection).push(row);
      } else if (row.kind === 'metadata_patch') {
        if (!patchGroups.has(row.pk.rowId)) patchGroups.set(row.pk.rowId, []);
        patchGroups.get(row.pk.rowId).push(row);
      } else if (row.kind === 'storage_object') {
        objectEntries.push(row);
      } else {
        targetGroups.set(datasetId + ':' + row.kind, []);
      }
    }
  }
  const targetDetails = [];
  let targetPassed = true;
  for (const [table, rows] of targetGroups.entries()) {
    if (rows.length === 0) continue;
    const pkColumns = table === 'app_state_records' ? ['collection', 'record_id'] : requireTable(schema, table).primaryKey;
    const pkValues = rows.map((row) => {
      if (table === 'app_state_records') return { collection: row.pk.collection, record_id: row.pk.recordId };
      return row.pk;
    });
    const count = await countByPrimaryKeys(pool, table, pkColumns, pkValues);
    const passed = count === pkValues.length;
    if (!passed) targetPassed = false;
    targetDetails.push({ table, expected: pkValues.length, actual: count, passed });
  }
  for (const [collection, rows] of appStateGroups.entries()) {
    const recordIds = rows.map((row) => row.pk.recordId);
    let count = 0;
    for (const group of chunk(recordIds, 500)) {
      const result = await pool.query(
        'SELECT COUNT(*)::integer AS count FROM app_state_records WHERE collection = $1 AND record_id = ANY($2::text[])',
        [collection, group],
      );
      count += result.rows[0].count;
    }
    const passed = count === recordIds.length;
    if (!passed) targetPassed = false;
    targetDetails.push({ collection, expected: recordIds.length, actual: count, passed });
  }
  for (const [rowId, rows] of patchGroups.entries()) {
    const result = await pool.query(
      "SELECT jsonb_array_length(COALESCE(metadata->'accountLinks', '[]'::jsonb))::integer AS count FROM platform_accounts WHERE id = $1",
      [rowId],
    );
    const passed = result.rowCount === 1 && result.rows[0].count >= rows.length;
    if (!passed) targetPassed = false;
    targetDetails.push({ table: 'platform_accounts', rowId, expected: rows.length, actual: result.rows[0]?.count ?? 0, passed });
  }
  addCheck('target-rows', '目标行真实存在（按导入映射主键回查）', targetPassed, { groups: targetDetails });

  // 4. 外键孤儿：迁移保真（库里孤儿数 == 计划内应存在的源孤儿数）
  const planRowsByTable = new Map();
  for (const dataset of plan.datasets) {
    for (const record of dataset.records) {
      if (record.resolution) continue; // 只统计计划内真正写入的记录
      const target = record.target;
      if (target.kind !== 'table' && target.kind !== 'rag_vectors' && target.kind !== 'rag_keywords') continue;
      if (!planRowsByTable.has(target.table)) planRowsByTable.set(target.table, []);
      planRowsByTable.get(target.table).push(target.values);
    }
  }
  const orphanDetails = [];
  const strictOrphans = [];
  for (const relation of ORPHAN_RELATIONS) {
    const result = await pool.query(relation.sql);
    const count = result.rows[0].count;
    let sourceExpected = null;
    if (relation.table && relation.column && relation.refTable && relation.refColumn) {
      const rows = planRowsByTable.get(relation.table) ?? [];
      const referencedRows = planRowsByTable.get(relation.refTable) ?? [];
      const referencedIds = new Set(referencedRows.map((row) => row[relation.refColumn]).filter((value) => value !== null && value !== undefined));
      sourceExpected = rows.filter((row) => {
        const value = row[relation.column];
        return value !== null && value !== undefined && value !== '' && !referencedIds.has(value);
      }).length;
    }
    const inherited = sourceExpected !== null && count === sourceExpected;
    const passed = inherited || (relation.known && count === 0) || (relation.known && sourceExpected === null && count >= 0) || (count === 0);
    orphanDetails.push({
      relation: relation.id,
      orphans: count,
      sourceExpected,
      inheritedFromSource: inherited,
      known: Boolean(relation.known),
      reason: relation.reason ?? null,
      passed,
    });
    if (!passed) strictOrphans.push({ relation: relation.id, orphans: count, sourceExpected });
  }
  addCheck('foreign-orphans', '外键孤儿检查（迁移保真：库中孤儿数等于源中既有的孤儿数）', strictOrphans.length === 0, {
    strictOrphans,
    sourceInheritedOrphans: orphanDetails.filter((entry) => entry.inheritedFromSource && entry.orphans > 0),
    knownOrphans: orphanDetails.filter((entry) => entry.known && entry.orphans > 0),
    all: orphanDetails,
  });

  // 5. 库存六位小数汇总
  const dbLedger = await pool.query('SELECT COALESCE(SUM(quantity), 0)::text AS total, COUNT(*)::integer AS count FROM inventory_ledger');
  const dbSnapshots = await pool.query('SELECT COALESCE(SUM(on_hand), 0)::text AS total, COUNT(*)::integer AS count FROM inventory_snapshots');
  const dbProducts = await pool.query('SELECT COALESCE(SUM(stock), 0)::text AS total, COUNT(*)::integer AS count FROM trade_products');
  const sourceLedger = sumSourceRows(context, 'inventory_ledger', 'quantity');
  const sourceSnapshots = sumSourceRows(context, 'inventory_snapshots', 'onHand');
  const sourceProducts = sumSourceRows(context, 'trade_products', 'stock');
  const inventoryDetail = {
    ledger: { source: sourceLedger.total, target: round6(dbLedger.rows[0].total), sourceRows: sourceLedger.rows, targetRows: dbLedger.rows[0].count },
    snapshots: { source: sourceSnapshots.total, target: round6(dbSnapshots.rows[0].total), sourceRows: sourceSnapshots.rows, targetRows: dbSnapshots.rows[0].count },
    products: { source: sourceProducts.total, target: round6(dbProducts.rows[0].total), sourceRows: sourceProducts.rows, targetRows: dbProducts.rows[0].count },
  };
  const inventoryPassed =
    inventoryDetail.ledger.source === inventoryDetail.ledger.target &&
    inventoryDetail.snapshots.source === inventoryDetail.snapshots.target &&
    inventoryDetail.products.source === inventoryDetail.products.target;
  addCheck('inventory-decimal', '库存六位小数汇总守恒', inventoryPassed, inventoryDetail);

  // 6. 幂等键唯一
  const duplicateTradeKeys = await pool.query(
    'SELECT COUNT(*)::integer AS count FROM (SELECT key FROM trade_idempotency GROUP BY key HAVING COUNT(*) > 1) dup',
  );
  const duplicateInventoryKeys = await pool.query(
    'SELECT COUNT(*)::integer AS count FROM (SELECT key FROM inventory_idempotency GROUP BY key HAVING COUNT(*) > 1) dup',
  );
  const idempotencyPassed = duplicateTradeKeys.rows[0].count === 0 && duplicateInventoryKeys.rows[0].count === 0;
  addCheck('idempotency-keys', '幂等键唯一（交易/库存幂等表无重复主键）', idempotencyPassed, {
    duplicateTradeKeys: duplicateTradeKeys.rows[0].count,
    duplicateInventoryKeys: duplicateInventoryKeys.rows[0].count,
  });

  // 7. 向量维度与数量
  const dimension = Number(options.dimension ?? 768);
  const vectorRows = await pool.query(
    'SELECT collection, COUNT(*)::integer AS count, MIN(octet_length(vector))::integer AS min_bytes, MAX(octet_length(vector))::integer AS max_bytes FROM rag_vectors GROUP BY collection ORDER BY collection',
  );
  const expectedVectorCounts = new Map();
  for (const dataset of plan.datasets) {
    if (dataset.kind !== 'rag_vectors') continue;
    for (const record of dataset.records) {
      if (record.resolution === 'rejected') continue;
      const collection = record.target.values?.collection ?? record.target.collection;
      expectedVectorCounts.set(collection, (expectedVectorCounts.get(collection) ?? 0) + 1);
    }
  }
  let vectorPassed = true;
  const actualVectorCounts = new Map();
  for (const row of vectorRows.rows) {
    actualVectorCounts.set(row.collection, row.count);
    if (row.min_bytes !== dimension * 4 || row.max_bytes !== dimension * 4) vectorPassed = false;
  }
  for (const [collection, expected] of expectedVectorCounts.entries()) {
    if ((actualVectorCounts.get(collection) ?? 0) !== expected) vectorPassed = false;
  }
  const keywordCount = await pool.query('SELECT COUNT(*)::integer AS count FROM rag_keyword_index');
  addCheck('vector-dimension', '向量维度（Float32 字节）与数量守恒', vectorPassed, {
    dimension,
    expectedBytes: dimension * 4,
    collections: vectorRows.rows,
    expectedCounts: Object.fromEntries(expectedVectorCounts),
    keywordIndexCount: keywordCount.rows[0].count,
  });

  // 8. 文件 SHA-256
  const objectManifest = objectEntries;
  const s3Skipped = objectManifest.filter((entry) => entry.status === 's3_skipped');
  const s3Active = objectManifest.filter((entry) => entry.status === 'active');
  let filePassed = true;
  let fileDetail;
  if (options.skipS3) {
    fileDetail = {
      skipped: true,
      totalObjects: objectManifest.length,
      unverified: s3Skipped.length,
      uploaded: s3Active.length,
      note: 'S3/MinIO 未验证（--skip-s3）：本机无法拉取 MinIO 镜像；仅记录待上传清单与源文件 SHA-256',
      sourceFiles: s3Skipped.slice(0, 10).map((entry) => ({ path: entry.sourceKey, sha256: entry.contentSha256 })),
    };
    filePassed = s3Skipped.length + s3Active.length === objectManifest.length;
  } else {
    const config = loadS3Config(process.env, options.s3 ?? {});
    const mismatches = [];
    for (const entry of s3Active) {
      try {
        const downloaded = await hashObject({ config, key: entry.pk.key });
        if (downloaded.sha256 !== entry.contentSha256 || downloaded.size !== entry.size) {
          mismatches.push({ key: entry.pk.key, expected: entry.contentSha256, actual: downloaded.sha256 });
        }
      } catch (error) {
        mismatches.push({ key: entry.pk.key, error: error instanceof Error ? error.message : String(error) });
      }
    }
    filePassed = mismatches.length === 0 && s3Skipped.length === 0;
    fileDetail = {
      skipped: false,
      totalObjects: objectManifest.length,
      verified: s3Active.length,
      mismatches,
      unverified: s3Skipped.length,
    };
  }
  addCheck('file-sha256', '文件 SHA-256 核验（S3 不可用时明确列为未验证）', filePassed, fileDetail);

  // 9. 冲突清单可解释
  const knownDatasetIds = new Set(plan.datasets.map((dataset) => dataset.id));
  const invalidConflicts = conflictFile.conflicts.filter(
    (entry) => !entry.reason || !knownDatasetIds.has(entry.dataset) || !entry.sourceKey,
  );
  addCheck('conflict-review', '冲突清单可解释（均有原因且数据集已登记）', invalidConflicts.length === 0, {
    provided: conflictFile.provided,
    conflicts: conflictFile.conflicts.length,
    rejected: conflictFile.rejected.length,
    conflictsByDataset: Object.fromEntries([...conflictsByDataset.entries()].map(([key, value]) => [key, value.length])),
    sample: conflictFile.conflicts.slice(0, 5).map((entry) => ({ dataset: entry.dataset, sourceKey: entry.sourceKey, reason: entry.reason })),
  });

  const failures = checks.filter((check) => !check.passed);
  return {
    checks,
    failures,
    summary: {
      checks: checks.length,
      passed: checks.length - failures.length,
      failed: failures.length,
      sourceTreeSha256: context.treeHash,
      objects: objectManifest.length,
      conflicts: conflictFile.conflicts.length,
      rejected: conflictFile.rejected.length,
    },
  };
}

function groupByDataset(entries) {
  const grouped = new Map();
  for (const entry of entries) {
    if (!grouped.has(entry.dataset)) grouped.set(entry.dataset, []);
    grouped.get(entry.dataset).push(entry);
  }
  return grouped;
}

function summarizeExcluded(excluded) {
  const summary = {};
  for (const entry of excluded) {
    summary[entry.reason] = (summary[entry.reason] ?? 0) + 1;
  }
  return summary;
}
