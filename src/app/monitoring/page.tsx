'use client';

import { MainLayout } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  Activity,
  Database,
  Clock,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowUp,
  ArrowDown,
  BarChart3,
  PieChart,
  Gauge,
  TrendingUp,
  TrendingDown,
  Settings,
  Bell,
} from 'lucide-react';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart as RechartsPieChart, Pie, Cell, AreaChart, Area, Legend } from 'recharts';
import {
  persistence,
  STORAGE_KEYS,
  DataMetrics,
  DataHistoryRecord,
} from '@/lib/persistence';

// Dashboard Card Component
function DashboardCard({ 
  title, 
  value, 
  icon: Icon, 
  color = 'text-blue-600', 
  bgColor = 'bg-blue-100',
  trend,
  trendValue,
  subtitle,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color?: string;
  bgColor?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  subtitle?: string;
}) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground mb-1">{title}</p>
            <p className="text-3xl font-bold">{value}</p>
            {subtitle && (
              <p className="text-sm text-muted-foreground mt-1" suppressHydrationWarning>{subtitle}</p>
            )}
            {trend && trendValue && (
              <div className={`flex items-center gap-1 mt-2 text-sm ${trend === 'up' ? 'text-green-600' : trend === 'down' ? 'text-red-600' : 'text-muted-foreground'}`}>
                {trend === 'up' ? <ArrowUp className="h-4 w-4" /> : trend === 'down' ? <ArrowDown className="h-4 w-4" /> : null}
                {trendValue}
              </div>
            )}
          </div>
          <div className={`p-3 rounded-full ${bgColor}`}>
            <Icon className={`h-6 w-6 ${color}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Gauge Chart Component
function GaugeChart({
  value,
  maxValue = 100,
  title,
}: {
  value: number;
  maxValue?: number;
  title: string;
}) {
  const percentage = Math.min((value / maxValue) * 100, 100);
  const color = percentage > 80 ? 'text-green-600' : percentage > 50 ? 'text-yellow-600' : 'text-red-600';
  const bgColor = percentage > 80 ? 'bg-green-100' : percentage > 50 ? 'bg-yellow-100' : 'bg-red-100';

  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex flex-col items-center">
          <p className="text-sm text-muted-foreground mb-4">{title}</p>
          <div className={`w-32 h-32 rounded-full ${bgColor} flex items-center justify-center mb-2`}>
            <span className={`text-3xl font-bold ${color}`}>{Math.round(percentage)}%</span>
          </div>
          <Progress value={percentage} className="w-full max-w-48" />
        </div>
      </CardContent>
    </Card>
  );
}

// Module Status Card
function ModuleStatusCard({
  moduleName,
  status,
  count,
  lastUpdated,
}: {
  moduleName: string;
  status: 'healthy' | 'warning' | 'error';
  count: number;
  lastUpdated: string;
}) {
  const statusConfig = {
    healthy: {
      color: 'text-green-600',
      bgColor: 'bg-green-100',
      borderColor: 'border-green-200',
      icon: CheckCircle,
      label: '正常',
    },
    warning: {
      color: 'text-yellow-600',
      bgColor: 'bg-yellow-100',
      borderColor: 'border-yellow-200',
      icon: AlertTriangle,
      label: '警告',
    },
    error: {
      color: 'text-red-600',
      bgColor: 'bg-red-100',
      borderColor: 'border-red-200',
      icon: XCircle,
      label: '错误',
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <Card className={`border-2 ${config.borderColor}`}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-semibold capitalize">{moduleName}</h4>
          <Badge className={`${config.bgColor} ${config.color}`}>
            {config.label}
          </Badge>
        </div>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1">
            <Database className="h-4 w-4" />
            <span>{count} 条记录</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="h-4 w-4" />
            <span>{new Date(lastUpdated).toLocaleString('zh-CN')}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          <Icon className={`h-5 w-5 ${config.color}`} />
        </div>
      </CardContent>
    </Card>
  );
}

// History Log Component
function HistoryLog({ history }: { history: DataHistoryRecord[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          操作日志
        </CardTitle>
        <CardDescription>最近的数据操作记录</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="h-80">
          <div className="p-4 space-y-2">
            {history.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">暂无操作记录</p>
            ) : (
              history.map((record) => (
                <div
                  key={record.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className={record.success ? 'text-green-600' : 'text-red-600'}>
                      {record.success ? <CheckCircle className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                    </div>
                    <div>
                      <p className="font-medium capitalize">
                        {record.module} - {record.action}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(record.timestamp).toLocaleString('zh-CN')}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{record.recordCount} 条记录</p>
                    {record.error && (
                      <p className="text-xs text-red-600 mt-1 max-w-64 truncate">
                        {record.error}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}

// Alert Notification
function AlertNotification({ alerts }: { alerts: Array<{ id: string; type: 'error' | 'warning'; message: string; timestamp: string }> }) {
  if (alerts.length === 0) return null;

  return (
    <div className="mb-6 space-y-2">
      {alerts.map((alert) => (
        <Alert
          key={alert.id}
          variant={alert.type === 'error' ? 'destructive' : 'default'}
          className="animate-in slide-in-from-top"
        >
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            {alert.type === 'error' ? '错误' : '警告'} - {new Date(alert.timestamp).toLocaleTimeString('zh-CN')}
          </AlertTitle>
          <AlertDescription>{alert.message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

// Main Monitoring Page
export default function MonitoringPage() {
  const [metrics, setMetrics] = useState<DataMetrics>(persistence.getMetrics());
  const [history, setHistory] = useState<DataHistoryRecord[]>(persistence.getHistory(100));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [alerts, setAlerts] = useState<Array<{ id: string; type: 'error' | 'warning'; message: string; timestamp: string }>>([]);

  // Generate chart data
  const trendData = useMemo(() => {
    const data: Array<{ time: string; updates: number; errors: number }> = [];
    const now = new Date();
    
    for (let i = 23; i >= 0; i--) {
      const time = new Date(now.getTime() - i * 3600000);
      const updatesThisHour = history.filter(h => {
        const hTime = new Date(h.timestamp);
        return Math.abs(time.getTime() - hTime.getTime()) < 3600000;
      }).length;
      
      data.push({
        time: time.getHours() + ':00',
        updates: updatesThisHour,
        errors: history.filter(h => {
          const hTime = new Date(h.timestamp);
          return !h.success && Math.abs(time.getTime() - hTime.getTime()) < 3600000;
        }).length,
      });
    }
    return data;
  }, [history]);

  const moduleData = useMemo(() => {
    return Object.entries(metrics.modules).map(([name, data]) => ({
      name: name,
      value: data.count,
      status: data.status,
    }));
  }, [metrics]);

  const pieChartData = useMemo(() => {
    const total = moduleData.reduce((sum, m) => sum + m.value, 0) || 1;
    return moduleData.map((m) => ({
      name: m.name,
      value: Math.round((m.value / total) * 100),
      status: m.status,
    }));
  }, [moduleData]);

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

  const refreshData = useCallback(() => {
    setIsRefreshing(true);
    try {
      const newMetrics = persistence.getMetrics();
      const newHistory = persistence.getHistory(100);
      setMetrics(newMetrics);
      setHistory(newHistory);

      const newAlerts: typeof alerts = [];
      if (newMetrics.errors > 0) {
        newAlerts.push({
          id: 'errors',
          type: 'error',
          message: `检测到 ${newMetrics.errors} 个错误`,
          timestamp: new Date().toISOString(),
        });
      }

      Object.entries(newMetrics.modules).forEach(([name, data]) => {
        if (data.status === 'error') {
          newAlerts.push({
            id: `module-${name}`,
            type: 'error',
            message: `${name} 模块状态异常`,
            timestamp: data.lastUpdated,
          });
        }
      });

      setAlerts(newAlerts);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Auto refresh
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      refreshData();
    }, 5000);

    return () => clearInterval(interval);
  }, [autoRefresh, refreshData]);

  // Initial load
  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const totalRecords = Object.values(metrics.modules).reduce((sum, m) => sum + m.count, 0);
  const healthScore = Math.max(0, 100 - metrics.errors * 10);

  return (
    <MainLayout title="数据监控中心">
      <div className="p-6 space-y-6">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-3">
              <Activity className="h-8 w-8" />
              数据监控中心
            </h1>
            <p className="text-muted-foreground mt-1">
              实时监控系统各模块数据状态
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={autoRefresh ? 'text-green-600' : 'text-muted-foreground'}
            >
              <Bell className="h-4 w-4 mr-2" />
              {autoRefresh ? '自动刷新: 开' : '自动刷新: 关'}
            </Button>
            <Button
              onClick={refreshData}
              disabled={isRefreshing}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              立即刷新
            </Button>
          </div>
        </div>

        {/* Alerts */}
        <AlertNotification alerts={alerts} />

        {/* Overview Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <DashboardCard
            title="总数据更新次数"
            value={metrics.updateCount.toLocaleString()}
            icon={TrendingUp}
            color="text-blue-600"
            bgColor="bg-blue-100"
            subtitle={`最后更新: ${new Date(metrics.lastUpdated).toLocaleString('zh-CN')}`}
          />
          <DashboardCard
            title="总记录数"
            value={totalRecords.toLocaleString()}
            icon={Database}
            color="text-green-600"
            bgColor="bg-green-100"
            trend="up"
            trendValue="+12%"
          />
          <DashboardCard
            title="错误数"
            value={metrics.errors}
            icon={XCircle}
            color={metrics.errors > 0 ? 'text-red-600' : 'text-gray-600'}
            bgColor={metrics.errors > 0 ? 'bg-red-100' : 'bg-gray-100'}
            trend={metrics.errors > 0 ? 'up' : 'neutral'}
            trendValue={metrics.errors > 0 ? `${metrics.errors} 个` : '正常'}
          />
          <DashboardCard
            title="模块健康度"
            value={`${healthScore}%`}
            icon={CheckCircle}
            color={healthScore >= 80 ? 'text-green-600' : healthScore >= 50 ? 'text-yellow-600' : 'text-red-600'}
            bgColor={healthScore >= 80 ? 'bg-green-100' : healthScore >= 50 ? 'bg-yellow-100' : 'bg-red-100'}
            trend={healthScore >= 80 ? 'neutral' : 'down'}
            trendValue={healthScore >= 80 ? '优秀' : '需要关注'}
          />
        </div>

        {/* Charts */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Line Chart - Update Trend */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                数据更新趋势
              </CardTitle>
              <CardDescription>过去24小时的数据更新情况</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <defs>
                      <linearGradient id="colorUpdates" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorErrors" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#EF4444" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="time" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="updates"
                      stroke="#3B82F6"
                      fillOpacity={1}
                      fill="url(#colorUpdates)"
                      name="更新次数"
                    />
                    <Area
                      type="monotone"
                      dataKey="errors"
                      stroke="#EF4444"
                      fillOpacity={1}
                      fill="url(#colorErrors)"
                      name="错误数"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Pie Chart - Module Distribution */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart className="h-5 w-5" />
                数据分布
              </CardTitle>
              <CardDescription>各模块数据占比</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [`${value}%`, '占比']} />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Gauges */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <GaugeChart value={totalRecords} maxValue={10000} title="数据完整度" />
          <GaugeChart value={healthScore} maxValue={100} title="系统健康度" />
          <GaugeChart value={Object.values(metrics.modules).filter(m => m.status === 'healthy').length} maxValue={Object.keys(metrics.modules).length} title="健康模块数" />
          <GaugeChart value={totalRecords - history.filter(h => !h.success).length} maxValue={totalRecords || 1} title="数据一致性" />
        </div>

        {/* Module Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              模块状态监控
            </CardTitle>
            <CardDescription>各功能模块的数据状态</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Object.entries(metrics.modules).map(([name, data]) => (
                <ModuleStatusCard
                  key={name}
                  moduleName={name}
                  status={data.status}
                  count={data.count}
                  lastUpdated={data.lastUpdated}
                />
              ))}
              {Object.keys(metrics.modules).length === 0 && (
                <div className="col-span-full text-center py-8 text-muted-foreground">
                  暂无模块数据，开始使用系统功能后会自动显示
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* History */}
        <HistoryLog history={history} />
      </div>
    </MainLayout>
  );
}
