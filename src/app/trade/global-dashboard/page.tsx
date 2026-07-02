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
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Globe,
  TrendingUp,
  DollarSign,
  Users,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  RefreshCw,
  MapPin,
  Download,
  Loader2,
} from "lucide-react";
import { useState, useMemo, useEffect, useCallback } from "react";
import { exportGlobalDashboardReport } from "@/lib/export-utils";
import { toast } from "sonner";
import dynamic from "next/dynamic";

const Globe3D = dynamic(() => import("@/components/trade/Globe3D"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-slate-900">
      <div className="text-white">加载3D地图...</div>
    </div>
  ),
});

const FALLBACK_REVENUE = [
  { month: "1月", revenue: 120000, orders: 85 },
  { month: "2月", revenue: 98000, orders: 72 },
  { month: "3月", revenue: 150000, orders: 98 },
  { month: "4月", revenue: 180000, orders: 120 },
  { month: "5月", revenue: 165000, orders: 110 },
  { month: "6月", revenue: 210000, orders: 145 },
];

const FALLBACK_COUNTRY = [
  { name: "美国", value: 45, color: "#3b82f6" },
  { name: "中国", value: 38, color: "#ef4444" },
  { name: "德国", value: 28, color: "#10b981" },
  { name: "英国", value: 22, color: "#f59e0b" },
  { name: "日本", value: 20, color: "#8b5cf6" },
  { name: "其他", value: 25, color: "#64748b" },
];

const FALLBACK_REGION = [
  { name: "美国", value: 45, color: "#3b82f6" },
  { name: "中国", value: 35, color: "#10b981" },
  { name: "日本", value: 30, color: "#f59e0b" },
  { name: "德国", value: 12, color: "#8b5cf6" },
  { name: "英国", value: 8, color: "#ec4899" },
];

const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  "中国": { lat: 35.8617, lng: 104.1954 },
  "美国": { lat: 37.0902, lng: -95.7129 },
  "日本": { lat: 36.2048, lng: 138.2529 },
  "德国": { lat: 51.1657, lng: 10.4515 },
  "英国": { lat: 55.3781, lng: -3.4360 },
  "法国": { lat: 46.2276, lng: 2.2137 },
  "韩国": { lat: 35.9078, lng: 127.7669 },
  "澳大利亚": { lat: -25.2744, lng: 133.7751 },
  "加拿大": { lat: 56.1304, lng: -106.3468 },
  "印度": { lat: 20.5937, lng: 78.9629 },
  "巴西": { lat: -14.2350, lng: -51.9253 },
  "俄罗斯": { lat: 61.5240, lng: 105.3188 },
};

interface CountryData {
  id: string;
  name: string;
  lat: number;
  lng: number;
  value: number;
  color: string;
  revenue: number;
  orders: number;
}

export default function GlobalDashboardPage() {
  const [timeRange, setTimeRange] = useState("6months");
  const [selectedCountry, setSelectedCountry] = useState<CountryData | null>(null);
  const [monthlyRevenueData, setMonthlyRevenueData] = useState(FALLBACK_REVENUE);
  const [countrySalesData, setCountrySalesData] = useState(FALLBACK_COUNTRY);
  const [regionDistributionData, setRegionDistributionData] = useState(FALLBACK_REGION);
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  const [regionDataList, setRegionDataList] = useState<any[]>([]);

  // 从统一 API 加载数据（SQLite 实时数据）
  const loadDashboardData = useCallback(async () => {
    try {
      const res = await fetch("/api/trade/dashboard-data");
      if (!res.ok) throw new Error("加载失败");
      const data = await res.json();
      if (data.success) {
        // 保存完整统计
        setDashboardStats(data.stats);
        
        // 销售数据 → 图表
        if (data.salesData && data.salesData.length > 0) {
          const months = ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"];
          setMonthlyRevenueData(
            data.salesData.slice(-12).map((d: any) => ({
              month: months[new Date(d.month + "-01").getMonth()] || d.month,
              revenue: d.revenue,
              orders: d.orders,
            }))
          );
        }
        
        // 区域数据 → 饼图
        if (data.regionData && data.regionData.length > 0) {
          const regionMapped = data.regionData.map((r: any) => ({
            name: r.name,
            value: r.percentage,
            color: r.color,
          }));
          setCountrySalesData(regionMapped);
          setRegionDistributionData(regionMapped);
          setRegionDataList(data.regionData);
        }
      }
    } catch (e) {
      console.error("加载仪表盘数据失败，使用示例数据:", e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
    // 每 10 秒自动刷新（确保实时反映 CRUD 变化）
    const interval = setInterval(loadDashboardData, 10000);

    const handleVisibility = () => {
      if (!document.hidden) loadDashboardData();
    };
    const handleFocus = () => loadDashboardData();

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadDashboardData]);

  const stats = useMemo(() => {
    const monthsMap: Record<string, number> = {
      "30days": 1,
      "90days": 3,
      "6months": 6,
      "1year": 12,
    };
    const months = monthsMap[timeRange] || 6;
    const filteredData = monthlyRevenueData.slice(-months);
    
    const totalRevenue = filteredData.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrders = filteredData.reduce((sum, item) => sum + item.orders, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    
    let growthRate = 0;
    if (filteredData.length >= 2) {
      const lastMonth = filteredData[filteredData.length - 1]?.revenue || 0;
      const prevMonth = filteredData[filteredData.length - 2]?.revenue || 0;
      if (prevMonth > 0) {
        growthRate = Math.round(((lastMonth - prevMonth) / prevMonth) * 1000) / 10;
      }
    }
    
    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      growthRate,
      countries: regionDataList.length || 0,
    };
  }, [timeRange, monthlyRevenueData, regionDataList]);

  const globeCountryData = useMemo<CountryData[]>(() => {
    if (!regionDataList || regionDataList.length === 0) return [];
    return regionDataList.map((r, i) => {
      const coords = COUNTRY_COORDS[r.name] || { lat: 0, lng: 0 };
      return {
        id: `region-${i}`,
        name: r.name,
        lat: coords.lat,
        lng: coords.lng,
        value: r.percentage,
        color: r.color,
        revenue: r.revenue || 0,
        orders: r.orders || 0,
      };
    });
  }, [regionDataList]);

  const getStatusBadge = (value: number) => {
    if (value >= 40) {
      return <Badge className="bg-blue-100 text-blue-700">高</Badge>;
    } else if (value >= 20) {
      return <Badge className="bg-green-100 text-green-700">中</Badge>;
    }
    return <Badge className="bg-gray-100 text-gray-700">低</Badge>;
  };

  const handleExportReport = async () => {
    try {
      toast.loading("正在生成报告...", { id: "export-report" });
      await exportGlobalDashboardReport({
        stats,
        countrySales: countrySalesData,
        regionDistribution: regionDistributionData,
        monthlyRevenue: monthlyRevenueData
      });
      toast.success("报告导出成功！", { id: "export-report" });
    } catch (error) {
      console.error("导出报告失败:", error);
      toast.error("报告导出失败，请重试", { id: "export-report" });
    }
  };

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Globe className="h-7 w-7" />
              全球业务看板
            </h1>
            <p className="text-muted-foreground mt-1">
              全球贸易数据3D可视化分析
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={timeRange} onValueChange={setTimeRange}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="时间范围" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30days">最近30天</SelectItem>
                <SelectItem value="90days">最近90天</SelectItem>
                <SelectItem value="6months">最近6个月</SelectItem>
                <SelectItem value="1year">最近1年</SelectItem>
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
            <Button variant="outline" className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4" />
              刷新
            </Button>
            <Button className="flex items-center gap-2">
              <Filter className="h-4 w-4" />
              筛选
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">全球营收</p>
                  <p className="text-2xl font-bold mt-1">
                    ${(stats.totalRevenue / 1000).toFixed(0)}K
                  </p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">{stats.growthRate}%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                  <DollarSign className="h-6 w-6 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">订单总数</p>
                  <p className="text-2xl font-bold mt-1">{stats.totalOrders}</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">8.2%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                  <Users className="h-6 w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">覆盖国家</p>
                  <p className="text-2xl font-bold mt-1">{stats.countries}</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">2</span>
                    <span className="text-xs text-muted-foreground">新增</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center">
                  <MapPin className="h-6 w-6 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">平均订单</p>
                  <p className="text-2xl font-bold mt-1">
                    ${stats.avgOrderValue.toFixed(0)}
                  </p>
                  <div className="flex items-center gap-1 mt-2 text-red-600">
                    <ArrowDownRight className="h-4 w-4" />
                    <span className="text-sm">2.1%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-orange-100 flex items-center justify-center">
                  <Activity className="h-6 w-6 text-orange-600" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-1">
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">增长趋势</p>
                  <p className="text-2xl font-bold mt-1">↑</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-sm">持续</span>
                    <span className="text-xs text-muted-foreground">增长</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-teal-100 flex items-center justify-center">
                  <TrendingUp className="h-6 w-6 text-teal-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2" style={{ height: "600px" }}>
            <CardHeader>
              <CardTitle>3D全球贸易地图</CardTitle>
              <CardDescription>点击国家查看详细数据</CardDescription>
            </CardHeader>
            <CardContent className="p-0 h-[520px] relative">
              <div className="absolute inset-0">
                <Globe3D data={globeCountryData} onCountrySelect={setSelectedCountry} />
              </div>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>区域分布</CardTitle>
                <CardDescription>按区域销售占比</CardDescription>
              </CardHeader>
              <CardContent className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={regionDistributionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {regionDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>国家排名</CardTitle>
                <CardDescription>销售额TOP 10国家</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {countrySalesData.slice(0, 5).map((country, index) => (
                  <div key={country.name} className="flex items-center gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                        index === 0
                          ? "bg-yellow-100 text-yellow-700"
                          : index === 1
                          ? "bg-gray-100 text-gray-700"
                          : index === 2
                          ? "bg-orange-100 text-orange-700"
                          : "bg-gray-50 text-gray-500"
                      }`}
                    >
                      {index + 1}
                    </div>
                    <span className="flex-1 text-sm">{country.name}</span>
                    <span className="text-sm font-medium">{country.value}%</span>
                    {getStatusBadge(country.value)}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>月度营收趋势</CardTitle>
              <CardDescription>最近6个月全球营收变化</CardDescription>
            </CardHeader>
            <CardContent className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRevenueData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip 
                    formatter={(value) => [`$${Number(value).toLocaleString()}`, "营收"]}
                  />
                  <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {selectedCountry ? `${selectedCountry.name} 详情` : "国家详情"}
              </CardTitle>
              <CardDescription>
                {selectedCountry 
                  ? `查看${selectedCountry.name}的详细业务数据` 
                  : "点击3D地图上的国家查看详情"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {selectedCountry ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-blue-50">
                      <p className="text-sm text-blue-600">营收</p>
                      <p className="text-xl font-bold text-blue-700">
                        ${(selectedCountry.revenue / 1000).toFixed(1)}K
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-green-50">
                      <p className="text-sm text-green-600">订单</p>
                      <p className="text-xl font-bold text-green-700">
                        {selectedCountry.orders}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-purple-50">
                      <p className="text-sm text-purple-600">占比</p>
                      <p className="text-xl font-bold text-purple-700">
                        {selectedCountry.value}%
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-orange-50">
                      <p className="text-sm text-orange-600">排名</p>
                      <p className="text-xl font-bold text-orange-700">
                        #{countrySalesData.findIndex(c => c.name === selectedCountry.name) + 1}
                      </p>
                    </div>
                  </div>
                  <Button 
                    className="w-full"
                    onClick={() => setSelectedCountry(null)}
                  >
                    清除选择
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <MapPin className="h-12 w-12 mb-3 opacity-50" />
                  <p>请点击3D地图上的国家</p>
                  <p className="text-sm mt-1">查看该国的详细业务数据</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
