import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { successResponse, errorResponse } from "@/lib/api-utils";
import {
  getMaintenanceConfig,
  setMaintenanceConfig,
  isMaintenanceMode,
} from "@/lib/maintenance-mode";
import { getHealthStatus } from "@/lib/performance-monitor";
import { getAlertStats } from "@/lib/alert-service";
import { getSubscriptionStats } from "@/lib/subscription-manager";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "health") {
      const health = getHealthStatus();
      return NextResponse.json(health, {
        status: health.status === "healthy" ? 200 : health.status === "degraded" ? 200 : 503,
      });
    }

    if (action === "maintenance") {
      const config = getMaintenanceConfig();
      return successResponse(config, "获取维护模式配置成功");
    }

    const health = getHealthStatus();
    const alertStats = getAlertStats();
    const subStats = getSubscriptionStats();
    const maintenance = getMaintenanceConfig();

    const statusPage = {
      status: isMaintenanceMode() ? "maintenance" : health.status,
      lastChecked: new Date().toISOString(),
      maintenance: {
        enabled: maintenance.enabled,
        message: maintenance.message,
        scheduledStart: maintenance.scheduledStart,
        scheduledEnd: maintenance.scheduledEnd,
      },
      health: {
        status: health.status,
        uptime: health.uptime,
        checks: health.checks.map(c => ({
          name: c.name,
          status: c.status,
          message: c.message,
          value: c.value,
        })),
      },
      alerts: {
        active: alertStats.activeAlerts,
        recent: alertStats.recentAlerts.slice(0, 5).map(a => ({
          id: a.id,
          severity: a.severity,
          message: a.message,
          triggeredAt: a.triggeredAt,
          status: a.status,
        })),
      },
      subscriptions: {
        active: subStats.activeSubscriptions,
        mrr: subStats.monthlyRecurringRevenue,
        planDistribution: subStats.planDistribution,
      },
      incidents: [] as any[],
    };

    return successResponse(statusPage, "获取系统状态成功");
  } catch (error) {
    return errorResponse(error, "获取系统状态失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === "set-maintenance") {
      const { enabled, message, scheduledStart, scheduledEnd, allowedIPs, allowedPaths, updatedBy } = body;

      const config = setMaintenanceConfig(
        {
          enabled: enabled !== undefined ? enabled : undefined,
          message,
          scheduledStart,
          scheduledEnd,
          allowedIPs,
          allowedPaths,
        },
        updatedBy
      );

      return successResponse(config, enabled ? "维护模式已启用" : "维护模式已关闭");
    }

    return errorResponse(new Error("未知的操作类型"), "操作失败");
  } catch (error) {
    return errorResponse(error, "维护模式操作失败");
  }
}
