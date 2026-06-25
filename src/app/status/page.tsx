"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Check, AlertTriangle, XCircle, Clock, RefreshCw, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

interface HealthCheck {
  name: string;
  status: "healthy" | "degraded" | "unhealthy";
  message: string;
  value?: number;
}

interface StatusPageData {
  status: string;
  lastChecked: string;
  maintenance: {
    enabled: boolean;
    message?: string;
    scheduledStart?: string;
    scheduledEnd?: string;
  };
  health: {
    status: string;
    uptime: number;
    checks: HealthCheck[];
  };
  alerts: {
    active: number;
    recent: { id: string; severity: string; message: string; triggeredAt: string; status: string }[];
  };
}

const STATUS_CONFIG = {
  healthy: { label: "全部正常", icon: Check, color: "text-green-500", bg: "bg-green-50", badge: "default" as const },
  degraded: { label: "部分降级", icon: AlertTriangle, color: "text-amber-500", bg: "bg-amber-50", badge: "secondary" as const },
  unhealthy: { label: "服务异常", icon: XCircle, color: "text-red-500", bg: "bg-red-50", badge: "destructive" as const },
  maintenance: { label: "维护中", icon: Wrench, color: "text-blue-500", bg: "bg-blue-50", badge: "secondary" as const },
};

export default function StatusPage() {
  const [data, setData] = useState<StatusPageData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadStatus = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/status", { signal });
      if (res.ok) {
        const result = await res.json();
        if (!signal?.aborted && result.success) setData(result.data);
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error("加载状态失败:", error);
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const abortController = new AbortController();
    const signal = abortController.signal;
    loadStatus(signal);
    const interval = setInterval(() => {
      if (!signal.aborted) loadStatus(signal);
    }, 30000);
    return () => {
      abortController.abort();
      clearInterval(interval);
    };
  }, [loadStatus]);

  const statusKey = (data?.status || "healthy") as keyof typeof STATUS_CONFIG;
  const statusConfig = STATUS_CONFIG[statusKey] || STATUS_CONFIG.healthy;
  const StatusIcon = statusConfig.icon;

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    return `${days}天 ${hours}小时`;
  };

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString("zh-CN");

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">系统状态</h1>
            <p className="text-muted-foreground text-sm mt-1">智元企业AI中台实时运行状态</p>
          </div>
          <button
            onClick={() => loadStatus()}
            disabled={isLoading}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            刷新
          </button>
        </div>

        {data?.maintenance.enabled && (
          <Card className="mb-6 border-blue-200 bg-blue-50">
            <CardContent className="pt-6">
              <div className="flex items-start gap-3">
                <Wrench className="h-5 w-5 text-blue-500 mt-0.5" />
                <div>
                  <p className="font-medium text-blue-900">系统维护中</p>
                  <p className="text-sm text-blue-700 mt-1">{data.maintenance.message}</p>
                  {data.maintenance.scheduledStart && data.maintenance.scheduledEnd && (
                    <p className="text-xs text-blue-600 mt-2">
                      <Clock className="h-3 w-3 inline mr-1" />
                      计划维护时间: {formatDate(data.maintenance.scheduledStart)} - {formatDate(data.maintenance.scheduledEnd!)}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <div className={cn("h-16 w-16 rounded-full flex items-center justify-center", statusConfig.bg)}>
                <StatusIcon className={cn("h-8 w-8", statusConfig.color)} />
              </div>
              <div>
                <h2 className="text-xl font-semibold">{statusConfig.label}</h2>
                <p className="text-sm text-muted-foreground">
                  {data?.health.uptime ? `系统已稳定运行 ${formatUptime(data.health.uptime)}` : "加载中..."}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  最后检查: {data?.lastChecked ? formatDate(data.lastChecked) : "-"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {data?.health.checks && data.health.checks.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-lg">组件状态</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {data.health.checks.map((check) => {
                  const checkConfig = STATUS_CONFIG[check.status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.healthy;
                  const CheckIcon = checkConfig.icon;
                  return (
                    <div key={check.name} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div className="flex items-center gap-3">
                        <CheckIcon className={cn("h-4 w-4", checkConfig.color)} />
                        <span className="font-medium text-sm">{check.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-muted-foreground">{check.message}</span>
                        {check.value !== undefined && (
                          <Badge variant="outline" className="text-xs">
                            {check.name.includes("率") ? `${check.value}%` : check.name.includes("时间") ? `${check.value}ms` : check.value}
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {data?.alerts && data.alerts.active > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                活跃告警 ({data.alerts.active})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {data.alerts.recent.map((alert) => (
                  <div key={alert.id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div>
                      <Badge variant={alert.severity === "critical" ? "destructive" : "secondary"} className="text-xs mr-2">
                        {alert.severity === "critical" ? "严重" : alert.severity === "warning" ? "警告" : "信息"}
                      </Badge>
                      <span className="text-sm">{alert.message}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(alert.triggeredAt)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="text-center text-xs text-muted-foreground mt-8">
          <p>自动刷新间隔: 30秒 · 数据来源: /api/status</p>
        </div>
      </div>
    </div>
  );
}
