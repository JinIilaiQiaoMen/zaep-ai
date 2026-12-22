/**
 * 导入 CLI 通用工具：稳定序列化 / hash / 类型转换 / 错误脱敏
 *
 * 全部为纯函数，不依赖数据库或文件系统，便于测试与复用。
 */

import { createHash } from 'node:crypto';

/** 计算字符串 sha256（十六进制） */
export function sha256Text(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex');
}

/** 计算二进制 sha256（十六进制） */
export function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * 稳定 JSON 序列化：对象键排序、undefined 忽略、Date 转 ISO、Buffer 转 base64。
 * 用于内容 hash（同一语义必须得到同一字符串）。
 */
export function canonicalJson(value) {
  if (value === null || value === undefined) return 'null';
  const type = typeof value;
  if (type === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (type === 'boolean') return value ? 'true' : 'false';
  if (type === 'string') return JSON.stringify(value);
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Buffer.isBuffer(value)) return JSON.stringify(value.toString('base64'));
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (type === 'object') {
    const record = value;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
  }
  return JSON.stringify(String(value));
}

/** 内容 hash：对目标载荷做稳定序列化后取 sha256 */
export function hashTarget(target) {
  return sha256Text(canonicalJson(target));
}

/** camelCase / PascalCase 转 snake_case（已是 snake_case 的原样返回） */
export function snakeCase(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

/** 解析 JSON 文本；非法时给出带字段名的错误 */
export function parseJsonText(value, field) {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    throw new Error('字段 ' + field + ' 不是合法 JSON：' + value.slice(0, 60));
  }
}

/** 解析「双重编码」的 JSON 字符串（历史 SQLite 中常见：JSON 里再套一层字符串） */
export function parseDoubleJsonText(value, field) {
  let parsed = parseJsonText(value, field);
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return parsed;
    }
  }
  return parsed;
}

/** 转 ISO 时间字符串；空值返回 null；非法时间抛错（避免静默写入错误数据） */
export function toIsoTimestamp(value, field) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('字段 ' + field + ' 时间戳非法：' + value);
    return date.toISOString();
  }
  const text = String(value).trim();
  // SQLite 的 DATETIME 文本 "2026-09-23 17:02:04" 按 UTC 解析，避免依赖进程时区
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(text) ? text.replace(' ', 'T') + 'Z' : text;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) throw new Error('字段 ' + field + ' 时间非法：' + text);
  return date.toISOString();
}

/** 秒级 epoch 转 ISO（历史 workflow 表用秒） */
export function epochSecondsToIso(value, field) {
  if (value === null || value === undefined || value === '') return null;
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) throw new Error('字段 ' + field + ' 不是合法 epoch 秒：' + value);
  return new Date(seconds * 1000).toISOString();
}

/** 布尔转换：1/0、"true"/"false"、true/false */
export function toBooleanValue(value, field) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(text)) return true;
  if (['0', 'false', 'no', 'off', ''].includes(text)) return false;
  throw new Error('字段 ' + field + ' 不是合法布尔值：' + value);
}

/** 数字转换；空值返回 null */
export function toNumberValue(value, field) {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) throw new Error('字段 ' + field + ' 不是合法数字：' + value);
  return number;
}

/** 通用脱敏：移除连接串、密码等敏感信息（不打印密钥） */
export function sanitizeMessage(message) {
  let text = String(message ?? '未知错误');
  text = text.replace(/postgres(?:ql)?:\/\/[^\s"'）)]+/gi, '[已隐藏连接串]');
  text = text.replace(/(password|secret|access_key|api_key)=\S+/gi, '$1=[已隐藏]');
  return text;
}

/** 人类可读大小 */
export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return value + ' B';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KiB';
  if (value < 1024 * 1024 * 1024) return (value / 1024 / 1024).toFixed(1) + ' MiB';
  return (value / 1024 / 1024 / 1024).toFixed(2) + ' GiB';
}

/** 生成批次 id（报告/映射表追踪用） */
export function createBatchId(datasetId, index) {
  return datasetId + ':' + String(index).padStart(4, '0');
}
