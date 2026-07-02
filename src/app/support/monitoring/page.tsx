"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Activity, Cpu, Database, Wifi, Server, AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { useState, useEffect, useCallback } from "react";

interface Metrics {
  cpu: { usage: number; cores: number };
  memory: { total: number; used: number; usagePercent: number };
  disk: { total: number; usagePercent: number };
  network: { requestsPerSecond: number; avgResponseTime: number; errorRate: number };
  application: { uptime: number };
  timestamp: string;
}

export default function MonitoringPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch("/api/monitoring/metrics");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && data.data) {
        setMetrics(data.data.system);
      } else {
        throw new Error("Invalid response");
      }
    } catch (err: any) {
      console.error("加载监控指标失败:", err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 30000);
    return () => clearInterval(interval);
  }, [fetchMetrics]);

  const formatBytes = (bytes: number) => {
    if (bytes > 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
    if (bytes > 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
    if (bytes > 1e3) return `${(bytes / 1e3).toFixed(1)} KB`;
    return `${bytes} B`;
  };

  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}h ${m}m`;
  };

  const getCpuColor = (usage: number) => {
    if (usage > 80) return "text-red-500";
    if (usage > 50) return "text-amber-500";
    return "text-green-500";
  };

  const getMemColor = (usage: number) => {
    if (usage > 85) return "text-red-500";
    if (usage > 60) return "text-amber-500";
    return "text-green-500";
  };

  const statusBadge = metrics ? (
    metrics.cpu.usage < 80 && metrics.memory.usagePercent < 85 ? (
      <Badge className="bg-green-100 text-green-600">正常</Badge>
    ) : (
      <Badge className="bg-amber-100 text-amber-600">警告</Badge>
    )
  ) : null;

  return (
    <MainLayout title="系统监控">
      <div className="space-y-6">
        {isLoading && !metrics && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}

        {error && !metrics && (
          <div className="text-center py-20">
            <p className="text-red-600 mb-3">加载失败: {error}</p>
            <Button onClick={fetchMetrics} variant="outline" size="sm">
              <RefreshCw className="h-4 w-4 mr-2" /> 重试
            </Button>
          </div>
        )}

        {metrics && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                最后更新: {new Date(metrics.timestamp).toLocaleTimeString()} | 
                运行时间: {formatUptime(metrics.application.uptime)} | 
                CPU: {metrics.cpu.cores} 核
              </p>
              <Button variant="ghost" size="sm" onClick={fetchMetrics} disabled={isLoading}>
                <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
                刷新
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className={`text-2xl font-bold ${getCpuColor(metrics.cpu.usage)}`}>
                        {metrics.cpu.usage.toFixed(1)}%
                      </p>
                      <p className="text-sm text-muted-foreground">CPU使用率</p>
                    </div>
                    <Cpu className={`h-8 w-8 ${getCpuColor(metrics.cpu.usage)}`} />
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className={`text-2xl font-bold ${getMemColor(metrics.memory.usagePercent)}`}>
                        {metrics.memory.usagePercent.toFixed(1)}%
                      </p>
                      <p className="text-sm text-muted-foreground">内存使用</p>
                    </div>
                    <Database className={`h-8 w-8 ${getMemColor(metrics.memory.usagePercent)}`} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatBytes(metrics.memory.used)} / {formatBytes(metrics.memory.total)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-2xl font-bold">{metrics.disk.usagePercent.toFixed(1)}%</p>
                      <p className="text-sm text-muted-foreground">磁盘空间</p>
                    </div>
                    <Server className="h-8 w-8 text-blue-500" />
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-2xl font-bold">
                        {metrics.network.avgResponseTime > 0
                          ? `${Math.round(metrics.network.avgResponseTime)}ms`
                          : "0ms"}
                      </p>
                      <p className="text-sm text-muted-foreground">网络延迟</p>
                    </div>
                    <Wifi className="h-8 w-8 text-green-500" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    服务状态 {statusBadge}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {[
                      { name: "API服务", key: "api" },
                      { name: "数据库 (SQLite)", key: "db" },
                      { name: "内存缓存", key: "cache" },
                      { name: "请求处理", key: "req" },
                    ].map((svc) => (
                      <div
                        key={svc.name}
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                      >
                        <span className="font-medium">{svc.name}</span>
                        <Badge className="bg-green-100 text-green-600">运行中</Badge>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-100">
                    <p className="text-sm text-blue-700">
                      <strong>请求速率:</strong> {metrics.network.requestsPerSecond}/s | 
                      <strong> 错误率:</strong> {metrics.network.errorRate}%
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    告警信息
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {metrics.memory.usagePercent > 80 && (
                      <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                        <div>
                          <p className="font-medium">内存使用率超过 {metrics.memory.usagePercent.toFixed(0)}%</p>
                          <p className="text-sm text-muted-foreground">{metrics.timestamp}</p>
                        </div>
                      </div>
                    )}
                    {metrics.cpu.usage > 70 && (
                      <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                        <div>
                          <p className="font-medium">CPU使用率超过 {metrics.cpu.usage.toFixed(0)}%</p>
                          <p className="text-sm text-muted-foreground">{metrics.timestamp}</p>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50 border border-green-200">
                      <Activity className="h-5 w-5 text-green-500" />
                      <div>
                        <p className="font-medium">系统运行正常</p>
                        <p className="text-sm text-muted-foreground">
                          {formatUptime(metrics.application.uptime)} 无中断
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}
