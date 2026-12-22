"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PieChart as PieChartIcon,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  BarChart3,
  Sparkles,
} from "lucide-react";
import { useState, useMemo, useCallback, useEffect } from "react";
import {
  calculateMetrics,
  filterOrdersByTimeRange,
  filterRevenueByTimeRange,
  detectWarnings,
  timeRangeLabels,
  buildAISummary,
  type TimeGranularity,
  type AnalysisWarning,
  type TradeSummaryForAI,
  type TradeDataSet,
} from "@/lib/trade-data";
import { exportDashboardReport } from "@/lib/export-utils";
import { toast } from "sonner";
import { AnalysisPanel } from "@/components/trade/AnalysisPanel";
import { Database, Loader2 } from "lucide-react";

// ============ 页面组件 ============

interface LiveCounts {
  customers: number;
  products: number;
  orders: number;
  suppliers: number;
}

export default function TradeDashboardPage() {
  const [timeRange, setTimeRange] = useState<TimeGranularity>("6m");
  const [showAIAnalysis, setShowAIAnalysis] = useState(false);
  // Phase 3: 捕获 AI 分析结果供导出使用
  const [aiAnalysisResult, setAiAnalysisResult] = useState<{
    structured: {
      overallRisk: "low" | "medium" | "high";
      riskSummary: string;
      keyInsight: string;
      topRecommendations: string[];
      dimensionScores: { revenue: number; customer: number; product: number; supplyChain: number };
    };
    analysisText: string;
    warnings: AnalysisWarning[];
    summary: TradeSummaryForAI;
  } | null>(null);

  // 实时数据库计数
  const [liveCounts, setLiveCounts] = useState<LiveCounts | null>(null);
  const [liveStats, setLiveStats] = useState<any>(null);

  useEffect(() => {
    const fetchLive = async () => {
      try {
        const res = await fetch("/api/trade/dashboard-data");
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setLiveCounts(data.counts);
            setLiveStats(data.stats);
          }
        }
      } catch (e) {
        console.error("[Dashboard] 加载实时数据失败:", e);
        toast.error("实时数据加载失败，正在使用本地缓存数据");
      }
    };
    fetchLive();
    const interval = setInterval(fetchLive, 10000);

    const handleVisibility = () => {
      if (!document.hidden) fetchLive();
    };
    const handleFocus = () => fetchLive();

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const handleAnalysisComplete = useCallback((result: {
    structured: {
      overallRisk: "low" | "medium" | "high";
      riskSummary: string;
      keyInsight: string;
      topRecommendations: string[];
      dimensionScores: { revenue: number; customer: number; product: number; supplyChain: number };
    };
    analysisText: string;
    warnings: AnalysisWarning[];
    summary: TradeSummaryForAI;
  }) => {
    setAiAnalysisResult(result);
  }, []);

  // 获取数据
  const [dataSet, setDataSet] = useState<TradeDataSet | null>(null);
  const [dataLoading, setDataLoading] = useState(true);

  const fetchDataSet = useCallback(async () => {
    try {
      const res = await fetch("/api/trade/data-set");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setDataSet(json.data);
        }
      }
    } catch (e) {
      console.error("[Dashboard] Failed to fetch data set:", e);
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDataSet();
    const interval = setInterval(fetchDataSet, 10000);

    const handleVisibility = () => {
      if (!document.hidden) fetchDataSet();
    };
    const handleFocus = () => fetchDataSet();

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [fetchDataSet]);
  const filteredOrders = useMemo(
    () => (dataSet ? filterOrdersByTimeRange(dataSet.orders, timeRange) : []),
    [dataSet, timeRange]
  );
  const filteredRevenue = useMemo(
    () => (dataSet ? filterRevenueByTimeRange(dataSet.revenueSeries, timeRange) : []),
    [dataSet, timeRange]
  );
  const metrics = useMemo(
    () =>
      dataSet
        ? calculateMetrics(dataSet, timeRange)
        : {
            totalRevenue: 0,
            totalCost: 0,
            totalProfit: 0,
            grossMargin: 0,
            totalOrders: 0,
            avgOrderValue: 0,
            activeCustomers: 0,
            newCustomers: 0,
            churnedCustomers: 0,
            returnRate: 0,
            overdueAR: 0,
            supplierFulfillment: 0,
            inventoryTurnover: 0,
            momGrowth: 0,
            yoyGrowth: 0,
            riskLevel: "low" as const,
          },
    [dataSet, timeRange]
  );
  const warnings = useMemo(
    () => (dataSet ? detectWarnings(dataSet, metrics) : []),
    [dataSet, metrics]
  );

  // 产品排行
  const productRanking = useMemo(() => {
    const map: Record<string, { name: string; value: number; percentage: number }> = {};
    filteredOrders.forEach((o) => {
      if (!map[o.productId]) {
        map[o.productId] = { name: o.productName, value: 0, percentage: 0 };
      }
      map[o.productId].value += o.totalAmount;
    });
    const total = Object.values(map).reduce((sum, p) => sum + p.value, 0);
    return Object.values(map)
      .map((p) => ({ ...p, percentage: total > 0 ? Math.round((p.value / total) * 100) : 0 }))
      .sort((a, b) => b.value - a.value);
  }, [filteredOrders]);

  // 区域分布
  const regionDistribution = useMemo(() => {
    const map: Record<string, number> = {};
    filteredOrders.forEach((o) => {
      map[o.region] = (map[o.region] || 0) + o.totalAmount;
    });
    const total = Object.values(map).reduce((sum, v) => sum + v, 0);
    const colors = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];
    return Object.entries(map).map(([name, value], i) => ({
      name,
      value: total > 0 ? Math.round((value / total) * 100) : 0,
      color: colors[i % colors.length],
    }));
  }, [filteredOrders]);

  // 最近订单
  const recentOrders = useMemo(
    () =>
      [...filteredOrders]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 5),
    [filteredOrders]
  );

  const maxRevenue = Math.max(...filteredRevenue.map((d) => d.revenue), 1);

  // ============ 导出处理 ============

  const handleExportReport = async () => {
    if (!dataSet) return;
    try {
      toast.loading("正在生成报告...", { id: "export-report" });
      // 构建 AI 分析摘要（基于数据）
      const aiSummary = buildAISummary(dataSet, timeRange);
      await exportDashboardReport({
        stats: {
          totalRevenue: metrics.totalRevenue,
          totalOrders: metrics.totalOrders,
          avgOrderValue: metrics.avgOrderValue,
          growthRate: metrics.momGrowth,
        },
        monthlyRevenue: filteredRevenue.map((d) => ({
          month: d.date,
          revenue: d.revenue,
          orders: d.orders,
        })),
        regionData: regionDistribution,
        productSales: productRanking,
        recentOrders: recentOrders.map((o) => ({
          id: o.id,
          customer: dataSet.customers.find((c) => c.id === o.customerId)?.name || o.customerId,
          amount: o.totalAmount,
          status: o.status,
          date: o.date.split("T")[0],
        })),
        // Phase 3: 扩展导出 — 数据摘要（始终包含）
        _aiSummary: aiSummary,
        _warnings: warnings,
        // Phase 3: AI 真实分析结果（仅在完成分析后包含）
        _analysisResult: aiAnalysisResult?.structured,
        _analysisText: aiAnalysisResult?.analysisText,
      });
      toast.success("报告导出成功！", { id: "export-report" });
    } catch (error) {
      console.error("导出报告失败:", error);
      toast.error("报告导出失败，请重试", { id: "export-report" });
    }
  };

  // ============ 状态标签 ============

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "已发货":
        return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-200">已发货</Badge>;
      case "处理中":
        return <Badge className="bg-yellow-100 text-yellow-700 hover:bg-yellow-200">处理中</Badge>;
      case "已确认":
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-200">已确认</Badge>;
      case "已付款":
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-200">已付款</Badge>;
      case "已送达":
        return <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-200">已送达</Badge>;
      case "已取消":
        return <Badge className="bg-red-100 text-red-700 hover:bg-red-200">已取消</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getPaymentBadge = (status: string) => {
    switch (status) {
      case "已付款":
        return <Badge className="bg-green-100 text-green-700 text-xs">已付款</Badge>;
      case "未付款":
        return <Badge className="bg-red-100 text-red-700 text-xs">未付款</Badge>;
      case "已退款":
        return <Badge className="bg-gray-100 text-gray-600 text-xs">已退款</Badge>;
      default:
        return <Badge className="text-xs">{status}</Badge>;
    }
  };

  // ============ 渲染 ============

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        {/* 头部 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <PieChartIcon className="h-7 w-7" />
              外贸业务分析
            </h1>
            <p className="text-muted-foreground mt-1">
              实时监控业务数据，洞察增长趋势
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select
              value={timeRange}
              onValueChange={(v) => setTimeRange(v as TimeGranularity)}
            >
              <SelectTrigger className="w-36">
                <SelectValue placeholder="时间范围" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1h">最近1小时</SelectItem>
                <SelectItem value="1d">今天</SelectItem>
                <SelectItem value="1w">本周</SelectItem>
                <SelectItem value="1m">本月</SelectItem>
                <SelectItem value="3m">最近3个月</SelectItem>
                <SelectItem value="6m">最近6个月</SelectItem>
                <SelectItem value="1y">最近1年</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              onClick={handleExportReport}
              className="flex items-center gap-2"
            >
              <Download className="h-4 w-4" />
              导出报告
            </Button>
          </div>
        </div>

        {/* KPI 卡片 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总营收</p>
                  <p className="text-2xl font-bold mt-1">
                    ${(metrics.totalRevenue / 1000).toFixed(1)}K
                  </p>
                  <div
                    className={`flex items-center gap-1 mt-2 ${
                      metrics.momGrowth >= 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {metrics.momGrowth >= 0 ? (
                      <ArrowUpRight className="h-4 w-4" />
                    ) : (
                      <ArrowDownRight className="h-4 w-4" />
                    )}
                    <span className="text-sm">{metrics.momGrowth}%</span>
                    <span className="text-xs text-muted-foreground">环比</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                  <DollarSign className="h-6 w-6 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">订单数量</p>
                  <p className="text-2xl font-bold mt-1">{metrics.totalOrders}</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">{metrics.yoyGrowth}%</span>
                    <span className="text-xs text-muted-foreground">同比</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                  <ShoppingCart className="h-6 w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">毛利率</p>
                  <p className="text-2xl font-bold mt-1">{metrics.grossMargin}%</p>
                  <div className="flex items-center gap-1 mt-2 text-muted-foreground">
                    <span className="text-sm">
                      客单价 ${metrics.avgOrderValue.toLocaleString()}
                    </span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center">
                  <TrendingUp className="h-6 w-6 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">活跃客户</p>
                  <p className="text-2xl font-bold mt-1">{metrics.activeCustomers}</p>
                  <div className="flex items-center gap-1 mt-2">
                    <span className="text-xs text-green-600">
                      +{metrics.newCustomers} 新增
                    </span>
                    {metrics.churnedCustomers > 0 && (
                      <span className="text-xs text-red-600">
                        -{metrics.churnedCustomers} 流失
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-orange-100 flex items-center justify-center">
                  <Users className="h-6 w-6 text-orange-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 预警横幅 */}
        {warnings.length > 0 && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
            <Sparkles className="h-4 w-4 text-amber-500 flex-shrink-0" />
            <p className="text-sm text-amber-800">
              检测到 {warnings.length} 条预警信号——
              {warnings.slice(0, 2).map((w, i) => (
                <span key={i}>
                  {i > 0 && "；"}
                  {w.message}
                </span>
              ))}
              {warnings.length > 2 && ` 等${warnings.length}条`}
              。建议使用 AI 分析深入诊断。
            </p>
            {!showAIAnalysis && (
              <Button
                size="sm"
                variant="outline"
                className="ml-auto flex-shrink-0 border-amber-300 text-amber-700 hover:bg-amber-100"
                onClick={() => setShowAIAnalysis(true)}
              >
                <Sparkles className="h-3 w-3 mr-1" />
                AI 分析
              </Button>
            )}
          </div>
        )}

        {/* 图表区域 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                营收趋势
              </CardTitle>
              <CardDescription>
                {timeRangeLabels[timeRange]}的营收变化
              </CardDescription>
            </CardHeader>
            <CardContent>
              {filteredRevenue.length > 0 ? (
                <div className="space-y-4">
                  {filteredRevenue.map((item) => (
                    <div key={item.date}>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm font-medium">{item.date}</span>
                        <span className="text-sm text-muted-foreground">
                          ${(item.revenue / 1000).toFixed(0)}K / {item.orders} 单
                        </span>
                      </div>
                      <div className="h-8 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500"
                          style={{ width: `${(item.revenue / maxRevenue) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  当前时间范围无月度营收数据
                  <br />
                  请选择"本月"或更长的时间范围查看趋势
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>区域销售分布</CardTitle>
              <CardDescription>按地区的销售占比</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {regionDistribution.length > 0 ? (
                <>
                  {regionDistribution.map((item) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="flex-1 text-sm">{item.name}</span>
                      <span className="text-sm font-medium">{item.value}%</span>
                    </div>
                  ))}
                  <div className="mt-4 pt-4 border-t">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">总计</span>
                      <span className="font-medium">
                        {regionDistribution.reduce((s, r) => s + r.value, 0)}%
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  当前时间范围无区域数据
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 产品 + 订单 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>产品销售排行</CardTitle>
              <CardDescription>热销产品销售额</CardDescription>
            </CardHeader>
            <CardContent>
              {productRanking.length > 0 ? (
                <div className="space-y-3">
                  {productRanking.map((item, index) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                          index === 0
                            ? "bg-yellow-100 text-yellow-700"
                            : index === 1
                            ? "bg-gray-100 text-gray-600"
                            : index === 2
                            ? "bg-orange-100 text-orange-700"
                            : "bg-gray-50 text-gray-500"
                        }`}
                      >
                        {index + 1}
                      </div>
                      <span className="flex-1 text-sm">{item.name}</span>
                      <span className="text-sm font-medium">
                        ${(item.value / 1000).toFixed(1)}K
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  当前时间范围无产品数据
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>最近订单</CardTitle>
                <CardDescription>最新的订单动态</CardDescription>
              </div>
              <Button variant="ghost" size="sm">
                查看全部
              </Button>
            </CardHeader>
            <CardContent>
              {recentOrders.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>订单号</TableHead>
                      <TableHead>客户</TableHead>
                      <TableHead>金额</TableHead>
                      <TableHead>状态</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell className="font-medium">{order.id}</TableCell>
                        <TableCell>
                          {dataSet?.customers.find((c) => c.id === order.customerId)
                            ?.name || order.customerId}
                        </TableCell>
                        <TableCell>
                          ${order.totalAmount.toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {getStatusBadge(order.status)}
                            {getPaymentBadge(order.paymentStatus)}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  当前时间范围无订单数据
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* AI 分析面板 */}
        <div className="border-t pt-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" />
                AI 智能分析
              </h2>
              <p className="text-sm text-muted-foreground">
                从营收、客户、产品、供应链四个维度深度解读业务数据
              </p>
            </div>
            {!showAIAnalysis && (
              <Button
                onClick={() => setShowAIAnalysis(true)}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                开始 AI 分析
              </Button>
            )}
          </div>
          {showAIAnalysis && <AnalysisPanel timeRange={timeRange} onAnalysisComplete={handleAnalysisComplete} />}
        </div>
      </div>
    </MainLayout>
  );
}
