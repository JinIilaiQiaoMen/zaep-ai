/**
 * 目标 schema 解析器
 *
 * 直接解析 apps/web/drizzle 下的版本化 SQL（0000/0001），得到表名 -> 列/类型/主键/默认值，
 * 用于：
 *  - 通用列映射（camelCase -> snake_case、jsonb 解析、时间/布尔转换）；
 *  - 幂等目标键（主键值）；
 *  - 导入前必填列校验（NOT NULL 且无默认值）。
 *
 * 不在运行时执行 DDL、不查询 information_schema，dry-run 可完全离线进行。
 */

import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { canonicalJson } from './util.mjs';

const SCHEMA_FILES = ['0000_authoritative_schema.sql', '0001_external_persistence.sql'];

/** 将 SQL 类型归类为导入需要的 8 种处理类别 */
function classifySqlType(typeText) {
  const text = typeText.toLowerCase();
  if (text.includes('jsonb')) return 'jsonb';
  if (text.includes('boolean')) return 'boolean';
  if (text.includes('timestamp')) return 'timestamptz';
  if (text.startsWith('date') || text.includes(' date')) return 'date';
  if (text.includes('bytea')) return 'bytea';
  if (text.includes('serial')) return 'serial';
  if (text.includes('numeric') || text.includes('decimal') || text.includes('real') || text.includes('double')) return 'numeric';
  if (text.includes('int')) return 'integer';
  return 'text';
}

/** 解析单列定义行，返回 { name, typeText, notNull, hasDefault, primaryKey } 或 null */
function parseColumnLine(line) {
  const match = line.match(/^\s*"([^"]+)"\s+(.+?)(,)?$/);
  if (!match) return null;
  const name = match[1];
  const rest = match[2];
  const primaryKey = /\bPRIMARY KEY\b/i.test(rest);
  return {
    name,
    typeText: rest.split(/\s+(?:DEFAULT|NOT NULL|PRIMARY KEY|UNIQUE|CONSTRAINT)\b/i)[0].trim(),
    notNull: /\bNOT NULL\b/i.test(rest),
    hasDefault: /\bDEFAULT\b/i.test(rest) || /\bserial\b/i.test(rest) || primaryKey,
    primaryKey,
  };
}

/**
 * 解析 drizzle SQL，返回 Map<table, { columns: Map<col, meta>, primaryKey: string[] }>
 */
export function loadTargetSchema(drizzleDir) {
  if (!existsSync(drizzleDir)) {
    throw new Error('drizzle 目录不存在：' + drizzleDir);
  }
  const schema = new Map();
  for (const fileName of SCHEMA_FILES) {
    const filePath = path.join(drizzleDir, fileName);
    if (!existsSync(filePath)) {
      throw new Error('drizzle SQL 缺失：' + filePath);
    }
    const sql = readFileSync(filePath, 'utf8');
    const tablePattern = /CREATE TABLE "([^"]+)" \(([\s\S]*?)\n\);/g;
    let match;
    while ((match = tablePattern.exec(sql)) !== null) {
      const tableName = match[1];
      const body = match[2];
      const columns = new Map();
      const primaryKey = [];
      for (const rawLine of body.split('\n')) {
        const line = rawLine.trim();
        if (!line) continue;
        const constraintMatch = line.match(/CONSTRAINT\s+"[^"]+"\s+PRIMARY KEY\s*\(([^)]+)\)/i);
        if (constraintMatch) {
          for (const rawColumn of constraintMatch[1].split(',')) {
            primaryKey.push(rawColumn.trim().replace(/^"|"$/g, ''));
          }
          continue;
        }
        const column = parseColumnLine(line);
        if (!column) continue;
        const category = classifySqlType(column.typeText);
        columns.set(column.name, {
          name: column.name,
          typeText: column.typeText,
          category,
          notNull: column.notNull,
          hasDefault: column.hasDefault,
        });
        if (column.primaryKey) primaryKey.push(column.name);
      }
      // 个别表（如 role_permissions/user_roles）在 drizzle SQL 中没有 PRIMARY KEY 约束，
      // 只有唯一索引；这类表不参与导入，保留空主键即可，真正使用时由 targetPrimaryKey 报错。
      schema.set(tableName, { name: tableName, columns, primaryKey });
    }
  }
  if (schema.size === 0) {
    throw new Error('drizzle SQL 中未解析到任何表');
  }
  return schema;
}

/** 取得表定义；不存在时抛错（避免静默写错表） */
export function requireTable(schema, tableName) {
  const table = schema.get(tableName);
  if (!table) throw new Error('目标表不在版本的 schema 中：' + tableName);
  return table;
}

/** 必填列：NOT NULL 且无默认值 */
export function requiredColumns(schema, tableName) {
  const table = requireTable(schema, tableName);
  return [...table.columns.values()].filter((column) => column.notNull && !column.hasDefault).map((column) => column.name);
}

/**
 * 归一化目标值用于内容 hash：
 *  - numeric 统一为规范化字符串（避免 1299 与 "1299" 被视为不同）；
 *  - timestamptz/date 统一为 ISO 字符串；
 *  - bytea 统一 base64；
 *  - jsonb 保持对象结构（canonicalJson 会排序键）。
 */
export function normalizeTargetValue(schema, tableName, columnName, value) {
  if (value === null || value === undefined) return null;
  const table = schema.get(tableName);
  const column = table?.columns.get(columnName);
  const category = column?.category ?? 'text';
  switch (category) {
    case 'numeric': {
      const number = Number(value);
      return Number.isFinite(number) ? String(number) : String(value);
    }
    case 'integer':
    case 'serial': {
      const number = Number(value);
      return Number.isFinite(number) ? number : value;
    }
    case 'boolean':
      return value === true || value === 1 || value === '1' || value === 'true';
    case 'timestamptz':
    case 'date':
      return value instanceof Date ? value.toISOString() : String(value);
    case 'bytea':
      return Buffer.isBuffer(value) ? value.toString('base64') : String(value);
    default:
      return typeof value === 'object' ? value : String(value);
  }
}

/** 计算表行的目标键（主键值 JSON 字符串） */
export function targetPrimaryKey(schema, tableName, values) {
  const table = requireTable(schema, tableName);
  const pk = {};
  for (const column of table.primaryKey) {
    if (values[column] === undefined) {
      throw new Error('表 ' + tableName + ' 缺少主键列值：' + column);
    }
    pk[column] = values[column];
  }
  return pk;
}

/** 稳定的目标键字符串，用于跨数据集重复检测 */
export function targetKeyOf(kind, target) {
  if (kind === 'table' || kind === 'rag_vectors' || kind === 'rag_keywords') {
    return kind + '|' + target.table + '|' + canonicalJson(target.pk);
  }
  if (kind === 'app_state') return kind + '|' + target.collection + '|' + target.recordId;
  if (kind === 'metadata_patch') return kind + '|' + target.table + '|' + target.rowId + '|' + target.field;
  if (kind === 'storage_object') return kind + '|' + target.sourcePath;
  throw new Error('未知目标类型：' + kind);
}
