/**
 * 生产级日志系统
 * 替代 console.log/error/warn
 * 
 * 功能：
 * - 支持多种日志级别
 * - 生产环境自动限制日志输出
 * - 敏感信息脱敏
 * - 结构化日志输出
 * - 可选的日志文件写入
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  module?: string;
  requestId?: string;
}

// ============================================
// 请求上下文（贯穿 requestId）
// 基于 AsyncLocalStorage，在 Node 运行时可跨异步调用透传当前请求 ID。
// Edge / 浏览器环境自动降级为普通变量。
// ============================================

interface RequestContext {
  requestId?: string;
}

let asyncLocalStorage: any = null;
try {
  if (typeof window === 'undefined' && typeof (globalThis as any).EdgeRuntime === 'undefined') {
    const { AsyncLocalStorage } = require('async_hooks');
    asyncLocalStorage = new AsyncLocalStorage();
  }
} catch {
  asyncLocalStorage = null;
}

let fallbackRequestId: string | undefined;

/** 在给定的 requestId 上下文中执行回调（服务端） */
export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  if (asyncLocalStorage) {
    return asyncLocalStorage.run({ requestId }, fn);
  }
  const prev = fallbackRequestId;
  fallbackRequestId = requestId;
  try {
    return fn();
  } finally {
    fallbackRequestId = prev;
  }
}

/** 读取当前请求 ID（无上下文时返回 undefined） */
export function getRequestId(): string | undefined {
  if (asyncLocalStorage) {
    const store = asyncLocalStorage.getStore() as RequestContext | undefined;
    return store?.requestId;
  }
  return fallbackRequestId;
}

/** 生成请求 ID */
export function generateRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

interface LoggerConfig {
  minLevel: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  logFilePath: string;
  redactKeys: string[];
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function resolveMinLevel(): LogLevel {
  const envLevel = process.env.LOG_LEVEL as LogLevel;
  if (envLevel && LOG_LEVEL_PRIORITY[envLevel] !== undefined) {
    return envLevel;
  }
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

function resolveLogFilePath(): string {
  if (process.env.LOG_FILE_PATH) {
    return process.env.LOG_FILE_PATH;
  }
  
  const os = require('os');
  const path = require('path');
  
  if (os.platform() === 'win32') {
    return path.join(process.cwd(), 'logs', 'app.log');
  }
  
  return '/app/work/logs/bypass/app.log';
}

function resolveEnableFile(): boolean {
  const envVal = process.env.LOG_ENABLE_FILE;
  if (envVal === 'true') return true;
  if (envVal === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

const defaultConfig: LoggerConfig = {
  minLevel: resolveMinLevel(),
  enableConsole: process.env.LOG_ENABLE_CONSOLE !== 'false',
  enableFile: resolveEnableFile(),
  logFilePath: resolveLogFilePath(),
  redactKeys: [
    'password', 'token', 'apiKey', 'secret', 'authorization',
    'cookie', 'session', 'credential', 'privateKey', 'accessToken',
    'email', 'phone', 'mobile', 'ipAddress', 'ip', 'name', 'realName',
    'idCard', 'idNumber', 'address', 'salary', 'creditCard', 'bankCard',
    'ssn', 'passport', 'birthDate', 'location', 'gps', 'coordinates'
  ],
};

let config: LoggerConfig = { ...defaultConfig };

/**
 * 配置日志系统
 */
export function configureLogger(newConfig: Partial<LoggerConfig>) {
  config = { ...config, ...newConfig };
}

/**
 * 判断字段名是否为敏感键。
 * 采用「分词后整词匹配」而非简单子串包含，避免误伤：
 * 例如 'description' 含子串 'ip' 不应被判为敏感，而 'ipAddress' 应命中 'ip'。
 */
function isSensitiveKey(key: string): boolean {
  const tokens = key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2') // camelCase → snake_case
    .toLowerCase()
    .split(/[_\-\s.]/)
    .filter(Boolean);
  if (tokens.length === 0) return false;
  return tokens.some((t) => config.redactKeys.includes(t));
}

/**
 * 脱敏敏感信息
 */
function redactSensitiveData(data: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    if (isSensitiveKey(key)) {
      result[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      result[key] = redactSensitiveData(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * 格式化日志条目为单行 JSON（结构化日志，便于采集与检索）
 */
function formatLogEntry(entry: LogEntry): string {
  const payload: Record<string, unknown> = {
    timestamp: entry.timestamp,
    level: entry.level,
    message: entry.message,
  };

  // 贯穿请求 ID（优先显式传入，其次取当前异步上下文）
  const requestId = entry.requestId ?? getRequestId();
  if (requestId) payload.requestId = requestId;
  if (entry.module) payload.module = entry.module;

  if (entry.context && Object.keys(entry.context).length > 0) {
    payload.context = redactSensitiveData(entry.context);
  }

  try {
    return JSON.stringify(payload);
  } catch {
    // 循环引用等序列化失败时降级，避免日志本身抛错
    return JSON.stringify({
      timestamp: entry.timestamp,
      level: entry.level,
      message: entry.message,
      requestId,
      serializationError: true,
    });
  }
}

/**
 * 检查是否应该输出日志
 */
function shouldLog(level: LogLevel): boolean {
  const currentPriority = LOG_LEVEL_PRIORITY[level];
  const minPriority = LOG_LEVEL_PRIORITY[config.minLevel];
  return currentPriority >= minPriority;
}

/**
 * 创建日志条目
 */
function createLogEntry(level: LogLevel, message: string, context?: Record<string, unknown>, module?: string): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    message,
    context,
    module,
    requestId: getRequestId(),
  };
}

/**
 * 写入日志文件（仅在服务端 Node.js 环境）
 */
async function writeToFile(entry: LogEntry) {
  if (!config.enableFile || typeof window !== 'undefined') return;
  if (typeof (globalThis as any).EdgeRuntime !== 'undefined') return;
  
  try {
    const logLine = formatLogEntry(entry) + '\n';
    const fsMod = await import('fs/promises');
    await fsMod.appendFile(config.logFilePath, logLine, 'utf-8');
  } catch (error) {
    console.error('[Logger] Failed to write to log file:', error);
  }
}

/**
 * 输出到控制台
 */
function outputToConsole(entry: LogEntry) {
  if (!config.enableConsole) return;
  
  const formatted = formatLogEntry(entry);
  
  switch (entry.level) {
    case 'debug':
      console.debug(formatted);
      break;
    case 'info':
      console.info(formatted);
      break;
    case 'warn':
      console.warn(formatted);
      break;
    case 'error':
      console.error(formatted);
      break;
  }
}

/**
 * 主日志函数
 */
function log(level: LogLevel, message: string, context?: Record<string, unknown>, module?: string) {
  if (!shouldLog(level)) return;
  
  const entry = createLogEntry(level, message, context, module);
  outputToConsole(entry);
  
  if (config.enableFile) {
    writeToFile(entry);
  }
}

/**
 * 创建模块化 Logger
 */
export function createLogger(module: string) {
  return {
    debug: (message: string, context?: unknown) => 
      log('debug', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined, module),
    info: (message: string, context?: unknown) => 
      log('info', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined, module),
    warn: (message: string, context?: unknown) => 
      log('warn', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined, module),
    error: (message: string, context?: unknown) => 
      log('error', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined, module),
  };
}

// 默认导出全局日志器
export const logger = {
  debug: (message: string, context?: unknown) => 
    log('debug', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined),
  info: (message: string, context?: unknown) => 
    log('info', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined),
  warn: (message: string, context?: unknown) => 
    log('warn', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined),
  error: (message: string, context?: unknown) => 
    log('error', message, typeof context === 'object' && context !== null ? context as Record<string, unknown> : undefined),
};

// 导出日志级别常量
export const LogLevel = {
  DEBUG: 'debug' as LogLevel,
  INFO: 'info' as LogLevel,
  WARN: 'warn' as LogLevel,
  ERROR: 'error' as LogLevel,
};
