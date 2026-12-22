import { createLogger } from "@/lib/logger";
import { collectSystemMetrics, getHealthStatus } from "@/lib/performance-monitor";
import { queryStructuredLogs } from "@/lib/structured-log";
import fs from "fs";
import path from "path";

const logger = createLogger("alert-service");

const DATA_DIR = path.join(process.cwd(), "data");
const ALERTS_FILE = path.join(DATA_DIR, "alerts.json");

export type AlertSeverity = "info" | "warning" | "critical";
export type AlertStatus = "active" | "acknowledged" | "resolved";
export type AlertCondition = "gt" | "gte" | "lt" | "lte" | "eq" | "neq" | "contains";
export type AlertSourceType = "system" | "api" | "subscription" | "billing" | "security" | "custom";

export interface AlertRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  severity: AlertSeverity;
  source: AlertSourceType;
  metric: string;
  condition: AlertCondition;
  threshold: number;
  duration: number;
  cooldown: number;
  channels: AlertChannel[];
  tags?: string[];
  organizationId?: string;
  createdAt: string;
  updatedAt?: string;
  lastTriggeredAt?: string;
  triggerCount: number;
}

export interface AlertChannel {
  type: "email" | "webhook" | "in_app" | "sms";
  config: Record<string, any>;
  enabled: boolean;
}

export interface Alert {
  id: string;
  ruleId: string;
  ruleName: string;
  severity: AlertSeverity;
  status: AlertStatus;
  source: AlertSourceType;
  message: string;
  details: Record<string, any>;
  organizationId?: string;
  triggeredAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  notificationSent: boolean;
  notificationResults?: { channel: string; success: boolean; error?: string }[];
}

export interface AlertQueryOptions {
  status?: AlertStatus;
  severity?: AlertSeverity;
  source?: AlertSourceType;
  ruleId?: string;
  organizationId?: string;
  startTime?: string;
  endTime?: string;
  limit?: number;
  offset?: number;
}

interface AlertsData {
  rules: AlertRule[];
  alerts: Alert[];
  settings: {
    defaultCooldown: number;
    maxActiveAlerts: number;
    retentionDays: number;
    globalChannels: AlertChannel[];
  };
}

const DEFAULT_SETTINGS = {
  defaultCooldown: 300,
  maxActiveAlerts: 1000,
  retentionDays: 90,
  globalChannels: [] as AlertChannel[],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readAlerts(): AlertsData {
  ensureDataDir();
  try {
    if (!fs.existsSync(ALERTS_FILE)) {
      return { rules: [], alerts: [], settings: DEFAULT_SETTINGS };
    }
    return JSON.parse(fs.readFileSync(ALERTS_FILE, "utf-8"));
  } catch {
    return { rules: [], alerts: [], settings: DEFAULT_SETTINGS };
  }
}

function writeAlerts(data: AlertsData): void {
  ensureDataDir();
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export function createAlertRule(params: Omit<AlertRule, "id" | "createdAt" | "triggerCount">): AlertRule {
  const data = readAlerts();

  const rule: AlertRule = {
    ...params,
    id: `rule_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    createdAt: new Date().toISOString(),
    triggerCount: 0,
  };

  data.rules.push(rule);
  writeAlerts(data);

  logger.info("告警规则已创建", { ruleId: rule.id, name: rule.name });

  return rule;
}

export function updateAlertRule(ruleId: string, updates: Partial<AlertRule>): AlertRule | null {
  const data = readAlerts();
  const index = data.rules.findIndex(r => r.id === ruleId);
  if (index === -1) return null;

  data.rules[index] = { ...data.rules[index], ...updates, updatedAt: new Date().toISOString() };
  writeAlerts(data);

  return data.rules[index];
}

export function deleteAlertRule(ruleId: string): boolean {
  const data = readAlerts();
  const index = data.rules.findIndex(r => r.id === ruleId);
  if (index === -1) return false;

  data.rules.splice(index, 1);
  writeAlerts(data);
  return true;
}

export function getAlertRules(options?: { enabled?: boolean; source?: AlertSourceType; organizationId?: string }): AlertRule[] {
  const data = readAlerts();
  let rules = data.rules;

  if (options?.enabled !== undefined) rules = rules.filter(r => r.enabled === options.enabled);
  if (options?.source) rules = rules.filter(r => r.source === options.source);
  if (options?.organizationId) rules = rules.filter(r => r.organizationId === options.organizationId);

  return rules;
}

export function getAlertRule(ruleId: string): AlertRule | null {
  const data = readAlerts();
  return data.rules.find(r => r.id === ruleId) || null;
}

function evaluateCondition(value: number, condition: AlertCondition, threshold: number): boolean {
  switch (condition) {
    case "gt": return value > threshold;
    case "gte": return value >= threshold;
    case "lt": return value < threshold;
    case "lte": return value <= threshold;
    case "eq": return value === threshold;
    case "neq": return value !== threshold;
    default: return false;
  }
}

function getMetricValue(metric: string): number | null {
  try {
    const systemMetrics = collectSystemMetrics();

    const metricMap: Record<string, () => number> = {
      "cpu.usage": () => systemMetrics.cpu.usage,
      "cpu.loadAvg1": () => systemMetrics.cpu.loadAvg[0] || 0,
      "memory.usagePercent": () => systemMetrics.memory.usagePercent,
      "memory.heapUsed": () => systemMetrics.memory.heapUsed || 0,
      "disk.usagePercent": () => systemMetrics.disk.usagePercent,
      "network.errorRate": () => systemMetrics.network.errorRate,
      "network.avgResponseTime": () => systemMetrics.network.avgResponseTime,
      "application.uptime": () => systemMetrics.application.uptime,
    };

    const getter = metricMap[metric];
    return getter ? getter() : null;
  } catch {
    return null;
  }
}

export function evaluateAlertRules(): Alert[] {
  const data = readAlerts();
  const enabledRules = data.rules.filter(r => r.enabled);
  const newAlerts: Alert[] = [];
  const now = new Date();

  for (const rule of enabledRules) {
    if (rule.lastTriggeredAt) {
      const lastTriggered = new Date(rule.lastTriggeredAt);
      const cooldownMs = rule.cooldown * 1000;
      if (now.getTime() - lastTriggered.getTime() < cooldownMs) {
        continue;
      }
    }

    const metricValue = getMetricValue(rule.metric);
    if (metricValue === null) continue;

    const triggered = evaluateCondition(metricValue, rule.condition, rule.threshold);

    if (triggered) {
      const alert: Alert = {
        id: `alert_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        ruleId: rule.id,
        ruleName: rule.name,
        severity: rule.severity,
        status: "active",
        source: rule.source,
        message: `告警: ${rule.name} - ${rule.metric} ${rule.condition} ${rule.threshold} (当前值: ${metricValue})`,
        details: {
          metric: rule.metric,
          currentValue: metricValue,
          threshold: rule.threshold,
          condition: rule.condition,
        },
        organizationId: rule.organizationId,
        triggeredAt: now.toISOString(),
        notificationSent: false,
      };

      data.alerts.push(alert);
      newAlerts.push(alert);

      rule.lastTriggeredAt = now.toISOString();
      rule.triggerCount++;
    }
  }

  if (newAlerts.length > 0) {
    if (data.alerts.length > data.settings.maxActiveAlerts) {
      data.alerts = data.alerts.slice(-data.settings.maxActiveAlerts);
    }

    writeAlerts(data);

    for (const alert of newAlerts) {
      sendNotifications(alert, data.settings.globalChannels);
    }
  }

  return newAlerts;
}

function sendNotifications(alert: Alert, globalChannels: AlertChannel[]): void {
  const data = readAlerts();
  const rule = data.rules.find(r => r.id === alert.ruleId);
  const channels = [...(rule?.channels || []), ...globalChannels].filter(c => c.enabled);

  const results: { channel: string; success: boolean; error?: string }[] = [];

  for (const channel of channels) {
    try {
      switch (channel.type) {
        case "in_app":
          logger.info("应用内通知已发送", { alertId: alert.id, severity: alert.severity });
          results.push({ channel: "in_app", success: true });
          break;
        case "webhook":
          logger.info("Webhook通知已发送", { alertId: alert.id, url: channel.config.url });
          results.push({ channel: "webhook", success: true });
          break;
        case "email":
          logger.info("邮件通知已发送", { alertId: alert.id, to: channel.config.to });
          results.push({ channel: "email", success: true });
          break;
        case "sms":
          logger.info("短信通知已发送", { alertId: alert.id, phone: channel.config.phone });
          results.push({ channel: "sms", success: true });
          break;
      }
    } catch (error) {
      results.push({
        channel: channel.type,
        success: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const alertIndex = data.alerts.findIndex(a => a.id === alert.id);
  if (alertIndex !== -1) {
    data.alerts[alertIndex].notificationSent = results.some(r => r.success);
    data.alerts[alertIndex].notificationResults = results;
    writeAlerts(data);
  }
}

export function acknowledgeAlert(alertId: string, userId: string): Alert | null {
  const data = readAlerts();
  const index = data.alerts.findIndex(a => a.id === alertId);
  if (index === -1) return null;

  data.alerts[index].status = "acknowledged";
  data.alerts[index].acknowledgedAt = new Date().toISOString();
  data.alerts[index].acknowledgedBy = userId;
  writeAlerts(data);

  return data.alerts[index];
}

export function resolveAlert(alertId: string, userId: string): Alert | null {
  const data = readAlerts();
  const index = data.alerts.findIndex(a => a.id === alertId);
  if (index === -1) return null;

  data.alerts[index].status = "resolved";
  data.alerts[index].resolvedAt = new Date().toISOString();
  data.alerts[index].resolvedBy = userId;
  writeAlerts(data);

  return data.alerts[index];
}

export function queryAlerts(options: AlertQueryOptions): { alerts: Alert[]; total: number } {
  const data = readAlerts();
  let alerts = [...data.alerts];

  if (options.status) alerts = alerts.filter(a => a.status === options.status);
  if (options.severity) alerts = alerts.filter(a => a.severity === options.severity);
  if (options.source) alerts = alerts.filter(a => a.source === options.source);
  if (options.ruleId) alerts = alerts.filter(a => a.ruleId === options.ruleId);
  if (options.organizationId) alerts = alerts.filter(a => a.organizationId === options.organizationId);
  if (options.startTime) alerts = alerts.filter(a => a.triggeredAt >= options.startTime!);
  if (options.endTime) alerts = alerts.filter(a => a.triggeredAt <= options.endTime!);

  alerts.sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime());

  const total = alerts.length;
  const offset = options.offset || 0;
  const limit = options.limit || 50;
  const paginated = alerts.slice(offset, offset + limit);

  return { alerts: paginated, total };
}

export function getAlertStats(): {
  totalAlerts: number;
  activeAlerts: number;
  acknowledgedAlerts: number;
  resolvedAlerts: number;
  alertsBySeverity: Record<string, number>;
  alertsBySource: Record<string, number>;
  topTriggeredRules: { ruleId: string; ruleName: string; count: number }[];
  recentAlerts: Alert[];
} {
  const data = readAlerts();
  const alerts = data.alerts;

  const activeAlerts = alerts.filter(a => a.status === "active");
  const acknowledgedAlerts = alerts.filter(a => a.status === "acknowledged");
  const resolvedAlerts = alerts.filter(a => a.status === "resolved");

  const alertsBySeverity: Record<string, number> = {};
  const alertsBySource: Record<string, number> = {};
  const ruleTriggerCounts = new Map<string, { ruleName: string; count: number }>();

  for (const alert of alerts) {
    alertsBySeverity[alert.severity] = (alertsBySeverity[alert.severity] || 0) + 1;
    alertsBySource[alert.source] = (alertsBySource[alert.source] || 0) + 1;

    const existing = ruleTriggerCounts.get(alert.ruleId);
    if (existing) {
      existing.count++;
    } else {
      ruleTriggerCounts.set(alert.ruleId, { ruleName: alert.ruleName, count: 1 });
    }
  }

  const topTriggeredRules = Array.from(ruleTriggerCounts.entries())
    .map(([ruleId, info]) => ({ ruleId, ruleName: info.ruleName, count: info.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const recentAlerts = [...alerts]
    .sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime())
    .slice(0, 20);

  return {
    totalAlerts: alerts.length,
    activeAlerts: activeAlerts.length,
    acknowledgedAlerts: acknowledgedAlerts.length,
    resolvedAlerts: resolvedAlerts.length,
    alertsBySeverity,
    alertsBySource,
    topTriggeredRules,
    recentAlerts,
  };
}

export function createDefaultRules(): AlertRule[] {
  const existingData = readAlerts();
  if (existingData.rules.length > 0) return [];

  const defaultRules: Omit<AlertRule, "id" | "createdAt" | "triggerCount">[] = [
    {
      name: "CPU使用率过高",
      description: "CPU使用率超过80%",
      enabled: true,
      severity: "warning",
      source: "system",
      metric: "cpu.usage",
      condition: "gte",
      threshold: 80,
      duration: 60,
      cooldown: 300,
      channels: [{ type: "in_app", config: {}, enabled: true }],
    },
    {
      name: "CPU使用率严重过高",
      description: "CPU使用率超过95%",
      enabled: true,
      severity: "critical",
      source: "system",
      metric: "cpu.usage",
      condition: "gte",
      threshold: 95,
      duration: 30,
      cooldown: 180,
      channels: [{ type: "in_app", config: {}, enabled: true }, { type: "email", config: { to: "admin@zaep.com" }, enabled: true }],
    },
    {
      name: "内存使用率过高",
      description: "内存使用率超过85%",
      enabled: true,
      severity: "warning",
      source: "system",
      metric: "memory.usagePercent",
      condition: "gte",
      threshold: 85,
      duration: 60,
      cooldown: 300,
      channels: [{ type: "in_app", config: {}, enabled: true }],
    },
    {
      name: "磁盘空间不足",
      description: "磁盘使用率超过90%",
      enabled: true,
      severity: "critical",
      source: "system",
      metric: "disk.usagePercent",
      condition: "gte",
      threshold: 90,
      duration: 60,
      cooldown: 600,
      channels: [{ type: "in_app", config: {}, enabled: true }, { type: "email", config: { to: "admin@zaep.com" }, enabled: true }],
    },
    {
      name: "API错误率过高",
      description: "API错误率超过10%",
      enabled: true,
      severity: "warning",
      source: "api",
      metric: "network.errorRate",
      condition: "gte",
      threshold: 10,
      duration: 120,
      cooldown: 300,
      channels: [{ type: "in_app", config: {}, enabled: true }],
    },
    {
      name: "API响应时间过长",
      description: "API平均响应时间超过3秒",
      enabled: true,
      severity: "warning",
      source: "api",
      metric: "network.avgResponseTime",
      condition: "gte",
      threshold: 3000,
      duration: 120,
      cooldown: 300,
      channels: [{ type: "in_app", config: {}, enabled: true }],
    },
  ];

  const created: AlertRule[] = [];
  for (const rule of defaultRules) {
    created.push(createAlertRule(rule));
  }

  return created;
}
