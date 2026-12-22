/**
 * 导入数据集注册表与规划（plan）构建
 *
 * 每个数据集声明：源（SQLite 表 / JSON 文件 / 向量库 / 对象文件）、目标（业务表 /
 * app_state_records / rag_vectors / rag_keyword_index / storage_objects / 元数据补丁），
 * 以及稳定源键 + 目标内容 hash。
 *
 * 约束：
 *  - 源表/源文件必须显式登记；未知源表、未知字段、未知 JSON 结构一律报错（dry-run 失败）；
 *  - 不做 last-write-wins：同一目标键出现不同 hash 时进入冲突清单；
 *  - 数据集顺序即导入顺序（身份 -> 普通业务 -> 交易/库存/财务 -> 低频状态 -> 向量 -> 文件）。
 */

import {
  normalizeTargetValue,
  requireTable,
  requiredColumns,
  targetKeyOf,
  targetPrimaryKey,
} from './schema.mjs';
import {
  canonicalJson,
  epochSecondsToIso,
  hashTarget,
  parseDoubleJsonText,
  parseJsonText,
  sha256Buffer,
  sha256Text,
  snakeCase,
  toBooleanValue,
  toIsoTimestamp,
} from './util.mjs';

/** 导入映射表所用的 app_state_records 集合（与权威配置集合隔离） */
export const MANIFEST_COLLECTION = 'import.manifest';
/** 低频 JSON 归档集合前缀（运行时白名单未登记，需后续接入读取路径） */
export const ARCHIVE_COLLECTION_PREFIX = 'import.archive.';

/** 源 SQLite 中显式排除的表（不计入业务数据） */
export const EXCLUDED_SOURCE_TABLES = {
  _migrations: '源 SQLite 迁移元数据（目标 PostgreSQL 使用 _migrations 表，禁止混用）',
  test_persistence: '历史测试表，非业务数据',
};

export class DatasetPlanError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatasetPlanError';
  }
}

// ---------------------------------------------------------------------------
// 通用映射
// ---------------------------------------------------------------------------

/** 把值按目标列类型做最后归一（jsonb 字符串再解析、布尔/时间兜底转换） */
function applyTargetType(values, tableName, schema) {
  const table = requireTable(schema, tableName);
  for (const [columnName, value] of Object.entries(values)) {
    if (value === undefined) {
      delete values[columnName];
      continue;
    }
    const column = table.columns.get(columnName);
    if (!column) {
      throw new DatasetPlanError('表 ' + tableName + ' 不存在目标列：' + columnName);
    }
    if (value === null) continue;
    if (column.category === 'jsonb' && typeof value === 'string') {
      values[columnName] = parseJsonText(value, columnName);
    } else if (column.category === 'boolean' && typeof value !== 'boolean') {
      values[columnName] = toBooleanValue(value, columnName);
    } else if (column.category === 'timestamptz' && !(value instanceof Date) && typeof value !== 'string') {
      values[columnName] = toIsoTimestamp(value, columnName);
    } else if ((column.category === 'date' || column.category === 'timestamptz') && value instanceof Date) {
      values[columnName] = value.toISOString();
    }
  }
  const missing = requiredColumns(schema, tableName).filter(
    (column) => values[column] === undefined || values[column] === null,
  );
  if (missing.length > 0) {
    throw new DatasetPlanError('表 ' + tableName + ' 缺少必填列：' + missing.join(', '));
  }
}

/**
 * 通用行映射。
 * @param {object} options
 * @param {Map} options.schema 目标 schema
 * @param {string} options.table 目标表
 * @param {object} options.row 源行
 * @param {object} [options.overrides] 源字段 -> 目标字段（null 表示显式忽略）
 * @param {string[]} [options.ignore] 显式忽略的源字段
 * @param {object} [options.transforms] 源字段 -> 'json' | 'doubleJson' | 'bool' | 'epochSeconds' | 'iso'
 * @param {Function} [options.derive] (row, values) => 额外目标列
 * @param {object} [options.defaults] 缺省目标列
 */
export function mapGenericRow(options) {
  const { schema, table, row, overrides = {}, ignore = [], transforms = {}, derive, defaults = {} } = options;
  const tableSchema = requireTable(schema, table);
  const values = {};
  const unmatched = [];
  for (const [sourceKey, rawValue] of Object.entries(row)) {
    if (ignore.includes(sourceKey)) continue;
    if (overrides[sourceKey] === null) continue;
    const targetName = overrides[sourceKey] ?? snakeCase(sourceKey);
    if (!tableSchema.columns.has(targetName)) {
      unmatched.push(sourceKey + '(->' + targetName + ')');
      continue;
    }
    let value = rawValue;
    const transform = transforms[sourceKey];
    if (value !== null && value !== undefined) {
      if (transform === 'json') value = parseJsonText(value, sourceKey);
      else if (transform === 'doubleJson') value = parseDoubleJsonText(value, sourceKey);
      else if (transform === 'bool') value = toBooleanValue(value, sourceKey);
      else if (transform === 'epochSeconds') value = epochSecondsToIso(value, sourceKey);
      else if (transform === 'iso') value = toIsoTimestamp(value, sourceKey);
    }
    values[targetName] = value;
  }
  if (unmatched.length > 0) {
    throw new DatasetPlanError(
      '表 ' + table + ' 存在未映射源字段：' + unmatched.join(', ') + '（必须显式 ignore/override，禁止静默丢字段）',
    );
  }
  if (derive) {
    const derived = derive(row, values) ?? {};
    for (const [column, value] of Object.entries(derived)) {
      values[column] = value;
    }
  }
  for (const [column, value] of Object.entries(defaults)) {
    if (values[column] === undefined) values[column] = value;
  }
  applyTargetType(values, table, schema);
  return values;
}

/** 构建 hash 载荷（与目标写入内容一一对应，跨运行稳定） */
function buildHashPayload(schema, target) {
  if (target.kind === 'table' || target.kind === 'rag_vectors' || target.kind === 'rag_keywords') {
    const normalizedValues = {};
    for (const [column, value] of Object.entries(target.values)) {
      normalizedValues[column] = normalizeTargetValue(schema, target.table, column, value);
    }
    const normalizedPk = {};
    for (const [column, value] of Object.entries(target.pk)) {
      normalizedPk[column] = normalizeTargetValue(schema, target.table, column, value);
    }
    return { kind: target.kind, table: target.table, pk: normalizedPk, values: normalizedValues };
  }
  if (target.kind === 'app_state') {
    return { kind: 'app_state', collection: target.collection, recordId: target.recordId, payload: target.payload };
  }
  if (target.kind === 'metadata_patch') {
    return {
      kind: 'metadata_patch',
      table: target.table,
      rowId: target.rowId,
      field: target.field,
      append: target.append,
    };
  }
  if (target.kind === 'storage_object') {
    return {
      kind: 'storage_object',
      sourcePath: target.sourcePath,
      contentSha256: target.contentSha256,
      size: target.size,
      objectKey: target.objectKey,
    };
  }
  throw new DatasetPlanError('未知目标类型：' + target.kind);
}

/** 构建一条导入记录（稳定源键 + 目标键 + 内容 hash） */
function makeRecord(schema, datasetId, sourceKey, target, meta = {}) {
  return {
    dataset: datasetId,
    sourceKey: String(sourceKey),
    targetKey: targetKeyOf(target.kind, target),
    hash: hashTarget(buildHashPayload(schema, target)),
    target,
    sourceRecords: meta.sourceRecords ?? 1,
  };
}

function ensureSourceTable(context, tableName) {
  if (!context.sqliteTables(context.mainSqlite).includes(tableName)) {
    throw new DatasetPlanError('源 SQLite 缺少已登记的表：' + tableName);
  }
}

/** 基于 SQLite 表构建通用数据集 */
function buildSqliteTableDataset(context, schema, spec) {
  ensureSourceTable(context, spec.sourceTable);
  const rows = context.sqliteRows(context.mainSqlite, spec.sourceTable);
  const pkColumns = context.sqlitePrimaryKeyColumns(context.mainSqlite, spec.sourceTable);
  const records = rows.map((row) => {
    const values = mapGenericRow({ schema, table: spec.targetTable, row, ...spec });
    const pk = targetPrimaryKey(schema, spec.targetTable, values);
    const sourceKey = pkColumns.map((column) => String(row[column])).join('|');
    return makeRecord(schema, spec.id, sourceKey, { kind: 'table', table: spec.targetTable, pk, values });
  });
  return {
    id: spec.id,
    label: spec.label ?? spec.id,
    kind: 'table',
    source: { type: 'sqlite', file: context.mainSqlite, table: spec.sourceTable },
    target: { type: 'table', table: spec.targetTable },
    sourceCount: rows.length,
    records,
  };
}

/** 基于 JSON 数组构建通用表数据集 */
function buildJsonTableDataset(context, schema, spec) {
  const data = context.json(spec.sourceFile);
  const items = spec.extract ? spec.extract(data) : data;
  if (!Array.isArray(items)) {
    throw new DatasetPlanError('JSON 数据集 ' + spec.id + ' 期望数组，实际为 ' + typeof items);
  }
  const idField = spec.idField ?? 'id';
  const records = items.map((item, index) => {
    const values = mapGenericRow({ schema, table: spec.targetTable, row: item, ...spec });
    const pk = targetPrimaryKey(schema, spec.targetTable, values);
    const sourceKey = item[idField] !== undefined ? String(item[idField]) : String(index);
    return makeRecord(schema, spec.id, sourceKey, { kind: 'table', table: spec.targetTable, pk, values });
  });
  return {
    id: spec.id,
    label: spec.label ?? spec.id,
    kind: 'table',
    source: { type: 'json', file: spec.sourceFile },
    target: { type: 'table', table: spec.targetTable },
    sourceCount: items.length,
    records,
  };
}

/** app_state_records 逐条归档数据集 */
function buildAppStateItemDataset(context, spec) {
  const data = context.json(spec.sourceFile);
  const items = spec.extract ? spec.extract(data) : data;
  if (!Array.isArray(items)) {
    throw new DatasetPlanError('JSON 数据集 ' + spec.id + ' 期望数组');
  }
  const records = items.map((item, index) => {
    const sourceKey = item?.id !== undefined ? String(item.id) : String(index);
    const collection = ARCHIVE_COLLECTION_PREFIX + spec.collection;
    const recordId = spec.recordId ? spec.recordId(item, index) : sourceKey;
    return makeRecord(undefined, spec.id, sourceKey, { kind: 'app_state', collection, recordId, payload: item });
  });
  return {
    id: spec.id,
    label: spec.label ?? spec.id,
    kind: 'app_state',
    source: { type: 'json', file: spec.sourceFile },
    target: { type: 'app_state', collection: ARCHIVE_COLLECTION_PREFIX + spec.collection },
    sourceCount: items.length,
    records,
  };
}

/** app_state_records 整文件归档（payload 为低频配置/快照对象） */
function buildAppStateAggregateDataset(context, spec) {
  const data = context.json(spec.sourceFile);
  const payload = spec.payload ? spec.payload(data) : data;
  const sourceCount = spec.sourceCount ? spec.sourceCount(data) : 1;
  const recordId = spec.recordId ? spec.recordId(data) : 'snapshot';
  const collection = spec.collection.startsWith('import.') ? spec.collection : ARCHIVE_COLLECTION_PREFIX + spec.collection;
  const records = [];
  if (sourceCount > 0) {
    records.push(
      makeRecord(undefined, spec.id, recordId, {
        kind: 'app_state',
        collection,
        recordId,
        payload,
      }, { sourceRecords: sourceCount }),
    );
  }
  return {
    id: spec.id,
    label: spec.label ?? spec.id,
    kind: 'app_state',
    source: { type: 'json', file: spec.sourceFile },
    target: { type: 'app_state', collection },
    sourceCount,
    records,
  };
}

/** 元数据补丁数据集（把关联对象追加进既有行的 jsonb 字段，p3 的 accountLinks 设计） */
function buildMetadataPatchDataset(context, spec) {
  const data = context.json(spec.sourceFile);
  const items = spec.extract ? spec.extract(data) : data;
  if (!Array.isArray(items)) throw new DatasetPlanError('补丁数据集 ' + spec.id + ' 期望数组');
  const records = items.map((item, index) => {
    const sourceKey = item?.id !== undefined ? String(item.id) : String(index);
    const rowId = spec.rowId(item);
    const append = spec.append(item);
    return makeRecord(undefined, spec.id, sourceKey, {
      kind: 'metadata_patch',
      table: spec.targetTable,
      rowId,
      field: spec.field,
      append,
    });
  });
  return {
    id: spec.id,
    label: spec.label ?? spec.id,
    kind: 'metadata_patch',
    source: { type: 'json', file: spec.sourceFile },
    target: { type: 'metadata_patch', table: spec.targetTable },
    sourceCount: items.length,
    records,
  };
}

// ---------------------------------------------------------------------------
// 文件对象
// ---------------------------------------------------------------------------

/** 由源相对路径生成稳定的对象 key（导入幂等的关键：同源路径永远同 key） */
export function buildImportedObjectKey(relativePath) {
  const normalized = String(relativePath).replaceAll('\\', '/');
  const segments = normalized.split('/');
  const fileName = segments.pop() ?? 'file';
  const safeSegments = segments
    .map((segment) => segment.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, ''))
    .filter((segment) => segment.length > 0);
  const dotIndex = fileName.lastIndexOf('.');
  const rawStem = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
  const extension = dotIndex > 0 ? fileName.slice(dotIndex + 1).replace(/[^A-Za-z0-9]/g, '') : '';
  const safeStem = rawStem.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'file';
  const hashPrefix = sha256Text(normalized).slice(0, 12);
  const keyName = hashPrefix + '-' + safeStem.slice(0, 80) + (extension ? '.' + extension : '');
  return ['migration', ...safeSegments, keyName].join('/');
}

function buildObjectDataset(context) {
  const objectEntries = context.imported.filter((entry) => entry.target === 's3');
  const records = objectEntries.map((entry) => {
    const contentSha256 = entry.sha256;
    return makeRecord(undefined, 'storage_objects', entry.path, {
      kind: 'storage_object',
      sourcePath: entry.path,
      contentSha256,
      size: entry.size,
      objectKey: buildImportedObjectKey(entry.path),
    }, { sourceRecords: 1 });
  });
  return {
    id: 'storage_objects',
    label: '持久文件对象（S3）',
    kind: 'storage_object',
    source: { type: 'objects', directory: context.sourceDir },
    target: { type: 'storage_objects' },
    sourceCount: objectEntries.length,
    records,
  };
}

// ---------------------------------------------------------------------------
// 向量
// ---------------------------------------------------------------------------

function parseVectorTables(context) {
  const tables = context.sqliteTables(context.vectorSqlite);
  const vectors = new Map();
  const keywords = new Map();
  for (const table of tables) {
    let match = table.match(/^vectors_(.+)$/);
    if (match) {
      vectors.set(match[1], table);
      continue;
    }
    match = table.match(/^keyword_index_(.+)$/);
    if (match) {
      keywords.set(match[1], table);
      continue;
    }
    throw new DatasetPlanError('UNKNOWN_SOURCE_TABLE: vector-store.db 中的未知表 ' + table);
  }
  return { vectors, keywords };
}

function buildVectorDatasets(context, schema) {
  const { vectors, keywords } = parseVectorTables(context);
  const vectorDatasets = [];
  for (const [collection, tableName] of [...vectors.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    const rows = context.sqliteRows(context.vectorSqlite, tableName);
    const records = rows.map((row) => {
      const values = {
        collection,
        id: String(row.id),
        vector: row.vector,
        content: row.content,
        document_id: row.document_id ?? null,
        document_name: row.document_name ?? null,
        chunk_index: row.chunk_index ?? null,
        start_position: row.start_position ?? null,
        end_position: row.end_position ?? null,
        token_count: row.token_count ?? null,
        metadata: row.metadata_json === null ? null : parseJsonText(row.metadata_json, 'metadata_json'),
        created_at: row.created_at ? toIsoTimestamp(row.created_at, 'created_at') : null,
      };
      if (!Buffer.isBuffer(values.vector)) {
        throw new DatasetPlanError('向量表 ' + tableName + ' 的 vector 不是 BLOB');
      }
      return makeRecord(schema, 'rag_vectors', String(row.id), {
        kind: 'rag_vectors',
        table: 'rag_vectors',
        pk: { collection, id: String(row.id) },
        values,
      });
    });
    vectorDatasets.push({
      id: 'rag_vectors_' + collection,
      label: '向量（collection=' + collection + '）',
      kind: 'rag_vectors',
      source: { type: 'vector', file: context.vectorSqlite, table: tableName, collection },
      target: { type: 'rag_vectors', table: 'rag_vectors', collection },
      sourceCount: rows.length,
      records,
    });
  }
  for (const [collection, tableName] of [...keywords.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    const rows = context.sqliteRows(context.vectorSqlite, tableName);
    const records = rows.map((row) => {
      const vectorId = String(row.vector_id);
      return makeRecord(schema, 'rag_keywords', collection + '|' + row.keyword + '|' + vectorId, {
        kind: 'rag_keywords',
        table: 'rag_keyword_index',
        pk: { collection, keyword: String(row.keyword), vector_id: vectorId },
        values: {
          collection,
          keyword: String(row.keyword),
          vector_id: vectorId,
          frequency: row.frequency === null || row.frequency === undefined ? 1 : Number(row.frequency),
        },
      });
    });
    vectorDatasets.push({
      id: 'rag_keywords_' + collection,
      label: '关键词索引（collection=' + collection + '）',
      kind: 'rag_keywords',
      source: { type: 'vector', file: context.vectorSqlite, table: tableName, collection },
      target: { type: 'rag_keywords', table: 'rag_keyword_index', collection },
      sourceCount: rows.length,
      records,
    });
  }
  return vectorDatasets;
}

/** knowledge_vectors.json：Float32 数组 -> bytea，collection 取 knowledgeBaseId（缺省 kb_default） */
function buildKnowledgeJsonVectorDataset(context, schema, dimension) {
  const items = context.json('knowledge_vectors.json');
  if (!Array.isArray(items)) throw new DatasetPlanError('knowledge_vectors.json 期望数组');
  const records = items.map((item) => {
    const vectorValues = Array.isArray(item.vector) ? item.vector : null;
    if (!vectorValues) throw new DatasetPlanError('knowledge_vectors.json 记录缺少 vector 数组：' + item.docId);
    if (vectorValues.length === 0) {
      // 源中大量历史向量已被清空（维度 0），不能伪造向量写入 rag_vectors；显式拒绝并进入拒绝清单
      const rejected = makeRecord(schema, 'rag_vectors_json', String(item.docId), {
        kind: 'rag_vectors',
        table: 'rag_vectors',
        pk: { collection: item.knowledgeBaseId || 'kb_default', id: String(item.docId) },
        values: { collection: item.knowledgeBaseId || 'kb_default', id: String(item.docId), vector: Buffer.alloc(0), content: String(item.content ?? '') },
      });
      rejected.resolution = 'rejected';
      rejected.rejectReason = '源向量为空（维度 0），无法在保持维度的前提下迁移';
      return rejected;
    }
    if (vectorValues.length !== dimension) {
      // 维度不在预期范围的向量无法在不伪造维度的前提下迁移，显式拒绝并进入拒绝清单
      const rejected = makeRecord(schema, 'rag_vectors_json', String(item.docId), {
        kind: 'rag_vectors',
        table: 'rag_vectors',
        pk: { collection: item.knowledgeBaseId || 'kb_default', id: String(item.docId) },
        values: { collection: item.knowledgeBaseId || 'kb_default', id: String(item.docId), vector: Buffer.alloc(0), content: String(item.content ?? '') },
      });
      rejected.resolution = 'rejected';
      rejected.rejectReason =
        '源向量维度 ' + vectorValues.length + ' 与期望维度 ' + dimension + ' 不一致，拒绝迁移（不伪造向量）';
      return rejected;
    }
    const vector = Buffer.alloc(vectorValues.length * 4);
    for (let index = 0; index < vectorValues.length; index += 1) {
      vector.writeFloatLE(Number(vectorValues[index]), index * 4);
    }
    const collection = item.knowledgeBaseId || 'kb_default';
    return makeRecord(schema, 'rag_vectors_json', String(item.docId), {
      kind: 'rag_vectors',
      table: 'rag_vectors',
      pk: { collection, id: String(item.docId) },
      values: {
        collection,
        id: String(item.docId),
        vector,
        content: String(item.content ?? ''),
        document_id: item.documentId ?? null,
        document_name: item.documentName ?? null,
        chunk_index: item.chunkIndex ?? null,
        start_position: null,
        end_position: null,
        token_count: null,
        metadata: {
          knowledgeBaseId: collection,
          fileType: item.fileType ?? null,
          fileSize: item.fileSize ?? null,
          totalChunks: item.totalChunks ?? null,
          uploadedBy: item.uploadedBy ?? null,
        },
        created_at: item.createdAt ? toIsoTimestamp(item.createdAt, 'createdAt') : null,
      },
    });
  });
  return {
    id: 'rag_vectors_json',
    label: '知识库 JSON 向量（Float32 -> bytea）',
    kind: 'rag_vectors',
    source: { type: 'json', file: 'knowledge_vectors.json' },
    target: { type: 'rag_vectors', table: 'rag_vectors', collections: ['kb_default'] },
    sourceCount: items.length,
    records,
  };
}

// ---------------------------------------------------------------------------
// 显式自定义映射（字段语义与目标列名不一致时）
// ---------------------------------------------------------------------------

function buildUsersDataset(context, schema) {
  const data = context.json('users.json');
  const users = Array.isArray(data.users) ? data.users : [];
  const records = users.map((user) => {
    const values = {
      id: String(user.id),
      email: String(user.email),
      name: user.name ?? null,
      password: user.password ?? null,
      avatar: user.avatar ?? null,
      role: user.role ?? 'user',
      organization_id: user.organizationId ?? null,
      is_active: user.isActive !== false,
      last_login_at: user.lastLoginAt ? toIsoTimestamp(user.lastLoginAt, 'lastLoginAt') : null,
      created_at: user.createdAt ? toIsoTimestamp(user.createdAt, 'createdAt') : new Date().toISOString(),
      updated_at: user.updatedAt ? toIsoTimestamp(user.updatedAt, 'updatedAt') : null,
    };
    // permissions 不入库：p3 已改为按 role 推导（users 表无 permissions 列），显式说明避免静默丢字段
    applyTargetType(values, 'users', schema);
    const pk = targetPrimaryKey(schema, 'users', values);
    return makeRecord(schema, 'users', user.id, { kind: 'table', table: 'users', pk, values });
  });
  return {
    id: 'users',
    label: '用户（users.json 权威）',
    kind: 'table',
    source: { type: 'json', file: 'users.json' },
    target: { type: 'table', table: 'users' },
    sourceCount: users.length,
    records,
    note: 'users.json 的 permissions 数组不落库：运行时按 role 推导权限（p3 设计）',
  };
}

function buildOrganizationsDataset(context, schema) {
  const data = context.json('organizations.json');
  const organizations = Array.isArray(data.organizations) ? data.organizations : [];
  const records = organizations.map((organization) => {
    const values = {
      id: String(organization.id),
      name: String(organization.name),
      slug: organization.slug ?? '',
      logo: organization.logo ?? null,
      plan: organization.plan ?? 'free',
      max_users: organization.maxUsers ?? 10,
      max_agents: organization.maxAgents ?? 5,
      features: organization.features ?? [],
      settings: organization.settings ?? {},
      is_active: organization.isActive !== false,
      created_at: organization.createdAt ? toIsoTimestamp(organization.createdAt, 'createdAt') : new Date().toISOString(),
      updated_at: organization.updatedAt ? toIsoTimestamp(organization.updatedAt, 'updatedAt') : null,
    };
    applyTargetType(values, 'organizations', schema);
    const pk = targetPrimaryKey(schema, 'organizations', values);
    return makeRecord(schema, 'organizations', organization.id, { kind: 'table', table: 'organizations', pk, values });
  });
  return {
    id: 'organizations',
    label: '组织（organizations.json 权威）',
    kind: 'table',
    source: { type: 'json', file: 'organizations.json' },
    target: { type: 'table', table: 'organizations' },
    sourceCount: organizations.length,
    records,
  };
}

function buildAuditLogsDataset(context, schema) {
  const items = context.json('audit-logs.json');
  if (!Array.isArray(items)) throw new DatasetPlanError('audit-logs.json 期望数组');
  const records = items.map((item) => {
    const values = {
      id: String(item.id),
      user_id: item.userId ?? null,
      action: String(item.action),
      resource: String(item.resource),
      resource_id: item.resourceId ?? null,
      details: item.details ?? null,
      ip_address: item.ipAddress ?? null,
      user_agent: item.userAgent ?? null,
      organization_id: item.organizationId ?? null,
      created_at: item.timestamp ? toIsoTimestamp(item.timestamp, 'timestamp') : new Date().toISOString(),
    };
    applyTargetType(values, 'audit_logs', schema);
    const pk = targetPrimaryKey(schema, 'audit_logs', values);
    return makeRecord(schema, 'audit_logs', item.id, { kind: 'table', table: 'audit_logs', pk, values });
  });
  return {
    id: 'audit_logs',
    label: '审计日志（audit-logs.json）',
    kind: 'table',
    source: { type: 'json', file: 'audit-logs.json' },
    target: { type: 'table', table: 'audit_logs' },
    sourceCount: items.length,
    records,
  };
}

/** 文档类型归一为 <=20 字符的短类型（目标列 varchar(20)，兼容历史 MIME 类型值） */
function normalizeDocumentFileType(item, filePath) {
  const fileName = String(item.fileName ?? item.name ?? filePath ?? '');
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex > 0) {
    const extension = fileName.slice(dotIndex + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (extension && extension.length <= 20) return extension;
  }
  const raw = String(item.fileType ?? '').toLowerCase().trim();
  if (raw.includes('markdown')) return 'md';
  if (raw.includes('json')) return 'json';
  if (raw.includes('csv')) return 'csv';
  if (raw.includes('text/plain')) return 'txt';
  if (raw && raw.length <= 20) return raw;
  return 'bin';
}

function buildKnowledgeDocumentsDataset(context, schema) {
  const items = context.json('knowledge_documents.json');
  if (!Array.isArray(items)) throw new DatasetPlanError('knowledge_documents.json 期望数组');
  const records = items.map((item) => {
    const content = item.fullContent ?? item.content ?? '';
    const filePath = item.filePath ?? '';
    const derivedKb = (() => {
      if (item.knowledgeBaseId) return item.knowledgeBaseId;
      const match = String(filePath).match(/^uploads\/([^/]+)\//);
      return match ? match[1] : 'kb_default';
    })();
    const fileType = normalizeDocumentFileType(item, filePath);
    const values = {
      id: String(item.id),
      file_name: item.fileName ?? item.name ?? String(item.id),
      file_path: filePath,
      file_type: fileType,
      file_size: item.fileSize ?? item.size ?? Buffer.byteLength(String(content)),
      content: String(content),
      status: item.vectorizedChunks > 0 ? 'completed' : 'pending',
      knowledge_base_id: derivedKb,
      uploaded_by: item.uploadedBy ?? 'migration',
      uploaded_at: item.createdAt ? toIsoTimestamp(item.createdAt, 'createdAt') : new Date().toISOString(),
      metadata: {
        name: item.name ?? null,
        tableName: item.tableName ?? null,
        totalChunks: item.totalChunks ?? null,
        vectorizedChunks: item.vectorizedChunks ?? null,
        size: item.size ?? null,
      },
      created_at: item.createdAt ? toIsoTimestamp(item.createdAt, 'createdAt') : new Date().toISOString(),
    };
    applyTargetType(values, 'documents', schema);
    const pk = targetPrimaryKey(schema, 'documents', values);
    return makeRecord(schema, 'documents_json', String(item.id), { kind: 'table', table: 'documents', pk, values });
  });
  return {
    id: 'documents_json',
    label: '知识库文档（knowledge_documents.json）',
    kind: 'table',
    source: { type: 'json', file: 'knowledge_documents.json' },
    target: { type: 'table', table: 'documents' },
    sourceCount: items.length,
    records,
  };
}

function buildWorkflowsDataset(context, schema) {
  ensureSourceTable(context, 'workflows');
  const rows = context.sqliteRows(context.mainSqlite, 'workflows');
  const records = rows.map((row) => {
    let metadata = {};
    if (row.metadata !== null && row.metadata !== undefined && row.metadata !== '') {
      const decoded = parseDoubleJsonText(row.metadata, 'metadata');
      metadata = decoded && typeof decoded === 'object' && !Array.isArray(decoded) ? decoded : {};
    }
    const values = mapGenericRow({
      schema,
      table: 'workflows',
      row,
      transforms: { tags: 'json', is_template: 'bool', created_at: 'epochSeconds', updated_at: 'epochSeconds' },
      derive: () => ({
        nodes: Array.isArray(metadata.nodes) ? metadata.nodes : [],
        edges: Array.isArray(metadata.edges) ? metadata.edges : [],
        metadata,
      }),
    });
    const pk = targetPrimaryKey(schema, 'workflows', values);
    return makeRecord(schema, 'workflows', String(row.id), { kind: 'table', table: 'workflows', pk, values });
  });
  return {
    id: 'workflows',
    label: '工作流定义（SQLite）',
    kind: 'table',
    source: { type: 'sqlite', file: context.mainSqlite, table: 'workflows' },
    target: { type: 'table', table: 'workflows' },
    sourceCount: rows.length,
    records,
  };
}

function buildWorkflowExecutionDataset(context, schema, sourceTable, targetTable, datasetId, label) {
  ensureSourceTable(context, sourceTable);
  const rows = context.sqliteRows(context.mainSqlite, sourceTable);
  const records = rows.map((row) => {
    const values = mapGenericRow({
      schema,
      table: targetTable,
      row,
      transforms: {
        input: 'doubleJson',
        output: 'doubleJson',
        logs: 'doubleJson',
        metadata: 'doubleJson',
        started_at: 'epochSeconds',
        completed_at: 'epochSeconds',
        created_at: 'epochSeconds',
      },
    });
    const pk = targetPrimaryKey(schema, targetTable, values);
    return makeRecord(schema, datasetId, String(row.id), { kind: 'table', table: targetTable, pk, values });
  });
  return {
    id: datasetId,
    label,
    kind: 'table',
    source: { type: 'sqlite', file: context.mainSqlite, table: sourceTable },
    target: { type: 'table', table: targetTable },
    sourceCount: rows.length,
    records,
  };
}

// ---------------------------------------------------------------------------
// SQLite 表规格（sourceTable -> targetTable）
// ---------------------------------------------------------------------------

/** 简化：源表与目标表同名、默认 camelCase->snake_case */
function table(sourceTable, targetTable = sourceTable, extra = {}) {
  return { id: sourceTable, sourceTable, targetTable, ...extra };
}

const SQLITE_TABLE_SPECS = [
  // 平台账号（SQLite 含真实 cookie，作为权威来源先导入）
  table('platform_accounts', 'platform_accounts', {
    label: '平台账号（SQLite 权威）',
    transforms: { cookies_json: 'json', permissions: 'json', metadata: 'json', auto_sync: 'bool' },
  }),
  // 普通业务
  table('agents', 'agents', {
    label: 'Agent（SQLite）',
    transforms: { capabilities: 'json', is_active: 'bool' },
    ignore: ['status'],
    note: 'agents.status 不落库：PostgreSQL agents 表以 is_active 表达启用状态',
  }),
  table('tasks', 'tasks', { transforms: { metadata: 'json' } }),
  table('knowledge_bases', 'knowledge_bases', { transforms: { is_active: 'bool' } }),
  table('chat_sessions', 'chat_sessions', { transforms: { messages: 'json' } }),
  table('conversation_sessions', 'conversation_sessions', {
    overrides: { agentId: 'agent_id', messages: 'content' },
    ignore: ['agentName', 'lastMessage', 'messageCount'],
    note: 'conversation_sessions 的 agentName/lastMessage/messageCount 在目标表无列，显式忽略',
  }),
  table('conversations', 'conversations'),
  table('conversation_boxes', 'conversation_boxes', { overrides: { name: 'title' } }),
  table('conversation_box_agents', 'conversation_box_agents', { overrides: { createdAt: 'joined_at' } }),
  table('conversation_box_messages', 'conversation_box_messages', {
    overrides: { senderId: 'sender_agent_id' },
    derive: () => ({ sender_type: 'agent' }),
    note: '历史表以 senderId 标识发送者，迁移后按 agent 类型写入 sender_type',
  }),
  table('conversation_box_agent_responses', 'conversation_box_agent_responses'),
  table('task_deliverables', 'task_deliverables', { transforms: { metadata: 'json' } }),
  table('documents', 'documents', {
    overrides: { title: 'file_name' },
    ignore: ['contentHash'],
    derive: (row) => ({
      file_path: '',
      file_type: 'txt',
      file_size: row.content ? Buffer.byteLength(String(row.content)) : 0,
      uploaded_by: 'migration',
      uploaded_at: row.createdAt ?? new Date().toISOString(),
    }),
    note: 'SQLite documents 历史列与目标差异较大，空表；派生 file_path/uploaded_by 以保障必填语义',
  }),
  table('crawler_tasks', 'crawler_tasks', { transforms: { config: 'json' } }),
  table('crawler_results', 'crawler_results', { transforms: { data: 'json', images: 'json', metadata: 'json' } }),
  table('diligence_reports', 'diligence_reports', {
    transforms: { details: 'json', basicInfo: 'json', verifiedData: 'json', dataSources: 'json' },
  }),
  table('data_sources', 'data_sources', {
    overrides: { config: 'data' },
    ignore: ['url'],
    transforms: { config: 'json' },
    derive: (row) => ({ created_by: 'migration', metadata: { url: row.url ?? null } }),
    note: 'data_sources 的 url 在目标表无列，写入 metadata.url',
  }),
  table('analysis_reports', 'analysis_reports', {
    overrides: { content: 'summary' },
    derive: () => ({ type: 'analysis', created_by: 'migration' }),
  }),
  table('ai_model_call_logs', 'ai_model_call_logs', {
    overrides: { model: 'model_id', type: 'model_type', tokensUsed: 'total_tokens', errorMessage: 'error_message' },
    ignore: ['prompt', 'response'],
    transforms: { success: 'bool' },
    derive: (row) => ({
      model_name: String(row.model ?? ''),
      provider: 'unknown',
      latency: 0,
      request_type: String(row.type ?? 'chat'),
    }),
    note: '历史 ai_model_call_logs 为空表；派生目标必填列 model_name/provider/latency/request_type',
  }),
  table('agent_api_configs', 'agent_api_configs', {
    transforms: {
      headers: 'json',
      query_params: 'json',
      auth_config: 'json',
      metadata: 'json',
      is_active: 'bool',
    },
  }),
  table('seed_status', 'seed_status', { overrides: { updatedAt: 'updated_at' } }),
  table('auto_saves', 'auto_saves', { transforms: { data: 'json', synced: 'bool' } }),
  // 交易 / 库存 / 财务
  table('trade_customers', 'trade_customers', { transforms: { tags: 'json' } }),
  table('trade_products', 'trade_products', { transforms: { images: 'json' } }),
  table('trade_orders', 'trade_orders', { transforms: { items: 'json' } }),
  table('trade_suppliers', 'trade_suppliers', { transforms: { products: 'json' } }),
  table('trade_idempotency', 'trade_idempotency', { transforms: { result: 'json' } }),
  table('inventory_warehouses', 'inventory_warehouses', { transforms: { isActive: 'bool' } }),
  table('inventory_ledger', 'inventory_ledger'),
  table('inventory_idempotency', 'inventory_idempotency'),
  table('inventory_snapshots', 'inventory_snapshots'),
  table('inventory_reconciliation_runs', 'inventory_reconciliation_runs'),
  table('inventory_reconciliation_items', 'inventory_reconciliation_items'),
  table('sales_orders', 'sales_orders'),
  table('sales_order_lines', 'sales_order_lines'),
  table('sales_order_status_log', 'sales_order_status_log'),
  table('purchase_orders', 'purchase_orders'),
  table('purchase_order_lines', 'purchase_order_lines'),
  table('purchase_order_status_log', 'purchase_order_status_log'),
  table('purchase_receipts', 'purchase_receipts'),
  table('purchase_receipt_lines', 'purchase_receipt_lines'),
  table('shipments', 'shipments'),
  table('shipment_lines', 'shipment_lines'),
  table('tracking_events', 'tracking_events'),
  table('finance_documents', 'finance_documents'),
  table('cost_allocations', 'cost_allocations'),
  table('settlements', 'settlements'),
  table('settlement_allocations', 'settlement_allocations'),
  table('profit_snapshots', 'profit_snapshots'),
  // 灰度
  table('gray_flags', 'gray_flags', {
    transforms: {
      enabled: 'bool',
      tenantAllowlist: 'json',
      tenantBlocklist: 'json',
      shopAllowlist: 'json',
      warehouseAllowlist: 'json',
    },
  }),
  table('gray_tenant_stages', 'gray_tenant_stages'),
  table('gray_shadow_runs', 'gray_shadow_runs'),
  table('gray_shadow_diffs', 'gray_shadow_diffs'),
  table('gray_metric_snapshots', 'gray_metric_snapshots', { transforms: { breaches: 'json' } }),
  table('gray_rollback_events', 'gray_rollback_events'),
  table('gray_dead_letters', 'gray_dead_letters', { transforms: { payload: 'json' } }),
  table('gray_cutovers', 'gray_cutovers'),
  // HR / 资产
  table('departments', 'departments'),
  table('employees', 'employees', {
    overrides: { salary: 'base_salary' },
    derive: (row) => ({ employee_no: 'EMP-' + String(row.id) }),
  }),
  table('attendance_records', 'attendance_records', {
    overrides: { employeeId: 'employee_id', checkInTime: 'clock_in', checkOutTime: 'clock_out' },
  }),
  table('leave_requests', 'leave_requests', {
    overrides: { type: 'leave_type' },
    derive: (row) => {
      const start = row.startDate ? new Date(row.startDate) : null;
      const end = row.endDate ? new Date(row.endDate) : null;
      const days = start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
        ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1)
        : 0;
      return { days };
    },
  }),
  table('performance_reviews', 'performance_reviews', {
    overrides: { reviewPeriod: 'period', comments: 'feedback' },
    derive: () => ({ reviewer_id: 'migration', type: 'annual' }),
  }),
  table('salary_records', 'salary_records', { derive: () => ({ created_by: 'migration' }) }),
  table('job_positions', 'job_positions', { derive: () => ({ created_by: 'migration' }) }),
  table('job_applications', 'job_applications', {
    overrides: { applicantName: 'candidate_name', applicantEmail: 'candidate_email', applicantPhone: 'candidate_phone', resume: 'resume_url' },
  }),
  table('assets', 'assets', {
    overrides: { type: 'category', purchasePrice: 'purchase_price', purchaseDate: 'purchase_date' },
    derive: (row) => ({ asset_no: 'ASSET-' + String(row.id), created_by: 'migration' }),
  }),
];

const SQLITE_KNOWN_SOURCE_TABLES = new Set([
  ...SQLITE_TABLE_SPECS.map((spec) => spec.sourceTable),
  ...Object.keys(EXCLUDED_SOURCE_TABLES),
  'workflows',
  'workflow_executions',
  'workflow_step_executions',
]);

// ---------------------------------------------------------------------------
// 规划（plan）构建
// ---------------------------------------------------------------------------

/**
 * 构建导入计划（dry-run / apply / verify 共用）。
 *
 * @returns {Promise<{datasets: object[], errors: string[], predictedConflicts: object[], summary: object}>}
 */
export async function buildPlan({ context, schema, dimension = 768 }) {
  const datasets = [];
  const errors = [];
  if (context.errors.length > 0) {
    // 源文件分类失败时立即返回，避免继续打开缺失的数据库/JSON 造成误导性错误
    return {
      datasets,
      errors: context.errors.map((error) => error.path + ': ' + error.message),
      predictedConflicts: [],
      summary: { datasets: 0, sourceRecords: 0, plannedRecords: 0, conflictRecords: 0, duplicateRecords: 0, rejectedRecords: 0, objectFiles: 0, objectBytes: 0 },
    };
  }
  const mainSqliteTables = context.sqliteTables(context.mainSqlite);
  for (const tableName of mainSqliteTables) {
    if (!SQLITE_KNOWN_SOURCE_TABLES.has(tableName)) {
      errors.push('UNKNOWN_SOURCE_TABLE: zaep.db 中存在未登记的源表 ' + tableName);
    }
  }
  if (context.errors.length > 0) {
    for (const error of context.errors) errors.push(error.path + ': ' + error.message);
  }

  const run = (builder) => {
    try {
      const dataset = builder();
      if (dataset.records.length > 0) {
        for (const record of dataset.records) {
          if (record.target.kind === 'table' || record.target.kind === 'rag_vectors' || record.target.kind === 'rag_keywords') {
            // 触发一次主键/列完整性校验（空数组不会进入这里）
            requireTable(schema, record.target.table);
          }
        }
      }
      datasets.push(dataset);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  };

  // 身份域
  run(() => buildUsersDataset(context, schema));
  run(() => buildOrganizationsDataset(context, schema));
  const sqliteSpecs = [...SQLITE_TABLE_SPECS];
  const specById = new Map(sqliteSpecs.map((spec) => [spec.id, spec]));
  run(() => buildSqliteTableDataset(context, schema, specById.get('platform_accounts')));
  run(() =>
    buildMetadataPatchDataset(context, {
      id: 'platform_account_links',
      label: '平台账号-用户关联（accounts.json -> metadata.accountLinks）',
      sourceFile: 'accounts.json',
      targetTable: 'platform_accounts',
      field: 'accountLinks',
      extract: (data) => (Array.isArray(data.accountLinks) ? data.accountLinks : []),
      rowId: (link) => String(link.platformAccountId),
      append: (link) => link,
    }),
  );
  run(() =>
    buildJsonTableDataset(context, schema, {
      id: 'platform_accounts_json',
      label: '平台账号（accounts.json 镜像，冲突时进入清单）',
      sourceFile: 'accounts.json',
      sourceTable: 'platform_accounts',
      targetTable: 'platform_accounts',
      extract: (data) => (Array.isArray(data.accounts) ? data.accounts : []),
      transforms: { cookiesJson: 'json', permissions: 'json', metadata: 'json', autoSync: 'bool' },
      ignore: ['linkedUserId'],
      note: 'linkedUserId 不落库（运行时按 metadata.accountLinks 推导）；JSON 中 cookies 已脱敏，与 SQLite 权威行会形成冲突清单',
    }),
  );

  // 普通业务
  for (const id of ['agents', 'tasks', 'knowledge_bases']) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }
  run(() =>
    buildJsonTableDataset(context, schema, {
      id: 'knowledge_bases_json',
      label: '知识库（knowledge_bases.json 镜像，冲突时进入清单）',
      sourceFile: 'knowledge_bases.json',
      sourceTable: 'knowledge_bases',
      targetTable: 'knowledge_bases',
    }),
  );
  for (const id of ['chat_sessions', 'conversation_sessions', 'conversations', 'conversation_boxes', 'conversation_box_agents', 'conversation_box_messages', 'conversation_box_agent_responses', 'task_deliverables', 'documents']) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }
  run(() => buildKnowledgeDocumentsDataset(context, schema));
  run(() =>
    buildJsonTableDataset(context, schema, {
      id: 'document_versions_json',
      label: '文档版本（doc_versions.json）',
      sourceFile: 'doc_versions.json',
      extract: (data) => (Array.isArray(data.versions) ? data.versions : []),
      targetTable: 'document_versions',
    }),
  );
  run(() => buildAuditLogsDataset(context, schema));
  run(() =>
    buildJsonTableDataset(context, schema, {
      id: 'conversations_json',
      label: '会话记录（conversations.json）',
      sourceFile: 'conversations.json',
      targetTable: 'conversations',
    }),
  );
  for (const id of ['crawler_tasks', 'crawler_results', 'diligence_reports', 'data_sources', 'analysis_reports', 'ai_model_call_logs']) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }
  run(() => buildWorkflowsDataset(context, schema));
  run(() => buildWorkflowExecutionDataset(context, schema, 'workflow_executions', 'workflow_executions', 'workflow_executions', '工作流执行记录（SQLite）'));
  run(() => buildWorkflowExecutionDataset(context, schema, 'workflow_step_executions', 'workflow_step_executions', 'workflow_step_executions', '工作流步骤执行记录（SQLite）'));
  for (const id of ['agent_api_configs', 'seed_status', 'auto_saves']) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }

  // 交易 / 库存 / 财务 / 灰度
  const tradeIds = [
    'trade_customers', 'trade_products', 'trade_orders', 'trade_suppliers', 'trade_idempotency',
    'inventory_warehouses', 'inventory_ledger', 'inventory_idempotency', 'inventory_snapshots',
    'inventory_reconciliation_runs', 'inventory_reconciliation_items',
    'sales_orders', 'sales_order_lines', 'sales_order_status_log',
    'purchase_orders', 'purchase_order_lines', 'purchase_order_status_log',
    'purchase_receipts', 'purchase_receipt_lines',
    'shipments', 'shipment_lines', 'tracking_events',
    'finance_documents', 'cost_allocations', 'settlements', 'settlement_allocations', 'profit_snapshots',
    'gray_flags', 'gray_tenant_stages', 'gray_shadow_runs', 'gray_shadow_diffs',
    'gray_metric_snapshots', 'gray_rollback_events', 'gray_dead_letters', 'gray_cutovers',
  ];
  for (const id of tradeIds) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }

  // HR / 资产
  for (const id of ['departments', 'employees', 'attendance_records', 'leave_requests', 'performance_reviews', 'salary_records', 'job_positions', 'job_applications', 'assets']) {
    run(() => buildSqliteTableDataset(context, schema, specById.get(id)));
  }

  // 低频 JSON 状态
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'ai_models',
      label: 'AI 模型配置（-> app_state_records ai.model.configs）',
      sourceFile: 'ai-models.json',
      collection: 'ai.model.configs',
      recordId: () => 'catalog',
      payload: (data) => ({ models: data }),
      sourceCount: (data) => data.length,
    }),
  );
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'datasource_configs',
      label: '数据源配置（-> app_state_records datasource.configs）',
      sourceFile: 'datasource-configs.json',
      collection: 'datasource.configs',
      recordId: () => 'configs',
      payload: (data) => ({ configs: data }),
      sourceCount: (data) => data.length,
    }),
  );
  for (const spec of [
    { id: 'agent_configs', file: 'agent_configs.json', collection: 'agent_configs' },
    { id: 'user_activity', file: 'user_activity.json', collection: 'user_activity' },
    { id: 'activities', file: 'activities.json', collection: 'activities' },
    { id: 'feedback', file: 'feedback.json', collection: 'feedback' },
    { id: 'cross_border_content', file: 'cross_border_content.json', collection: 'cross_border_content' },
    { id: 'publish_authorizations', file: 'publish_authorizations.json', collection: 'publish_authorizations' },
    { id: 'publish_content_queue', file: 'publish_content_queue.json', collection: 'publish_content_queue' },
    { id: 'publish_tasks', file: 'publish_tasks.json', collection: 'publish_tasks' },
  ]) {
    run(() =>
      buildAppStateItemDataset(context, {
        id: spec.id,
        label: '低频状态（' + spec.file + ' -> app_state_records 归档）',
        sourceFile: spec.file,
        collection: spec.collection,
      }),
    );
  }
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'publish_agent_config',
      label: '发布 Agent 配置（publish_agent_config.json -> app_state_records 归档）',
      sourceFile: 'publish_agent_config.json',
      collection: 'publish_agent_config',
      recordId: (data) => String(data.id ?? 'default'),
      payload: (data) => data,
      sourceCount: () => 1,
    }),
  );
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'marketing_analytics',
      label: '营销分析快照（marketing_analytics.json -> app_state_records 归档）',
      sourceFile: 'marketing_analytics.json',
      collection: 'marketing_analytics',
      recordId: () => 'snapshot',
      payload: (data) => data,
      sourceCount: () => 1,
    }),
  );
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'supply_chain',
      label: '供应链快照（supply_chain.json -> app_state_records 归档）',
      sourceFile: 'supply_chain.json',
      collection: 'supply_chain',
      recordId: () => 'snapshot',
      payload: (data) => data,
      sourceCount: () => 1,
    }),
  );
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'bills',
      label: '账单（bills.json -> app_state_records 归档）',
      sourceFile: 'bills.json',
      collection: 'bills',
      recordId: () => 'snapshot',
      payload: (data) => data,
      sourceCount: (data) => (Array.isArray(data.bills) ? data.bills.length : 0),
    }),
  );
  run(() =>
    buildAppStateAggregateDataset(context, {
      id: 'subscriptions',
      label: '订阅（subscriptions.json -> app_state_records 归档）',
      sourceFile: 'subscriptions.json',
      collection: 'subscriptions',
      recordId: () => 'snapshot',
      payload: (data) => data,
      sourceCount: (data) => (Array.isArray(data.subscriptions) ? data.subscriptions.length : 0),
    }),
  );

  // 向量
  for (const dataset of buildVectorDatasets(context, schema)) datasets.push(dataset);
  run(() => buildKnowledgeJsonVectorDataset(context, schema, dimension));

  // 文件对象
  run(() => buildObjectDataset(context));

  if (errors.length > 0) {
    return { datasets, errors, predictedConflicts: [], summary: summarize(datasets, context) };
  }

  // 跨数据集目标键重复检测：先出现者为准，后续不同 hash 记为冲突、相同 hash 记为重复
  const predictedConflicts = [];
  const seen = new Map();
  for (const dataset of datasets) {
    for (const record of dataset.records) {
      if (record.resolution === 'rejected') continue;
      const previous = seen.get(record.targetKey);
      if (!previous) {
        seen.set(record.targetKey, { datasetId: dataset.id, sourceKey: record.sourceKey, hash: record.hash, sourceRecords: record.sourceRecords });
        continue;
      }
      if (previous.hash === record.hash) {
        record.duplicateOf = previous;
        record.resolution = 'duplicate';
      } else {
        record.conflictWith = previous;
        record.resolution = 'conflict';
        predictedConflicts.push({
          targetKey: record.targetKey,
          datasets: [previous.datasetId, dataset.id],
          sourceKeys: [previous.sourceKey, record.sourceKey],
          reason: '同一目标键在源中存在不同内容（' + previous.datasetId + ' 与 ' + dataset.id + '），按不做 last-write-wins 约定进入冲突清单',
        });
      }
    }
  }

  return { datasets, errors, predictedConflicts, summary: summarize(datasets, context) };
}

/** 规划摘要 */
function summarize(datasets, context) {
  let sourceRecords = 0;
  let plannedRecords = 0;
  let conflictRecords = 0;
  let duplicateRecords = 0;
  let rejectedRecords = 0;
  let objectFiles = 0;
  let objectBytes = 0;
  for (const dataset of datasets) {
    sourceRecords += dataset.sourceCount;
    for (const record of dataset.records) {
      if (record.resolution === 'conflict') conflictRecords += 1;
      else if (record.resolution === 'duplicate') duplicateRecords += 1;
      else if (record.resolution === 'rejected') rejectedRecords += 1;
      else plannedRecords += 1;
    }
  }
  for (const entry of context.imported) {
    if (entry.target === 's3') {
      objectFiles += 1;
      objectBytes += entry.size ?? 0;
    }
  }
  return {
    datasets: datasets.length,
    sourceRecords,
    plannedRecords,
    conflictRecords,
    duplicateRecords,
    rejectedRecords,
    objectFiles,
    objectBytes,
  };
}
