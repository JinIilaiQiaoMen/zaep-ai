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
  Truck,
  ArrowUpRight,
  ArrowDownRight,
  Download,
} from "lucide-react";
import { useState, useMemo } from "react";
import { exportDashboardReport } from "@/lib/export-utils";
import { toast } from "sonner";

const monthlyRevenueData = [
  { month: "1月", revenue: 120000, orders: 85 },
  { month: "2月", revenue: 98000, orders: 72 },
  { month: "3月", revenue: 150000, orders: 98 },
  { month: "4月", revenue: 180000, orders: 120 },
  { month: "5月", revenue: 165000, orders: 110 },
  { month: "6月", revenue: 210000, orders: 145 },
];

const productSalesData = [
  { name: "智能无线耳机 Pro", value: 45000, percentage: 28 },
  { name: "便携充电宝", value: 32000, percentage: 20 },
  { name: "智能家居套装", value: 28000, percentage: 17 },
  { name: "防水运动手表", value: 35000, percentage: 22 },
  { name: "其他产品", value: 21000, percentage: 13 },
];

const regionData = [
  { name: "北美", value: 40, color: "#3b82f6" },
  { name: "欧洲", value: 30, color: "#10b981" },
  { name: "亚太", value: 20, color: "#f59e0b" },
  { name: "其他", value: 10, color: "#8b5cf6" },
];

const recentOrders = [
  { id: "ORD-2024-0010", customer: "Global Tech Inc.", amount: 12500, status: "已发货", date: "2024-03-15" },
  { id: "ORD-2024-0009", customer: "深圳电子贸易公司", amount: 8900, status: "处理中", date: "2024-03-14" },
  { id: "ORD-2024-0008", customer: "EuroCommerce Ltd.", amount: 15600, status: "已付款", date: "2024-03-13" },
  { id: "ORD-2024-0007", customer: "香港环球进出口", amount: 6700, status: "已送达", date: "2024-03-12" },
];

export default function TradeDashboardPage() {
  const [timeRange, setTimeRange] = useState("6months");

  const stats = useMemo(() => {
    const totalRevenue = monthlyRevenueData.reduce((sum, item) => sum + item.revenue, 0);
    const totalOrders = monthlyRevenueData.reduce((sum, item) => sum + item.orders, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const growthRate = 12.5;

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      growthRate,
    };
  }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "已发货":
        return <Badge className="bg-blue-100 text-blue-700">已发货</Badge>;
      case "处理中":
        return <Badge className="bg-yellow-100 text-yellow-700">处理中</Badge>;
      case "已付款":
        return <Badge className="bg-green-100 text-green-700">已付款</Badge>;
      case "已送达":
        return <Badge className="bg-purple-100 text-purple-700">已送达</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const maxRevenue = Math.max(...monthlyRevenueData.map(d => d.revenue));

  const handleExportReport = async () => {
    try {
      toast.loading("正在生成报告...", { id: "export-report" });
      await exportDashboardReport({
        stats,
        monthlyRevenue: monthlyRevenueData,
        regionData,
        productSales: productSalesData,
        recentOrders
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
              <PieChartIcon className="h-7 w-7" />
              外贸业务分析
            </h1>
            <p className="text-muted-foreground mt-1">
              实时监控业务数据，洞察增长趋势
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
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总营收</p>
                  <p className="text-2xl font-bold mt-1">
                    ${(stats.totalRevenue / 1000).toFixed(1)}K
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

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">订单数量</p>
                  <p className="text-2xl font-bold mt-1">{stats.totalOrders}</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">8.2%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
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
                  <p className="text-sm text-muted-foreground">平均订单金额</p>
                  <p className="text-2xl font-bold mt-1">
                    ${stats.avgOrderValue.toFixed(0)}
                  </p>
                  <div className="flex items-center gap-1 mt-2 text-red-600">
                    <ArrowDownRight className="h-4 w-4" />
                    <span className="text-sm">2.1%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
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
                  <p className="text-2xl font-bold mt-1">156</p>
                  <div className="flex items-center gap-1 mt-2 text-green-600">
                    <ArrowUpRight className="h-4 w-4" />
                    <span className="text-sm">15.3%</span>
                    <span className="text-xs text-muted-foreground">vs 上月</span>
                  </div>
                </div>
                <div className="h-12 w-12 rounded-full bg-orange-100 flex items-center justify-center">
                  <Users className="h-6 w-6 text-orange-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>月度营收趋势</CardTitle>
              <CardDescription>最近6个月的营收变化</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {monthlyRevenueData.map((item) => (
                  <div key={item.month}>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium">{item.month}</span>
                      <span className="text-sm text-muted-foreground">${(item.revenue / 1000).toFixed(0)}K</span>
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>区域销售分布</CardTitle>
              <CardDescription>按地区的销售占比</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {regionData.map((item) => (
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
                  <span className="font-medium">100%</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>产品销售排行</CardTitle>
              <CardDescription>热销产品销售额</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {productSalesData.map((item, index) => (
                  <div key={item.name} className="flex items-center gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      index === 0 ? 'bg-yellow-100 text-yellow-700' :
                      index === 1 ? 'bg-gray-100 text-gray-600' :
                      index === 2 ? 'bg-orange-100 text-orange-700' :
                      'bg-gray-50 text-gray-500'
                    }`}>
                      {index + 1}
                    </div>
                    <span className="flex-1 text-sm">{item.name}</span>
                    <span className="text-sm font-medium">${(item.value / 1000).toFixed(1)}K</span>
                    <span className="text-xs text-muted-foreground">{item.percentage}%</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>最近订单</CardTitle>
                <CardDescription>最新的订单动态</CardDescription>
              </div>
              <Button variant="ghost" size="sm">查看全部</Button>
            </CardHeader>
            <CardContent>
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
                      <TableCell>{order.customer}</TableCell>
                      <TableCell>${order.amount.toLocaleString()}</TableCell>
                      <TableCell>{getStatusBadge(order.status)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
