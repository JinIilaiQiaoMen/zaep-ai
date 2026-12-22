import { createLogger } from '@/lib/logger';
import fs from 'fs';
import path from 'path';

const logger = createLogger('audit');
const AUDIT_LOG_FILE = path.join(process.cwd(), 'data', 'audit-logs.json');

interface AuditLogEntry {
  id: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  organizationId?: string;
  timestamp: string;
}

function ensureAuditFile(): void {
  const dir = path.dirname(AUDIT_LOG_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(AUDIT_LOG_FILE)) {
    fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readAuditLogs(): AuditLogEntry[] {
  ensureAuditFile();
  try {
    const data = fs.readFileSync(AUDIT_LOG_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    // 不再静默吞错：审计日志损坏需可观测，避免合规审计断档无人察觉
    logger.error('审计日志读取失败，返回空集', {
      file: AUDIT_LOG_FILE,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

function writeAuditLogs(logs: AuditLogEntry[]): void {
  ensureAuditFile();
  const trimmed = logs.slice(-10000);
  fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
}

export function logAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
  try {
    const logs = readAuditLogs();
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: new Date().toISOString(),
    };
    logs.push(newEntry);
    writeAuditLogs(logs);
    logger.info('审计日志', { action: entry.action, resource: entry.resource, userId: entry.userId });
  } catch (error) {
    logger.error('审计日志写入失败', { error: error instanceof Error ? error.message : String(error) });
  }
}

export function queryAuditLogs(options: {
  userId?: string;
  action?: string;
  resource?: string;
  organizationId?: string;
  startTime?: string;
  endTime?: string;
  limit?: number;
  offset?: number;
}): { logs: AuditLogEntry[]; total: number } {
  let logs = readAuditLogs();

  if (options.userId) {
    logs = logs.filter(l => l.userId === options.userId);
  }
  if (options.action) {
    logs = logs.filter(l => l.action === options.action);
  }
  if (options.resource) {
    logs = logs.filter(l => l.resource === options.resource);
  }
  if (options.organizationId) {
    logs = logs.filter(l => l.organizationId === options.organizationId);
  }
  if (options.startTime) {
    logs = logs.filter(l => l.timestamp >= options.startTime!);
  }
  if (options.endTime) {
    logs = logs.filter(l => l.timestamp <= options.endTime!);
  }

  logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const total = logs.length;
  const offset = options.offset || 0;
  const limit = options.limit || 50;
  const paginated = logs.slice(offset, offset + limit);

  return { logs: paginated, total };
}
