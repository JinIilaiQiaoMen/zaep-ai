"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Cpu,
  Database,
  Gauge,
  Globe,
  HardDrive,
  RefreshCw,
  TrendingUp,
  Zap,
  Users,
  Brain,
  Workflow,
  CheckCircle2,
  XCircle,
  Info,
} from "lucide-react";

/**
 * M5-2 监控告警看板页面
 * 展示应用性能、业务指标、告警事件
 */

// 模拟数据（实际运行时会从 monitoring API 获取）
interface SystemStats {
  uptime: string;
  cpuUsage: number;
  memoryUsage: number;
  diskUsage: number;
  apiCalls: number;
  avgResponseTime: number;
  errorRate: number;
  activeUsers: number;
  totalTokens: number;
  runningTasks: number;
  activeWorkflows: number;
  knowledgeBases: number;
}

interface AlertItem {
  id: string;
  severity: "info" | "warning" | "critical";
  message: string;
  timestamp: string;
  acknowledged: boolean;
}

const MOCK_STATS: SystemStats = {
  uptime: "7天 12小时",
  cpuUsage: 23,
  memoryUsage: 45,
  diskUsage: 38,
  apiCalls: 12847,
  avgResponseTime: 156,
  errorRate: 0.8,
  activeUsers: 12,
  totalTokens: 523400,
  runningTasks: 3,
  activeWorkflows: 7,
  knowledgeBases: 5,
};

const MOCK_ALERTS: AlertItem[] = [
  {
    id: "a1",
    severity: "warning",
    message: "API P95 响应时间超过 2000ms 阈值",
    timestamp: "2分钟前",
    acknowledged: false,
  },
  {
    id: "a2",
    severity: "info",
    message: "Token 消耗已达 500,000",
    timestamp: "15分钟前",
    acknowledged: true,
  },
  {
    id: "a3",
    severity: "critical",
    message: "工作流失败率 35% 超过阈值",
    timestamp: "30分钟前",
    acknowledged: false,
  },
];

const SEVERITY_STYLES = {
  info: { color: "text-blue-400", bg: "bg-blue-950/10", border: "border-blue-500/20", icon: Info },
  warning: { color: "text-yellow-400", bg: "bg-yellow-950/10", border: "border-yellow-500/20", icon: AlertTriangle },
  critical: { color: "text-red-400", bg: "bg-red-950/10", border: "border-red-500/20", icon: XCircle },
};

export default function MonitoringPage() {
  const [stats, setStats] = useState<SystemStats>(MOCK_STATS);
  const [alerts, setAlerts] = useState<AlertItem[]>(MOCK_ALERTS);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [usingMock, setUsingMock] = useState(true);

  const loadMetrics = async () => {
    try {
      setApiError(null);
      const res = await fetch("/api/monitoring/metrics", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && data.data?.system) {
        const sys = data.data.system;
        setStats((prev) => ({
          ...prev,
          cpuUsage: Math.round(sys.cpu?.usage ?? prev.cpuUsage),
          memoryUsage: Math.round(sys.memory?.usagePercent ?? prev.memoryUsage),
          diskUsage: Math.round(sys.disk?.usagePercent ?? prev.diskUsage),
          avgResponseTime: Math.round(sys.network?.avgResponseTime ?? prev.avgResponseTime),
          errorRate: Number((sys.network?.errorRate ?? prev.errorRate).toFixed(1)),
          apiCalls: sys.network?.requestsPerSecond
            ? Math.round(sys.network.requestsPerSecond * 60)
            : prev.apiCalls,
          uptime: sys.application?.uptime
            ? formatUptimeSeconds(sys.application.uptime)
            : prev.uptime,
        }));
        setUsingMock(false);
      }
    } catch (err: any) {
      console.error("[Monitoring] 加载监控数据失败:", err);
      setApiError(err.message);
      setUsingMock(true);
    }
  };

  useEffect(() => {
    loadMetrics();
    const interval = setInterval(loadMetrics, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadMetrics();
    setRefreshing(false);
  };

  function formatUptimeSeconds(seconds: number): string {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}天 ${h}小时`;
    return `${h}小时 ${m}分钟`;
  }

  const acknowledgeAlert = (alertId: string) => {
    setAlerts(alerts.map(a =>
      a.id === alertId ? { ...a, acknowledged: true } : a
    ));
  };

  const unacknowledgedCount = alerts.filter(a => !a.acknowledged).length;

  return (
    <MainLayout>
      <ErrorBoundary>
        <div className="space-y-6">
          {/* 页面标题 */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-100 flex items-center gap-2">
                <Gauge className="h-6 w-6 text-blue-400" />
                系统监控
                {usingMock && (
                  <Badge variant="outline" className="text-xs text-amber-400 border-amber-500/30 bg-amber-950/20">
                    模拟数据
                  </Badge>
                )}
              </h1>
              <p className="text-sm text-gray-500 mt-1">
                应用性能 · 业务指标 · 告警事件
                {apiError && <span className="text-red-400 ml-2">(API 错误: {apiError})</span>}
              </p>
            </div>
            <Button
              onClick={handleRefresh}
              disabled={refreshing}
              className="gap-1 text-gray-400 border-gray-700 hover:bg-gray-800"
              variant="outline"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "刷新中" : "刷新数据"}
            </Button>
          </div>

          {/* 告警提醒 */}
          {unacknowledgedCount > 0 && (
            <Card className="border-red-500/30 bg-red-950/10">
              <CardContent className="py-3 flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-red-400" />
                <span className="text-red-400 text-sm font-medium">
                  {unacknowledgedCount} 个未确认告警
                </span>
                <Badge variant="destructive" className="text-xs">
                  {alerts.filter(a => a.severity === "critical" && !a.acknowledged).length} 严重
                </Badge>
              </CardContent>
            </Card>
          )}

          <Tabs defaultValue="overview" className="space-y-4">
            <TabsList className="bg-gray-900 border border-gray-800">
              <TabsTrigger value="overview" className="data-[state=active]:bg-blue-600">
                <Activity className="h-4 w-4 mr-1" /> 总览
              </TabsTrigger>
              <TabsTrigger value="performance" className="data-[state=active]:bg-blue-600">
                <Gauge className="h-4 w-4 mr-1" /> 性能
              </TabsTrigger>
              <TabsTrigger value="business" className="data-[state=active]:bg-blue-600">
                <BarChart3 className="h-4 w-4 mr-1" /> 业务
              </TabsTrigger>
              <TabsTrigger value="alerts" className="data-[state=active]:bg-blue-600">
                <AlertTriangle className="h-4 w-4 mr-1" /> 告警
              </TabsTrigger>
            </TabsList>

            {/* ===== 总览 Tab ===== */}
            <TabsContent value="overview" className="space-y-4">
              {/* 系统指标卡片 */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricCard
                  title="运行时间"
                  value={stats.uptime}
                  icon={<Clock className="h-5 w-5 text-green-400" />}
                  color="green"
                />
                <MetricCard
                  title="API 总调用"
                  value={stats.apiCalls.toLocaleString()}
                  icon={<Globe className="h-5 w-5 text-blue-400" />}
                  color="blue"
                />
                <MetricCard
                  title="平均响应"
                  value={`${stats.avgResponseTime}ms`}
                  icon={<Zap className="h-5 w-5 text-yellow-400" />}
                  color="yellow"
                />
                <MetricCard
                  title="错误率"
                  value={`${stats.errorRate}%`}
                  icon={<XCircle className="h-5 w-5 text-red-400" />}
                  color={stats.errorRate > 5 ? "red" : "green"}
                />
              </div>

              {/* 业务指标卡片 */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <MetricCard
                  title="活跃用户"
                  value={String(stats.activeUsers)}
                  icon={<Users className="h-5 w-5 text-purple-400" />}
                  color="purple"
                />
                <MetricCard
                  title="Token 消耗"
                  value={`${(stats.totalTokens / 1000).toFixed(1)}K`}
                  icon={<Brain className="h-5 w-5 text-cyan-400" />}
                  color="cyan"
                />
                <MetricCard
                  title="运行任务"
                  value={String(stats.runningTasks)}
                  icon={<Workflow className="h-5 w-5 text-orange-400" />}
                  color="orange"
                />
                <MetricCard
                  title="知识库"
                  value={String(stats.knowledgeBases)}
                  icon={<Database className="h-5 w-5 text-emerald-400" />}
                  color="emerald"
                />
              </div>

              {/* 资源使用 */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <ResourceCard title="CPU 使用率" value={stats.cpuUsage} icon={<Cpu className="h-5 w-5" />} />
                <ResourceCard title="内存使用率" value={stats.memoryUsage} icon={<HardDrive className="h-5 w-5" />} />
                <ResourceCard title="磁盘使用率" value={stats.diskUsage} icon={<Database className="h-5 w-5" />} />
              </div>
            </TabsContent>

            {/* ===== 性能 Tab ===== */}
            <TabsContent value="performance" className="space-y-4">
              <Card className="border-gray-800 bg-gray-950/50">
                <CardHeader>
                  <CardTitle className="text-gray-200 flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-blue-400" />
                    API 性能概览
                  </CardTitle>
                  <CardDescription className="text-gray-500">
                    各 API 端点的响应时间和错误率
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {[
                      { endpoint: "/api/agent-tools", avg: 120, p95: 280, errors: 0.2 },
                      { endpoint: "/api/knowledge-bases", avg: 350, p95: 680, errors: 1.5 },
                      { endpoint: "/api/workflows", avg: 200, p95: 450, errors: 0.8 },
                      { endpoint: "/api/skills", avg: 85, p95: 160, errors: 0.1 },
                      { endpoint: "/api/chat", avg: 1200, p95: 3500, errors: 3.2 },
                    ].map((item) => (
                      <div key={item.endpoint} className="flex items-center justify-between py-2 border-b border-gray-800/50">
                        <span className="text-sm text-gray-300 font-mono">{item.endpoint}</span>
                        <div className="flex items-center gap-4">
                          <span className="text-xs text-gray-500">Avg: <span className="text-gray-300">{item.avg}ms</span></span>
                          <span className="text-xs text-gray-500">P95: <span className="text-gray-300">{item.p95}ms</span></span>
                          <Badge
                            variant={item.errors > 2 ? "destructive" : item.errors > 1 ? "outline" : "secondary"}
                            className="text-xs"
                          >
                            {item.errors}%
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ===== 业务 Tab ===== */}
            <TabsContent value="business" className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <Card className="border-gray-800 bg-gray-950/50">
                  <CardContent className="py-4">
                    <div className="flex items-center gap-2 text-sm text-gray-400">
                      <Brain className="h-4 w-4 text-cyan-400" /> Token 消耗趋势
                    </div>
                    <div className="mt-2 text-2xl font-bold text-gray-200">
                      {(stats.totalTokens / 1000).toFixed(1)}K
                    </div>
                    <div className="mt-1 text-xs text-gray-500">本周累计</div>
                  </CardContent>
                </Card>
                <Card className="border-gray-800 bg-gray-950/50">
                  <CardContent className="py-4">
                    <div className="flex items-center gap-2 text-sm text-gray-400">
                      <Workflow className="h-4 w-4 text-orange-400" /> 工作流执行
                    </div>
                    <div className="mt-2 text-2xl font-bold text-gray-200">{stats.activeWorkflows}</div>
                    <div className="mt-1 text-xs text-gray-500">活跃工作流</div>
                  </CardContent>
                </Card>
                <Card className="border-gray-800 bg-gray-950/50">
                  <CardContent className="py-4">
                    <div className="flex items-center gap-2 text-sm text-gray-400">
                      <Users className="h-4 w-4 text-purple-400" /> 用户活跃度
                    </div>
                    <div className="mt-2 text-2xl font-bold text-gray-200">{stats.activeUsers}</div>
                    <div className="mt-1 text-xs text-gray-500">在线用户</div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* ===== 告警 Tab ===== */}
            <TabsContent value="alerts" className="space-y-4">
              <div className="space-y-3">
                {alerts.map((alert) => {
                  const style = SEVERITY_STYLES[alert.severity];
                  const IconComp = style.icon;
                  return (
                    <Card key={alert.id} className={`${style.border} ${style.bg}`}>
                      <CardContent className="py-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <IconComp className={`h-5 w-5 ${style.color}`} />
                          <div>
                            <p className={`text-sm font-medium ${style.color}`}>
                              {alert.message}
                            </p>
                            <p className="text-xs text-gray-500">{alert.timestamp}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {alert.acknowledged ? (
                            <Badge variant="secondary" className="text-xs text-green-400 bg-green-950/30">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> 已确认
                            </Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => acknowledgeAlert(alert.id)}
                              className="text-xs text-gray-400 border-gray-700"
                            >
                              确认
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </ErrorBoundary>
    </MainLayout>
  );
}

// ===== 子组件 =====

function MetricCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <Card className="border-gray-800 bg-gray-950/50">
      <CardContent className="py-4">
        <div className="flex items-center gap-2 text-sm text-gray-400">
          {icon} {title}
        </div>
        <div className={`mt-2 text-2xl font-bold text-${color}-400`}>{value}</div>
      </CardContent>
    </Card>
  );
}

function ResourceCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  const colorClass = value > 80 ? "text-red-400" : value > 60 ? "text-yellow-400" : "text-green-400";
  const barColorClass = value > 80 ? "bg-red-500" : value > 60 ? "bg-yellow-500" : "bg-green-500";

  return (
    <Card className="border-gray-800 bg-gray-950/50">
      <CardContent className="py-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            {icon} {title}
          </div>
          <span className={`text-lg font-bold ${colorClass}`}>{value}%</span>
        </div>
        <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${barColorClass} rounded-full transition-all duration-500`}
            style={{ width: `${value}%` }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
