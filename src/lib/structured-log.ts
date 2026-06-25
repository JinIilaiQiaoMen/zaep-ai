import { createLogger } from "@/lib/logger";
import fs from "fs";
import path from "path";

const logger = createLogger("structured-log");

const DATA_DIR = path.join(process.cwd(), "data");
const LOGS_FILE = path.join(DATA_DIR, "structured-logs.json");

export type StructuredLogLevel = "debug" | "info" | "warn" | "error" | "critical";
export type StructuredLogCategory = "system" | "api" | "auth" | "subscription" | "billing" | "agent" | "knowledge" | "workflow" | "data" | "security" | "performance";

export interface StructuredLogEntry {
  id: string;
  timestamp: string;
  level: StructuredLogLevel;
  category: StructuredLogCategory;
  message: string;
  module?: string;
  userId?: string;
  organizationId?: string;
  requestId?: string;
  traceId?: string;
  duration?: number;
  statusCode?: number;
  method?: string;
  path?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
  tags?: string[];
  source?: string;
}

export interface LogQueryOptions {
  level?: StructuredLogLevel;
  category?: StructuredLogCategory;
  module?: string;
  userId?: string;
  organizationId?: string;
  requestId?: string;
  traceId?: string;
  startTime?: string;
  endTime?: string;
  search?: string;
  tags?: string[];
  statusCode?: number;
  path?: string;
  limit?: number;
  offset?: number;
  sortBy?: "timestamp" | "level" | "duration";
  sortOrder?: "asc" | "desc";
}

export interface LogQueryResult {
  logs: StructuredLogEntry[];
  total: number;
  aggregations?: {
    byLevel: Record<string, number>;
    byCategory: Record<string, number>;
    byModule: Record<string, number>;
    errorRate: number;
    avgDuration?: number;
  };
}

interface StructuredLogsData {
  logs: StructuredLogEntry[];
  settings: {
    maxLogs: number;
    retentionDays: number;
    enabledCategories: StructuredLogCategory[];
  };
}

const DEFAULT_SETTINGS = {
  maxLogs: 50000,
  retentionDays: 90,
  enabledCategories: ["system", "api", "auth", "subscription", "billing", "agent", "knowledge", "workflow", "data", "security", "performance"] as StructuredLogCategory[],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readLogs(): StructuredLogsData {
  ensureDataDir();
  try {
    if (!fs.existsSync(LOGS_FILE)) {
      return { logs: [], settings: DEFAULT_SETTINGS };
    }
    return JSON.parse(fs.readFileSync(LOGS_FILE, "utf-8"));
  } catch {
    return { logs: [], settings: DEFAULT_SETTINGS };
  }
}

function writeLogs(data: StructuredLogsData): void {
  ensureDataDir();
  fs.writeFileSync(LOGS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export function writeStructuredLog(entry: Omit<StructuredLogEntry, "id" | "timestamp">): StructuredLogEntry {
  const data = readLogs();

  if (!data.settings.enabledCategories.includes(entry.category)) {
    return null as any;
  }

  const newEntry: StructuredLogEntry = {
    ...entry,
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    timestamp: new Date().toISOString(),
  };

  data.logs.push(newEntry);

  if (data.logs.length > data.settings.maxLogs) {
    data.logs = data.logs.slice(-data.settings.maxLogs);
  }

  writeLogs(data);
  return newEntry;
}

export function queryStructuredLogs(options: LogQueryOptions): LogQueryResult {
  const data = readLogs();
  let logs = [...data.logs];

  if (options.level) {
    const levelPriority: Record<StructuredLogLevel, number> = {
      debug: 0, info: 1, warn: 2, error: 3, critical: 4,
    };
    const minPriority = levelPriority[options.level];
    logs = logs.filter(l => levelPriority[l.level] >= minPriority);
  }

  if (options.category) logs = logs.filter(l => l.category === options.category);
  if (options.module) logs = logs.filter(l => l.module === options.module);
  if (options.userId) logs = logs.filter(l => l.userId === options.userId);
  if (options.organizationId) logs = logs.filter(l => l.organizationId === options.organizationId);
  if (options.requestId) logs = logs.filter(l => l.requestId === options.requestId);
  if (options.traceId) logs = logs.filter(l => l.traceId === options.traceId);
  if (options.statusCode) logs = logs.filter(l => l.statusCode === options.statusCode);
  if (options.path) logs = logs.filter(l => l.path?.includes(options.path!));
  if (options.startTime) logs = logs.filter(l => l.timestamp >= options.startTime!);
  if (options.endTime) logs = logs.filter(l => l.timestamp <= options.endTime!);
  if (options.search) {
    const searchLower = options.search.toLowerCase();
    logs = logs.filter(l =>
      l.message.toLowerCase().includes(searchLower) ||
      l.module?.toLowerCase().includes(searchLower) ||
      JSON.stringify(l.metadata || {}).toLowerCase().includes(searchLower)
    );
  }
  if (options.tags && options.tags.length > 0) {
    logs = logs.filter(l => options.tags!.some(tag => l.tags?.includes(tag)));
  }

  const sortBy = options.sortBy || "timestamp";
  const sortOrder = options.sortOrder || "desc";

  logs.sort((a, b) => {
    let comparison = 0;
    switch (sortBy) {
      case "timestamp":
        comparison = a.timestamp.localeCompare(b.timestamp);
        break;
      case "level": {
        const levelPriority: Record<StructuredLogLevel, number> = {
          debug: 0, info: 1, warn: 2, error: 3, critical: 4,
        };
        comparison = levelPriority[a.level] - levelPriority[b.level];
        break;
      }
      case "duration":
        comparison = (a.duration || 0) - (b.duration || 0);
        break;
    }
    return sortOrder === "asc" ? comparison : -comparison;
  });

  const total = logs.length;
  const offset = options.offset || 0;
  const limit = options.limit || 50;
  const paginated = logs.slice(offset, offset + limit);

  const byLevel: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byModule: Record<string, number> = {};
  let totalWithDuration = 0;
  let durationSum = 0;

  for (const log of logs) {
    byLevel[log.level] = (byLevel[log.level] || 0) + 1;
    byCategory[log.category] = (byCategory[log.category] || 0) + 1;
    if (log.module) byModule[log.module] = (byModule[log.module] || 0) + 1;
    if (log.duration !== undefined) {
      totalWithDuration++;
      durationSum += log.duration;
    }
  }

  const errorCount = (byLevel.error || 0) + (byLevel.critical || 0);
  const errorRate = logs.length > 0 ? Math.round((errorCount / logs.length) * 10000) / 100 : 0;

  return {
    logs: paginated,
    total,
    aggregations: {
      byLevel,
      byCategory,
      byModule,
      errorRate,
      avgDuration: totalWithDuration > 0 ? Math.round(durationSum / totalWithDuration) : undefined,
    },
  };
}

export function getLogStats(options?: { organizationId?: string; hours?: number }): {
  totalLogs: number;
  errorRate: number;
  topErrors: StructuredLogEntry[];
  slowRequests: StructuredLogEntry[];
  categoryDistribution: Record<string, number>;
  levelDistribution: Record<string, number>;
  hourlyDistribution: { hour: string; count: number; errors: number }[];
} {
  const data = readLogs();
  let logs = [...data.logs];

  if (options?.organizationId) {
    logs = logs.filter(l => l.organizationId === options.organizationId);
  }

  if (options?.hours) {
    const cutoff = new Date();
    cutoff.setHours(cutoff.getHours() - options.hours);
    logs = logs.filter(l => new Date(l.timestamp) >= cutoff);
  }

  const categoryDistribution: Record<string, number> = {};
  const levelDistribution: Record<string, number> = {};
  const hourlyMap = new Map<string, { count: number; errors: number }>();

  for (const log of logs) {
    categoryDistribution[log.category] = (categoryDistribution[log.category] || 0) + 1;
    levelDistribution[log.level] = (levelDistribution[log.level] || 0) + 1;

    const hour = log.timestamp.substring(0, 13);
    const existing = hourlyMap.get(hour) || { count: 0, errors: 0 };
    existing.count++;
    if (log.level === "error" || log.level === "critical") existing.errors++;
    hourlyMap.set(hour, existing);
  }

  const errorCount = (levelDistribution.error || 0) + (levelDistribution.critical || 0);
  const errorRate = logs.length > 0 ? Math.round((errorCount / logs.length) * 10000) / 100 : 0;

  const topErrors = logs
    .filter(l => l.level === "error" || l.level === "critical")
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  const slowRequests = logs
    .filter(l => l.duration !== undefined)
    .sort((a, b) => (b.duration || 0) - (a.duration || 0))
    .slice(0, 10);

  const hourlyDistribution = Array.from(hourlyMap.entries())
    .map(([hour, data]) => ({ hour, count: data.count, errors: data.errors }))
    .sort((a, b) => a.hour.localeCompare(b.hour));

  return {
    totalLogs: logs.length,
    errorRate,
    topErrors,
    slowRequests,
    categoryDistribution,
    levelDistribution,
    hourlyDistribution,
  };
}

export function cleanupOldLogs(retentionDays?: number): number {
  const data = readLogs();
  const days = retentionDays || data.settings.retentionDays;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString();

  const originalCount = data.logs.length;
  data.logs = data.logs.filter(l => l.timestamp >= cutoffStr);
  const removedCount = originalCount - data.logs.length;

  if (removedCount > 0) {
    writeLogs(data);
    logger.info("清理过期日志", { removedCount, retentionDays: days });
  }

  return removedCount;
}

export function updateLogSettings(settings: Partial<typeof DEFAULT_SETTINGS>): void {
  const data = readLogs();
  data.settings = { ...data.settings, ...settings };
  writeLogs(data);
}

export function getLogSettings(): typeof DEFAULT_SETTINGS {
  const data = readLogs();
  return data.settings;
}
