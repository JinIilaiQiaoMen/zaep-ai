/**
 * ZAEP 监控与告警系统 - M5-2
 * 应用性能监控 + 业务指标监控 + 告警机制 + 日志系统
 */

// ==================== 类型定义 ====================

export interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  tags?: Record<string, string>;
}

export interface BusinessMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  category: "user" | "token" | "task" | "agent" | "knowledge" | "workflow";
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: "gt" | "lt" | "eq" | "neq" | "gt_threshold" | "lt_threshold";
  threshold: number;
  duration: number; // 持续时间(秒)才触发告警
  severity: "info" | "warning" | "critical";
  messageTemplate: string;
  enabled: boolean;
}

export interface AlertEvent {
  id: string;
  ruleId: string;
  ruleName: string;
  severity: "info" | "warning" | "critical";
  message: string;
  value: number;
  threshold: number;
  timestamp: number;
  acknowledged: boolean;
}

export interface LogEntry {
  level: "debug" | "info" | "warn" | "error" | "fatal";
  message: string;
  timestamp: number;
  source: string;
  context?: Record<string, any>;
  traceId?: string;
}

// ==================== 性能监控 ====================

/**
 * API 性能监控器
 * 记录接口响应时间、错误率等指标
 */
class PerformanceMonitor {
  private metrics: Map<string, PerformanceMetric[]> = new Map();
  private apiCalls: Map<string, { count: number; errors: number; totalTime: number }> = new Map();
  private maxHistorySize = 1000;

  /** 记录一次 API 调用 */
  recordApiCall(endpoint: string, duration: number, success: boolean) {
    const existing = this.apiCalls.get(endpoint) || { count: 0, errors: 0, totalTime: 0 };
    existing.count++;
    existing.totalTime += duration;
    if (!success) existing.errors++;
    this.apiCalls.set(endpoint, existing);

    this.addMetric({
      name: `api.${endpoint}`,
      value: duration,
      unit: "ms",
      timestamp: Date.now(),
      tags: { success: String(success) },
    });
  }

  /** 记录通用指标 */
  addMetric(metric: PerformanceMetric) {
    const history = this.metrics.get(metric.name) || [];
    history.push(metric);
    if (history.length > this.maxHistorySize) {
      history.shift();
    }
    this.metrics.set(metric.name, history);
  }

  /** 获取 API 统计摘要 */
  getApiSummary(): Record<string, {
    avgTime: number;
    p95Time: number;
    errorRate: number;
    totalCalls: number;
  }> {
    const summary: Record<string, any> = {};

    for (const [endpoint, stats] of this.apiCalls.entries()) {
      const times = this.metrics.get(`api.${endpoint}`)?.map(m => m.value) || [];
      const sortedTimes = [...times].sort((a, b) => a - b);
      const p95Index = Math.floor(sortedTimes.length * 0.95);

      summary[endpoint] = {
        avgTime: stats.count > 0 ? stats.totalTime / stats.count : 0,
        p95Time: sortedTimes[p95Index] || 0,
        errorRate: stats.count > 0 ? stats.errors / stats.count : 0,
        totalCalls: stats.count,
      };
    }

    return summary;
  }

  /** 获取最近的指标 */
  getRecentMetrics(name: string, limit = 50): PerformanceMetric[] {
    const history = this.metrics.get(name) || [];
    return history.slice(-limit);
  }

  /** 清除所有数据 */
  clear() {
    this.metrics.clear();
    this.apiCalls.clear();
  }
}

// ==================== 业务指标监控 ====================

/**
 * 业务指标采集器
 * 记录用户数、Token消耗、任务量等业务数据
 */
class BusinessMetricsCollector {
  private metrics: BusinessMetric[] = [];
  private counters: Map<string, number> = new Map();
  private maxHistorySize = 5000;

  /** 记录业务指标 */
  record(metric: BusinessMetric) {
    this.metrics.push(metric);
    if (this.metrics.length > this.maxHistorySize) {
      this.metrics.shift();
    }
  }

  /** 增加计数器 */
  incrementCounter(name: string, delta = 1) {
    const current = this.counters.get(name) || 0;
    this.counters.set(name, current + delta);
  }

  /** 获取计数器值 */
  getCounter(name: string): number {
    return this.counters.get(name) || 0;
  }

  /** 获取分类指标 */
  getByCategory(category: BusinessMetric["category"], limit = 100): BusinessMetric[] {
    return this.metrics
      .filter(m => m.category === category)
      .slice(-limit);
  }

  /** 获取业务摘要 */
  getSummary(): Record<string, number> {
    const summary: Record<string, number> = {};
    for (const [name, value] of this.counters.entries()) {
      summary[name] = value;
    }
    return summary;
  }
}

// ==================== 告警系统 ====================

/**
 * 告警引擎
 * 根据规则检测异常并触发告警
 */
class AlertEngine {
  private rules: Map<string, AlertRule> = new Map();
  private activeAlerts: Map<string, AlertEvent> = new Map();
  private alertHistory: AlertEvent[] = [];
  private metricBuffer: Map<string, { values: number[]; startTime: number }> = new Map();

  /** 添加告警规则 */
  addRule(rule: AlertRule) {
    this.rules.set(rule.id, rule);
  }

  /** 删除告警规则 */
  removeRule(ruleId: string) {
    this.rules.delete(ruleId);
  }

  /** 检查指标是否触发告警 */
  checkMetric(metricName: string, value: number): AlertEvent | null {
    for (const rule of this.rules.values()) {
      if (!rule.enabled || rule.metric !== metricName) continue;

      const triggered = this.evaluateCondition(rule, value);
      if (!triggered) continue;

      // 检查是否持续超过 duration
      const buffer = this.metricBuffer.get(metricName) || { values: [], startTime: Date.now() };
      buffer.values.push(value);
      this.metricBuffer.set(metricName, buffer);

      // 如果持续时间足够，触发告警
      const durationSec = (Date.now() - buffer.startTime) / 1000;
      if (durationSec >= rule.duration) {
        const alert: AlertEvent = {
          id: `alert-${Date.now()}-${rule.id}`,
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          message: rule.messageTemplate
            .replace("{value}", String(value))
            .replace("{threshold}", String(rule.threshold)),
          value,
          threshold: rule.threshold,
          timestamp: Date.now(),
          acknowledged: false,
        };

        this.activeAlerts.set(alert.id, alert);
        this.alertHistory.push(alert);
        this.metricBuffer.delete(metricName);
        return alert;
      }
    }

    return null;
  }

  /** 确认告警 */
  acknowledgeAlert(alertId: string) {
    const alert = this.activeAlerts.get(alertId);
    if (alert) {
      alert.acknowledged = true;
      this.activeAlerts.delete(alertId);
    }
  }

  /** 获取活跃告警 */
  getActiveAlerts(): AlertEvent[] {
    return Array.from(this.activeAlerts.values());
  }

  /** 获取告警历史 */
  getAlertHistory(limit = 50): AlertEvent[] {
    return this.alertHistory.slice(-limit);
  }

  private evaluateCondition(rule: AlertRule, value: number): boolean {
    switch (rule.condition) {
      case "gt":
        return value > rule.threshold;
      case "lt":
        return value < rule.threshold;
      case "eq":
        return value === rule.threshold;
      case "neq":
        return value !== rule.threshold;
      case "gt_threshold":
        return value > rule.threshold;
      case "lt_threshold":
        return value < rule.threshold;
      default:
        return false;
    }
  }
}

// ==================== 日志系统 ====================

/**
 * 结构化日志系统
 * 支持分级日志、上下文、追踪ID
 */
class Logger {
  private logs: LogEntry[] = [];
  private maxLogSize = 10000;
  private currentTraceId: string | null = null;
  private handlers: Array<(entry: LogEntry) => void> = [];

  /** 设置追踪 ID */
  setTraceId(traceId: string) {
    this.currentTraceId = traceId;
  }

  /** 添加日志处理器 */
  addHandler(handler: (entry: LogEntry) => void) {
    this.handlers.push(handler);
  }

  /** 记录日志 */
  log(level: LogEntry["level"], message: string, context?: Record<string, any>) {
    const entry: LogEntry = {
      level,
      message,
      timestamp: Date.now(),
      source: "zaep",
      context,
      traceId: this.currentTraceId ?? undefined,
    };

    this.logs.push(entry);
    if (this.logs.length > this.maxLogSize) {
      this.logs.shift();
    }

    // 调用处理器
    for (const handler of this.handlers) {
      handler(entry);
    }

    // 控制台输出（开发环境）
    if (process.env.NODE_ENV === "development") {
      const prefix = `[ZAEP][${level.toUpperCase()}]`;
      if (level === "error" || level === "fatal") {
        console.error(prefix, message, context);
      } else if (level === "warn") {
        console.warn(prefix, message, context);
      } else {
        console.log(prefix, message, context);
      }
    }
  }

  debug(message: string, context?: Record<string, any>) {
    this.log("debug", message, context);
  }
  info(message: string, context?: Record<string, any>) {
    this.log("info", message, context);
  }
  warn(message: string, context?: Record<string, any>) {
    this.log("warn", message, context);
  }
  error(message: string, context?: Record<string, any>) {
    this.log("error", message, context);
  }
  fatal(message: string, context?: Record<string, any>) {
    this.log("fatal", message, context);
  }

  /** 查询日志 */
  query(options: {
    level?: LogEntry["level"];
    source?: string;
    traceId?: string;
    startTime?: number;
    endTime?: number;
    limit?: number;
  }): LogEntry[] {
    let filtered = this.logs;

    if (options.level) filtered = filtered.filter(l => l.level === options.level);
    if (options.source) filtered = filtered.filter(l => l.source === options.source);
    if (options.traceId) filtered = filtered.filter(l => l.traceId === options.traceId);
    if (options.startTime) filtered = filtered.filter(l => l.timestamp >= options.startTime!);
    if (options.endTime) filtered = filtered.filter(l => l.timestamp <= options.endTime!);

    const limit = options.limit || 100;
    return filtered.slice(-limit);
  }

  /** 清除日志 */
  clear() {
    this.logs = [];
  }
}

// ==================== 预置告警规则 ====================

const DEFAULT_ALERT_RULES: AlertRule[] = [
  {
    id: "api-error-rate-high",
    name: "API 错误率过高",
    metric: "api.error_rate",
    condition: "gt_threshold",
    threshold: 0.1, // 10%
    duration: 60,
    severity: "warning",
    messageTemplate: "API 错误率 {value} 超过阈值 {threshold}",
    enabled: true,
  },
  {
    id: "api-response-slow",
    name: "API 响应过慢",
    metric: "api.p95_time",
    condition: "gt_threshold",
    threshold: 5000, // 5秒
    duration: 120,
    severity: "warning",
    messageTemplate: "API P95 响应时间 {value}ms 超过阈值 {threshold}ms",
    enabled: true,
  },
  {
    id: "token-usage-high",
    name: "Token 消耗异常",
    metric: "business.token_usage",
    condition: "gt_threshold",
    threshold: 100000, // 10万
    duration: 300,
    severity: "info",
    messageTemplate: "Token 消耗 {value} 已超过阈值 {threshold}",
    enabled: true,
  },
  {
    id: "workflow-failure-high",
    name: "工作流失败率过高",
    metric: "workflow.failure_rate",
    condition: "gt_threshold",
    threshold: 0.3, // 30%
    duration: 60,
    severity: "critical",
    messageTemplate: "工作流失败率 {value} 超过阈值 {threshold}",
    enabled: true,
  },
];

// ==================== 单例导出 ====================

export const performanceMonitor = new PerformanceMonitor();
export const businessMetrics = new BusinessMetricsCollector();
export const alertEngine = new AlertEngine();
export const logger = new Logger();

// 初始化预置告警规则
for (const rule of DEFAULT_ALERT_RULES) {
  alertEngine.addRule(rule);
}

// ==================== 数据备份 ====================

/**
 * 数据备份配置 - M5-4.1
 */
export interface BackupConfig {
  /** 备份目录路径 */
  backupDir: string;
  /** 保留天数 */
  retentionDays: number;
  /** 备份频率（小时） */
  frequencyHours: number;
  /** 是否启用自动备份 */
  enabled: boolean;
  /** 备份内容 */
  include: {
    database: boolean;
    knowledgeBases: boolean;
    workflowDefinitions: boolean;
    userSettings: boolean;
  };
}

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  backupDir: "./backups",
  retentionDays: 30,
  frequencyHours: 24,
  enabled: true,
  include: {
    database: true,
    knowledgeBases: true,
    workflowDefinitions: true,
    userSettings: true,
  },
};

export interface BackupRecord {
  id: string;
  timestamp: number;
  size: number;
  contents: string[];
  status: "completed" | "failed";
  error?: string;
}

/**
 * 数据备份管理器 - M5-4.1 & M5-4.2
 */
class BackupManager {
  private records: BackupRecord[] = [];

  /** 记录一次备份 */
  recordBackup(record: BackupRecord) {
    this.records.push(record);
  }

  /** 获取备份历史 */
  getHistory(limit = 30): BackupRecord[] {
    return this.records.slice(-limit);
  }

  /** 获取最近的成功备份 */
  getLastSuccessfulBackup(): BackupRecord | null {
    for (let i = this.records.length - 1; i >= 0; i--) {
      if (this.records[i].status === "completed") {
        return this.records[i];
      }
    }
    return null;
  }
}

export const backupManager = new BackupManager();

// ==================== 权限审计 ====================

/**
 * 权限审计日志 - M5-4.4
 */
export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  resource: string;
  result: "success" | "denied" | "error";
  timestamp: number;
  details?: string;
}

class AuditLogger {
  private entries: AuditLogEntry[] = [];
  private maxSize = 50000;

  record(entry: AuditLogEntry) {
    this.entries.push(entry);
    if (this.entries.length > this.maxSize) {
      this.entries.shift();
    }
  }

  query(options: {
    userId?: string;
    action?: string;
    resource?: string;
    startTime?: number;
    endTime?: number;
    limit?: number;
  }): AuditLogEntry[] {
    let filtered = this.entries;
    if (options.userId) filtered = filtered.filter(e => e.userId === options.userId);
    if (options.action) filtered = filtered.filter(e => e.action === options.action);
    if (options.resource) filtered = filtered.filter(e => e.resource === options.resource);
    if (options.startTime) filtered = filtered.filter(e => e.timestamp >= options.startTime!);
    if (options.endTime) filtered = filtered.filter(e => e.timestamp <= options.endTime!);
    return filtered.slice(-(options.limit || 100));
  }
}

export const auditLogger = new AuditLogger();

export default {
  performanceMonitor,
  businessMetrics,
  alertEngine,
  logger,
  backupManager,
  auditLogger,
};
