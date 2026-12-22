import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import {
  createAlertRule,
  updateAlertRule,
  deleteAlertRule,
  getAlertRules,
  getAlertRule,
  evaluateAlertRules,
  acknowledgeAlert,
  resolveAlert,
  queryAlerts,
  getAlertStats,
  createDefaultRules,
  type AlertSeverity,
  type AlertSourceType,
  type AlertStatus,
  type AlertCondition,
  type AlertChannel,
} from "@/lib/alert-service";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "stats") {
      const stats = getAlertStats();
      return successResponse(stats, "获取告警统计成功");
    }

    if (action === "rules") {
      const rules = getAlertRules({
        enabled: searchParams.get("enabled") === "true" ? true : searchParams.get("enabled") === "false" ? false : undefined,
        source: searchParams.get("source") as AlertSourceType || undefined,
        organizationId: searchParams.get("organizationId") || undefined,
      });
      return successResponse({ rules, total: rules.length }, "获取告警规则成功");
    }

    if (action === "rule") {
      const ruleId = searchParams.get("ruleId");
      if (!ruleId) throw AppError.validation("缺少 ruleId");

      const rule = getAlertRule(ruleId);
      if (!rule) throw AppError.notFound("告警规则不存在");

      return successResponse(rule, "获取告警规则详情成功");
    }

    const result = queryAlerts({
      status: searchParams.get("status") as AlertStatus || undefined,
      severity: searchParams.get("severity") as AlertSeverity || undefined,
      source: searchParams.get("source") as AlertSourceType || undefined,
      ruleId: searchParams.get("ruleId") || undefined,
      organizationId: searchParams.get("organizationId") || undefined,
      startTime: searchParams.get("startTime") || undefined,
      endTime: searchParams.get("endTime") || undefined,
      limit: parseInt(searchParams.get("limit") || "50"),
      offset: parseInt(searchParams.get("offset") || "0"),
    });

    return successResponse(result, "查询告警成功");
  } catch (error) {
    return errorResponse(error, "查询告警失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === "create-rule") {
      const { name, description, enabled, severity, source, metric, condition, threshold, duration, cooldown, channels, tags, organizationId } = body;
      if (!name || !metric || !condition || threshold === undefined) {
        throw AppError.validation("缺少必要参数");
      }

      const rule = createAlertRule({
        name,
        description: description || "",
        enabled: enabled !== false,
        severity: severity || "warning",
        source: source || "system",
        metric,
        condition,
        threshold,
        duration: duration || 60,
        cooldown: cooldown || 300,
        channels: channels || [{ type: "in_app", config: {}, enabled: true }],
        tags,
        organizationId,
      });

      return successResponse(rule, "告警规则创建成功", 201);
    }

    if (action === "update-rule") {
      const { ruleId, ...updates } = body;
      if (!ruleId) throw AppError.validation("缺少 ruleId");

      const rule = updateAlertRule(ruleId, updates);
      if (!rule) throw AppError.notFound("告警规则不存在");

      return successResponse(rule, "告警规则更新成功");
    }

    if (action === "delete-rule") {
      const { ruleId } = body;
      if (!ruleId) throw AppError.validation("缺少 ruleId");

      const deleted = deleteAlertRule(ruleId);
      if (!deleted) throw AppError.notFound("告警规则不存在");

      return successResponse(null, "告警规则已删除");
    }

    if (action === "evaluate") {
      const newAlerts = evaluateAlertRules();
      return successResponse({ triggeredCount: newAlerts.length, alerts: newAlerts }, `评估完成，触发 ${newAlerts.length} 个告警`);
    }

    if (action === "acknowledge") {
      const { alertId, userId } = body;
      if (!alertId) throw AppError.validation("缺少 alertId");

      const alert = acknowledgeAlert(alertId, userId || "system");
      if (!alert) throw AppError.notFound("告警不存在");

      return successResponse(alert, "告警已确认");
    }

    if (action === "resolve") {
      const { alertId, userId } = body;
      if (!alertId) throw AppError.validation("缺少 alertId");

      const alert = resolveAlert(alertId, userId || "system");
      if (!alert) throw AppError.notFound("告警不存在");

      return successResponse(alert, "告警已解决");
    }

    if (action === "init-defaults") {
      const rules = createDefaultRules();
      return successResponse({ rules, count: rules.length }, `已创建 ${rules.length} 条默认告警规则`);
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "告警操作失败");
  }
}
