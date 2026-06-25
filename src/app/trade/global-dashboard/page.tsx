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
} from "lucide-react";
import { useState, useMemo } from "react";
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

const monthlyRevenueData = [
  { month: "1月", revenue: 120000, orders: 85 },
  { month: "2月", revenue: 98000, orders: 72 },
  { month: "3月", revenue: 150000, orders: 98 },
  { month: "4月", revenue: 180000, orders: 120 },
  { month: "5月", revenue: 165000, orders: 110 },
  { month: "6月", revenue: 210000, orders: 145 },
];

const countrySalesData = [
  { name: "美国", value: 45, color: "#3b82f6" },
  { name: "中国", value: 38, color: "#ef4444" },
  { name: "德国", value: 28, color: "#10b981" },
  { name: "英国", value: 22, color: "#f59e0b" },
  { name: "日本", value: 20, color: "#8b5cf6" },
  { name: "其他", value: 25, color: "#64748b" },
];

const regionDistributionData = [
  { name: "北美", value: 45, color: "#3b82f6" },
  { name: "欧洲", value: 35, color: "#10b981" },
  { name: "亚太", value: 30, color: "#f59e0b" },
  { name: "南美", value: 12, color: "#8b5cf6" },
  { name: "中东", value: 8, color: "#ec4899" },
];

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

  const stats = useMemo(() => {
    const monthsMap: Record<string, number> = {
      "1month": 1,
      "3months": 3,
      "6months": 6,
      "12months": 12,
    };
    const months = monthsMap[timeRange] || 6;
    const filteredData = monthlyRevenueData.slice(-months);
    
    const totalRevenue = filteredData.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrders = filteredData.reduce((sum, item) => sum + item.orders, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    
    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      growthRate: 12.5,
      countries: 10,
    };
  }, [timeRange]);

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
                <Globe3D onCountrySelect={setSelectedCountry} />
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
