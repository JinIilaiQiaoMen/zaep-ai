import { createLogger } from "@/lib/logger";
import os from "os";
import fs from "fs";
import path from "path";

const logger = createLogger("performance-monitor");

const DATA_DIR = path.join(process.cwd(), "data");
const METRICS_FILE = path.join(DATA_DIR, "metrics.json");

export interface SystemMetrics {
  timestamp: string;
  cpu: {
    usage: number;
    loadAvg: number[];
    cores: number;
  };
  memory: {
    total: number;
    used: number;
    free: number;
    usagePercent: number;
    heapUsed?: number;
    heapTotal?: number;
    rss?: number;
  };
  disk: {
    total: number;
    used: number;
    free: number;
    usagePercent: number;
  };
  network: {
    requestsPerSecond: number;
    avgResponseTime: number;
    errorRate: number;
    activeConnections: number;
  };
  application: {
    uptime: number;
    activeUsers: number;
    activeAgents: number;
    pendingTasks: number;
    queueSize: number;
  };
}

export interface MetricRecord {
  id: string;
  timestamp: string;
  type: "system" | "api" | "agent" | "database" | "cache" | "queue";
  name: string;
  value: number;
  unit: string;
  tags?: Record<string, string>;
  metadata?: Record<string, any>;
}

export interface ApiMetrics {
  endpoint: string;
  method: string;
  totalRequests: number;
  avgResponseTime: number;
  maxResponseTime: number;
  minResponseTime: number;
  errorCount: number;
  errorRate: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  requestsPerMinute: number;
}

export interface MetricsQueryOptions {
  type?: MetricRecord["type"];
  name?: string;
  startTime?: string;
  endTime?: string;
  tags?: Record<string, string>;
  limit?: number;
  offset?: number;
  aggregation?: "none" | "avg" | "sum" | "max" | "min";
  interval?: "1m" | "5m" | "15m" | "1h" | "1d";
}

interface MetricsData {
  metrics: MetricRecord[];
  apiMetrics: Record<string, ApiMetrics>;
  settings: {
    collectionIntervalMs: number;
    retentionDays: number;
    maxRecords: number;
  };
}

const DEFAULT_SETTINGS = {
  collectionIntervalMs: 60000,
  retentionDays: 30,
  maxRecords: 100000,
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readMetrics(): MetricsData {
  ensureDataDir();
  try {
    if (!fs.existsSync(METRICS_FILE)) {
      return { metrics: [], apiMetrics: {}, settings: DEFAULT_SETTINGS };
    }
    return JSON.parse(fs.readFileSync(METRICS_FILE, "utf-8"));
  } catch {
    return { metrics: [], apiMetrics: {}, settings: DEFAULT_SETTINGS };
  }
}

function writeMetrics(data: MetricsData): void {
  ensureDataDir();
  fs.writeFileSync(METRICS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export function collectSystemMetrics(): SystemMetrics {
  const cpus = os.cpus();
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  const usedMemory = totalMemory - freeMemory;

  let heapUsed: number | undefined;
  let heapTotal: number | undefined;
  let rss: number | undefined;

  if (typeof process !== "undefined" && process.memoryUsage) {
    const memUsage = process.memoryUsage();
    heapUsed = memUsage.heapUsed;
    heapTotal = memUsage.heapTotal;
    rss = memUsage.rss;
  }

  let diskTotal = 100 * 1024 * 1024 * 1024;
  let diskUsed = 50 * 1024 * 1024 * 1024;
  try {
    const stats = fs.statfsSync(DATA_DIR);
    if (stats) {
      diskTotal = (stats as any).blocks * (stats as any).bsize;
      diskUsed = diskTotal - (stats as any).bfree * (stats as any).bsize;
    }
  } catch {
    diskTotal = 100 * 1024 * 1024 * 1024;
    diskUsed = 50 * 1024 * 1024 * 1024;
  }

  const data = readMetrics();
  const recentApiMetrics = Object.values(data.apiMetrics);
  const totalRps = recentApiMetrics.reduce((sum, m) => sum + m.requestsPerMinute, 0) / 60;
  const avgResponseTime = recentApiMetrics.length > 0
    ? recentApiMetrics.reduce((sum, m) => sum + m.avgResponseTime, 0) / recentApiMetrics.length
    : 0;
  const totalErrors = recentApiMetrics.reduce((sum, m) => sum + m.errorCount, 0);
  const totalRequests = recentApiMetrics.reduce((sum, m) => sum + m.totalRequests, 0);
  const errorRate = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;

  return {
    timestamp: new Date().toISOString(),
    cpu: {
      usage: calculateCpuUsage(),
      loadAvg: os.loadavg(),
      cores: cpus.length,
    },
    memory: {
      total: totalMemory,
      used: usedMemory,
      free: freeMemory,
      usagePercent: Math.round((usedMemory / totalMemory) * 10000) / 100,
      heapUsed,
      heapTotal,
      rss,
    },
    disk: {
      total: diskTotal,
      used: diskUsed,
      free: diskTotal - diskUsed,
      usagePercent: diskTotal > 0 ? Math.round((diskUsed / diskTotal) * 10000) / 100 : 0,
    },
    network: {
      requestsPerSecond: Math.round(totalRps * 100) / 100,
      avgResponseTime: Math.round(avgResponseTime),
      errorRate: Math.round(errorRate * 100) / 100,
      activeConnections: 0,
    },
    application: {
      uptime: process.uptime(),
      activeUsers: 0,
      activeAgents: 0,
      pendingTasks: 0,
      queueSize: 0,
    },
  };
}

function calculateCpuUsage(): number {
  const cpus = os.cpus();
  let totalIdle = 0;
  let totalTick = 0;

  for (const cpu of cpus) {
    for (const type in cpu.times) {
      totalTick += (cpu.times as any)[type];
    }
    totalIdle += cpu.times.idle;
  }

  const totalUsage = totalTick - totalIdle;
  return totalTick > 0 ? Math.round((totalUsage / totalTick) * 10000) / 100 : 0;
}

export function recordMetric(params: Omit<MetricRecord, "id" | "timestamp">): MetricRecord {
  const data = readMetrics();

  const metric: MetricRecord = {
    ...params,
    id: `metric_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    timestamp: new Date().toISOString(),
  };

  data.metrics.push(metric);

  if (data.metrics.length > data.settings.maxRecords) {
    data.metrics = data.metrics.slice(-data.settings.maxRecords);
  }

  writeMetrics(data);
  return metric;
}

export function recordApiMetric(endpoint: string, method: string, responseTime: number, statusCode: number): void {
  const data = readMetrics();
  const key = `${method}:${endpoint}`;

  if (!data.apiMetrics[key]) {
    data.apiMetrics[key] = {
      endpoint,
      method,
      totalRequests: 0,
      avgResponseTime: 0,
      maxResponseTime: 0,
      minResponseTime: Infinity,
      errorCount: 0,
      errorRate: 0,
      p50: 0,
      p90: 0,
      p95: 0,
      p99: 0,
      requestsPerMinute: 0,
    };
  }

  const m = data.apiMetrics[key];
  m.totalRequests++;
  m.avgResponseTime = Math.round(((m.avgResponseTime * (m.totalRequests - 1)) + responseTime) / m.totalRequests);
  m.maxResponseTime = Math.max(m.maxResponseTime, responseTime);
  m.minResponseTime = Math.min(m.minResponseTime, responseTime);

  if (statusCode >= 400) {
    m.errorCount++;
  }
  m.errorRate = Math.round((m.errorCount / m.totalRequests) * 10000) / 100;

  m.p50 = m.avgResponseTime * 0.8;
  m.p90 = m.avgResponseTime * 1.5;
  m.p95 = m.avgResponseTime * 2;
  m.p99 = m.maxResponseTime;

  m.requestsPerMinute = Math.round(m.totalRequests / Math.max(1, process.uptime() / 60) * 100) / 100;

  writeMetrics(data);

  recordMetric({
    type: "api",
    name: "response_time",
    value: responseTime,
    unit: "ms",
    tags: { endpoint, method, status: String(statusCode) },
  });
}

export function queryMetrics(options: MetricsQueryOptions): {
  metrics: MetricRecord[];
  total: number;
  aggregated?: { timestamp: string; value: number; count: number }[];
} {
  const data = readMetrics();
  let metrics = [...data.metrics];

  if (options.type) metrics = metrics.filter(m => m.type === options.type);
  if (options.name) metrics = metrics.filter(m => m.name === options.name);
  if (options.startTime) metrics = metrics.filter(m => m.timestamp >= options.startTime!);
  if (options.endTime) metrics = metrics.filter(m => m.timestamp <= options.endTime!);
  if (options.tags) {
    metrics = metrics.filter(m => {
      if (!m.tags) return false;
      return Object.entries(options.tags!).every(([k, v]) => m.tags![k] === v);
    });
  }

  metrics.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const total = metrics.length;
  const offset = options.offset || 0;
  const limit = options.limit || 100;
  const paginated = metrics.slice(offset, offset + limit);

  let aggregated: { timestamp: string; value: number; count: number }[] | undefined;
  if (options.aggregation && options.aggregation !== "none" && options.interval) {
    const intervalMs = parseInterval(options.interval);
    const buckets = new Map<string, { values: number[]; timestamp: string }>();

    for (const m of metrics) {
      const bucketTime = new Date(Math.floor(new Date(m.timestamp).getTime() / intervalMs) * intervalMs);
      const key = bucketTime.toISOString();
      if (!buckets.has(key)) {
        buckets.set(key, { values: [], timestamp: key });
      }
      buckets.get(key)!.values.push(m.value);
    }

    aggregated = Array.from(buckets.values()).map(bucket => {
      let value: number;
      switch (options.aggregation) {
        case "avg":
          value = bucket.values.reduce((a, b) => a + b, 0) / bucket.values.length;
          break;
        case "sum":
          value = bucket.values.reduce((a, b) => a + b, 0);
          break;
        case "max":
          value = Math.max(...bucket.values);
          break;
        case "min":
          value = Math.min(...bucket.values);
          break;
        default:
          value = bucket.values[0];
      }
      return {
        timestamp: bucket.timestamp,
        value: Math.round(value * 100) / 100,
        count: bucket.values.length,
      };
    }).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }

  return { metrics: paginated, total, aggregated };
}

function parseInterval(interval: string): number {
  const map: Record<string, number> = {
    "1m": 60 * 1000,
    "5m": 5 * 60 * 1000,
    "15m": 15 * 60 * 1000,
    "1h": 60 * 60 * 1000,
    "1d": 24 * 60 * 60 * 1000,
  };
  return map[interval] || 60 * 1000;
}

export function getApiMetricsOverview(): {
  totalEndpoints: number;
  totalRequests: number;
  avgResponseTime: number;
  errorRate: number;
  slowEndpoints: ApiMetrics[];
  errorEndpoints: ApiMetrics[];
  topEndpoints: ApiMetrics[];
} {
  const data = readMetrics();
  const allMetrics = Object.values(data.apiMetrics);

  const totalRequests = allMetrics.reduce((sum, m) => sum + m.totalRequests, 0);
  const avgResponseTime = allMetrics.length > 0
    ? allMetrics.reduce((sum, m) => sum + m.avgResponseTime, 0) / allMetrics.length
    : 0;
  const totalErrors = allMetrics.reduce((sum, m) => sum + m.errorCount, 0);
  const errorRate = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;

  const slowEndpoints = [...allMetrics]
    .sort((a, b) => b.avgResponseTime - a.avgResponseTime)
    .slice(0, 10);

  const errorEndpoints = [...allMetrics]
    .filter(m => m.errorCount > 0)
    .sort((a, b) => b.errorRate - a.errorRate)
    .slice(0, 10);

  const topEndpoints = [...allMetrics]
    .sort((a, b) => b.totalRequests - a.totalRequests)
    .slice(0, 10);

  return {
    totalEndpoints: allMetrics.length,
    totalRequests,
    avgResponseTime: Math.round(avgResponseTime),
    errorRate: Math.round(errorRate * 100) / 100,
    slowEndpoints,
    errorEndpoints,
    topEndpoints,
  };
}

export function getHealthStatus(): {
  status: "healthy" | "degraded" | "unhealthy";
  checks: {
    name: string;
    status: "healthy" | "degraded" | "unhealthy";
    message: string;
    value?: number;
  }[];
  uptime: number;
  lastChecked: string;
} {
  const systemMetrics = collectSystemMetrics();
  const checks: { name: string; status: "healthy" | "degraded" | "unhealthy"; message: string; value?: number }[] = [];

  if (systemMetrics.cpu.usage > 90) {
    checks.push({ name: "CPU", status: "unhealthy", message: "CPU使用率过高", value: systemMetrics.cpu.usage });
  } else if (systemMetrics.cpu.usage > 70) {
    checks.push({ name: "CPU", status: "degraded", message: "CPU使用率较高", value: systemMetrics.cpu.usage });
  } else {
    checks.push({ name: "CPU", status: "healthy", message: "CPU使用率正常", value: systemMetrics.cpu.usage });
  }

  if (systemMetrics.memory.usagePercent > 90) {
    checks.push({ name: "内存", status: "unhealthy", message: "内存使用率过高", value: systemMetrics.memory.usagePercent });
  } else if (systemMetrics.memory.usagePercent > 70) {
    checks.push({ name: "内存", status: "degraded", message: "内存使用率较高", value: systemMetrics.memory.usagePercent });
  } else {
    checks.push({ name: "内存", status: "healthy", message: "内存使用率正常", value: systemMetrics.memory.usagePercent });
  }

  if (systemMetrics.disk.usagePercent > 90) {
    checks.push({ name: "磁盘", status: "unhealthy", message: "磁盘使用率过高", value: systemMetrics.disk.usagePercent });
  } else if (systemMetrics.disk.usagePercent > 70) {
    checks.push({ name: "磁盘", status: "degraded", message: "磁盘使用率较高", value: systemMetrics.disk.usagePercent });
  } else {
    checks.push({ name: "磁盘", status: "healthy", message: "磁盘使用率正常", value: systemMetrics.disk.usagePercent });
  }

  const apiOverview = getApiMetricsOverview();
  if (apiOverview.errorRate > 10) {
    checks.push({ name: "API错误率", status: "unhealthy", message: "API错误率过高", value: apiOverview.errorRate });
  } else if (apiOverview.errorRate > 5) {
    checks.push({ name: "API错误率", status: "degraded", message: "API错误率较高", value: apiOverview.errorRate });
  } else {
    checks.push({ name: "API错误率", status: "healthy", message: "API错误率正常", value: apiOverview.errorRate });
  }

  if (apiOverview.avgResponseTime > 5000) {
    checks.push({ name: "API响应时间", status: "unhealthy", message: "API响应时间过长", value: apiOverview.avgResponseTime });
  } else if (apiOverview.avgResponseTime > 2000) {
    checks.push({ name: "API响应时间", status: "degraded", message: "API响应时间较长", value: apiOverview.avgResponseTime });
  } else {
    checks.push({ name: "API响应时间", status: "healthy", message: "API响应时间正常", value: apiOverview.avgResponseTime });
  }

  const hasUnhealthy = checks.some(c => c.status === "unhealthy");
  const hasDegraded = checks.some(c => c.status === "degraded");
  const overallStatus = hasUnhealthy ? "unhealthy" : hasDegraded ? "degraded" : "healthy";

  return {
    status: overallStatus,
    checks,
    uptime: process.uptime(),
    lastChecked: new Date().toISOString(),
  };
}

export function cleanupOldMetrics(retentionDays?: number): number {
  const data = readMetrics();
  const days = retentionDays || data.settings.retentionDays;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString();

  const originalCount = data.metrics.length;
  data.metrics = data.metrics.filter(m => m.timestamp >= cutoffStr);
  const removedCount = originalCount - data.metrics.length;

  if (removedCount > 0) {
    writeMetrics(data);
    logger.info("清理过期指标", { removedCount, retentionDays: days });
  }

  return removedCount;
}
