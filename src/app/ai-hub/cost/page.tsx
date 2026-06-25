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
import { 
  DollarSign, TrendingDown, Lightbulb, Loader2, Download, 
  CheckCircle, ArrowRight, Zap, Settings 
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CostSummary {
  totalCost: number;
  currentMonthCost: number;
  costSavingsRate: number;
  totalSaved: number;
  avgCostPerRequest: number;
  avgCostPer1kTokens: number;
}

interface MonthlyTrend {
  date: string;
  cost: number;
  requests: number;
  tokens: number;
}

interface ModelCost {
  modelId: string;
  modelName: string;
  provider: string;
  cost: number;
  requests: number;
  percentage: number;
}

interface OptimizationTip {
  id: string;
  title: string;
  description: string;
  potentialSaving: number;
  status: 'enabled' | 'suggested' | 'pending';
  impact: 'high' | 'medium' | 'low';
  category: string;
}

const statusLabels: Record<string, string> = {
  enabled: '已启用',
  suggested: '推荐',
  pending: '待应用',
};

const statusColors: Record<string, string> = {
  enabled: 'bg-green-500/10 text-green-600 border-green-200',
  suggested: 'bg-blue-500/10 text-blue-600 border-blue-200',
  pending: 'bg-amber-500/10 text-amber-600 border-amber-200',
};

export default function CostPage() {
  const [summary, setSummary] = useState<CostSummary | null>(null);
  const [monthlyTrend, setMonthlyTrend] = useState<MonthlyTrend[]>([]);
  const [modelCost, setModelCost] = useState<ModelCost[]>([]);
  const [optimizationTips, setOptimizationTips] = useState<OptimizationTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('7d');
  const { toast } = useToast();
  
  useEffect(() => {
    fetchCostData();
  }, []);
  
  async function fetchCostData() {
    try {
      const res = await fetch('/api/ai-hub/cost');
      const data = await res.json();
      if (data.success) {
        setSummary(data.summary);
        setMonthlyTrend(data.monthlyTrend);
        setModelCost(data.modelCostDistribution);
        setOptimizationTips(data.optimizationTips);
      }
    } catch (error) {
      console.error('Failed to fetch cost data:', error);
      toast({
        title: "获取成本数据失败",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }
  
  async function applyTip(tipId: string) {
    try {
      const res = await fetch('/api/ai-hub/cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply-tip', tipId }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "优化建议已应用",
          description: data.message,
        });
        fetchCostData();
      }
    } catch (error) {
      toast({
        title: "应用失败",
        variant: "destructive",
      });
    }
  }
  
  async function disableTip(tipId: string) {
    try {
      const res = await fetch('/api/ai-hub/cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disable-tip', tipId }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "优化建议已禁用",
          description: data.message,
        });
        fetchCostData();
      }
    } catch (error) {
      toast({
        title: "禁用失败",
        variant: "destructive",
      });
    }
  }
  
  async function exportCost() {
    try {
      const res = await fetch('/api/ai-hub/cost?action=export');
      const data = await res.json();
      
      if (data.success) {
        const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cost-report-${new Date().toISOString().split('T')[0]}.json`;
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
    <MainLayout title="成本分析">
      <div className="space-y-6">
        {/* 顶部工具栏 */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-muted-foreground" />
            <span className="text-muted-foreground">成本分析与优化</span>
          </div>
          <Button variant="outline" className="gap-2" onClick={exportCost}>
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
                  <p className="text-2xl font-bold">¥{summary?.totalCost?.toLocaleString() || 0}</p>
                  <p className="text-sm text-muted-foreground">总成本</p>
                </div>
                <DollarSign className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">¥{summary?.currentMonthCost?.toLocaleString() || 0}</p>
                  <p className="text-sm text-muted-foreground">本月成本</p>
                </div>
                <TrendingDown className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{summary?.costSavingsRate || 0}%</p>
                  <p className="text-sm text-muted-foreground">成本节约率</p>
                </div>
                <Badge variant="secondary" className="bg-green-500/10 text-green-600">
                  同比下降
                </Badge>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">¥{summary?.totalSaved || 0}</p>
                  <p className="text-sm text-muted-foreground">累计节省</p>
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
            {/* 成本趋势 */}
            <Card>
              <CardHeader>
                <CardTitle>月度成本趋势</CardTitle>
                <CardDescription>近12个月成本变化</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {monthlyTrend.slice(-6).map((month) => (
                    <div key={month.date} className="flex items-center gap-4">
                      <span className="w-16 text-sm text-muted-foreground">{month.date}</span>
                      <div className="flex-1 h-6 bg-muted/30 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${(month.cost / Math.max(...monthlyTrend.map(m => m.cost))) * 100}%` }}
                        />
                      </div>
                      <span className="w-20 text-right text-sm font-medium">
                        ¥{month.cost.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* 模型成本分布 */}
            <Card>
              <CardHeader>
                <CardTitle>模型成本分布</CardTitle>
                <CardDescription>各模型成本占比</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {modelCost.map((model, idx) => {
                    const colors = ['bg-blue-500', 'bg-green-500', 'bg-amber-500', 'bg-purple-500'];
                    return (
                      <div key={model.modelId} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>{model.modelName}</span>
                          <span className="text-muted-foreground">
                            ¥{model.cost.toLocaleString()} · {model.percentage.toFixed(1)}%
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

            {/* 成本优化建议 */}
            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  <CardTitle>成本优化建议</CardTitle>
                </div>
                <CardDescription>智能分析并给出成本优化方案</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2">
                  {optimizationTips.map((tip) => (
                    <div
                      key={tip.id}
                      className="p-4 rounded-lg border bg-card hover:bg-accent/5 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <h4 className="font-medium">{tip.title}</h4>
                        <Badge variant="outline" className={statusColors[tip.status]}>
                          {statusLabels[tip.status]}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mb-3">
                        {tip.description}
                      </p>
                      <div className="flex items-center justify-between">
                        <span className="text-sm">
                          <span className="text-muted-foreground">预计节省:</span>{' '}
                          <span className="text-green-600 font-medium">¥{tip.potentialSaving}/月</span>
                        </span>
                        <div className="flex items-center gap-2">
                          {tip.status === 'enabled' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-destructive border-destructive/50 hover:bg-destructive/10"
                              onClick={() => disableTip(tip.id)}
                            >
                              禁用
                            </Button>
                          )}
                          {tip.status === 'enabled' && (
                            <div className="flex items-center gap-1 text-green-600 text-sm">
                              <CheckCircle className="h-4 w-4" />
                              已生效
                            </div>
                          )}
                          {tip.status !== 'enabled' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => applyTip(tip.id)}
                            >
                              应用
                              <ArrowRight className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
