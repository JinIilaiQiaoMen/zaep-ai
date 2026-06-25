"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BarChart3, TrendingUp, Zap, Loader2, Download, Calendar } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface UsageStats {
  totalRequests: number;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  avgLatency: number;
  successRate: number;
  cacheHitRate: number;
  costSaved: number;
}

interface DailyUsage {
  date: string;
  requests: number;
  tokens: number;
  latency: number;
  successRate: number;
}

interface ModelUsage {
  modelId: string;
  modelName: string;
  requests: number;
  tokens: number;
  percentage: number;
}

interface HourlyDistribution {
  hour: string;
  requests: number;
}

export default function UsagePage() {
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [dailyUsage, setDailyUsage] = useState<DailyUsage[]>([]);
  const [modelUsage, setModelUsage] = useState<ModelUsage[]>([]);
  const [hourlyDistribution, setHourlyDistribution] = useState<HourlyDistribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('7d');
  const { toast } = useToast();
  
  useEffect(() => {
    fetchUsageData();
  }, [dateRange]);
  
  async function fetchUsageData() {
    setLoading(true);
    try {
      const res = await fetch(`/api/ai-hub/usage?range=${dateRange}`);
      const data = await res.json();
      if (data.success) {
        setStats(data.summary);
        setDailyUsage(data.dailyUsage);
        setModelUsage(data.modelUsage);
        setHourlyDistribution(data.hourlyDistribution);
      }
    } catch (error) {
      console.error('Failed to fetch usage data:', error);
      toast({
        title: "获取用量数据失败",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }
  
  async function exportUsage() {
    try {
      const res = await fetch('/api/ai-hub/usage?action=export&range=' + dateRange);
      const data = await res.json();
      
      if (data.success) {
        const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `usage-${dateRange}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        toast({
          title: "导出成功",
        });
      }
    } catch (error) {
      toast({
        title: "导出失败",
        variant: "destructive",
      });
    }
  }

  return (
    <MainLayout title="用量统计">
      <div className="space-y-6">
        {/* 顶部工具栏 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Calendar className="h-5 w-5 text-muted-foreground" />
            <Select value={dateRange} onValueChange={setDateRange}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24h">最近24小时</SelectItem>
                <SelectItem value="7d">最近7天</SelectItem>
                <SelectItem value="30d">最近30天</SelectItem>
                <SelectItem value="90d">最近90天</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" className="gap-2" onClick={exportUsage}>
            <Download className="h-4 w-4" />
            导出报表
          </Button>
        </div>

        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.totalRequests ? stats.totalRequests.toLocaleString() : 0}</p>
                  <p className="text-sm text-muted-foreground">请求总数</p>
                </div>
                <BarChart3 className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.totalTokens ? `${(stats.totalTokens / 1000000).toFixed(1)}M` : '0'}</p>
                  <p className="text-sm text-muted-foreground">Token 总量</p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats?.successRate ? `${(stats.successRate * 100).toFixed(1)}%` : '0%'}</p>
                  <p className="text-sm text-muted-foreground">成功率</p>
                </div>
                <Badge variant="secondary" className="bg-green-500/10 text-green-600">
                  正常
                </Badge>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">¥{stats?.costSaved || 0}</p>
                  <p className="text-sm text-muted-foreground">缓存节省成本</p>
                </div>
                <Zap className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {/* 每日用量趋势 */}
            <Card>
              <CardHeader>
                <CardTitle>每日用量趋势</CardTitle>
                <CardDescription>请求量与 Token 使用趋势</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {(dailyUsage || []).slice(-7).map((day, idx) => {
                    const maxRequests = (dailyUsage || []).length > 0 
                      ? Math.max(...(dailyUsage || []).map(d => d.requests)) 
                      : 1;
                    return (
                      <div key={day.date} className="flex items-center gap-4">
                        <span className="w-20 text-sm text-muted-foreground">{day.date}</span>
                        <div className="flex-1 h-6 bg-muted/30 rounded-full overflow-hidden flex">
                          <div
                            className="h-full bg-blue-500"
                            style={{ width: `${(day.requests / maxRequests) * 100}%` }}
                          />
                        </div>
                        <span className="w-16 text-right text-sm">{day.requests.toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* 模型使用分布 */}
            <Card>
              <CardHeader>
                <CardTitle>模型使用分布</CardTitle>
                <CardDescription>各模型请求占比</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {(modelUsage || []).map((model, idx) => {
                    const colors = ['bg-blue-500', 'bg-green-500', 'bg-amber-500', 'bg-purple-500'];
                    return (
                      <div key={model.modelId} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>{model.modelName}</span>
                          <span className="text-muted-foreground">
                            {model.requests.toLocaleString()} 次 · {model.percentage.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-2 bg-muted/30 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${colors[idx % colors.length]}`}
                            style={{ width: `${model.percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* 时段分布 */}
            <Card>
              <CardHeader>
                <CardTitle>时段分布</CardTitle>
                <CardDescription>24小时请求量分布</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-12 gap-1 h-24">
                  {(hourlyDistribution || []).map((hour, idx) => {
                    const maxRequests = (hourlyDistribution || []).length > 0
                      ? Math.max(...(hourlyDistribution || []).map(h => h.requests))
                      : 1;
                    const height = maxRequests > 0 ? (hour.requests / maxRequests) * 100 : 0;
                    return (
                      <div
                        key={hour.hour}
                        className="flex flex-col items-center justify-end"
                      >
                        <div
                          className="w-full bg-blue-500 rounded-t"
                          style={{ height: `${height}%` }}
                        />
                        {idx % 3 === 0 && (
                          <span className="text-[10px] text-muted-foreground mt-1">
                            {hour.hour}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* 性能指标 */}
            <Card>
              <CardHeader>
                <CardTitle>性能指标</CardTitle>
                <CardDescription>关键性能数据</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between items-center p-3 bg-muted/30 rounded-lg">
                    <span className="text-muted-foreground">平均延迟</span>
                    <span className="font-semibold">{stats?.avgLatency || 0}ms</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-muted/30 rounded-lg">
                    <span className="text-muted-foreground">缓存命中率</span>
                    <span className="font-semibold">{stats?.cacheHitRate ? `${(stats.cacheHitRate * 100).toFixed(1)}%` : '0%'}</span>
                  </div>
                  <div className="flex justify-between items-center p-3 bg-muted/30 rounded-lg">
                    <span className="text-muted-foreground">输入/输出 Token</span>
                    <span className="font-semibold">
                      {stats?.inputTokens ? `${(stats.inputTokens / 1000).toFixed(0)}K` : '0'} / {stats?.outputTokens ? `${(stats.outputTokens / 1000).toFixed(0)}K` : '0'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
