/**
 * 外贸业务数据类型与纯计算函数库
 *
 * 仅包含类型定义和纯函数（无服务端依赖），可安全在 Client Component 中使用。
 * 数据获取请通过 API 路由：/api/trade/data-set
 */

// ============ 类型定义 ============

export type TimeGranularity = "1h" | "1d" | "1w" | "1m" | "3m" | "6m" | "1y";

export interface OrderItem {
  id: string;
  date: string; // ISO date string
  customerId: string;
  supplierId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  totalAmount: number;
  grossProfit: number;
  status: "处理中" | "已确认" | "已发货" | "已送达" | "已取消";
  paymentStatus: "未付款" | "已付款" | "已退款";
  region: string;
  isTestOrder: boolean;
}

export interface ProductItem {
  id: string;
  name: string;
  category: string;
  supplierIds: string[];
  price: number;
  cost: number;
  marginRate: number;
  stock: number;
  safetyStock: number;
  inTransit: number;
  totalSold: number;
  monthlySold: number;
  returnRate: number;
  status: "在售" | "下架";
  hotLabel: "爆款" | "热销" | "正常" | "滞销";
}

export interface CustomerItem {
  id: string;
  name: string;
  region: string;
  level: "VIP" | "Premium" | "Standard";
  annualRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  overdueCount: number;
  lastContactDate: string;
  status: "线索" | "意向" | "客户" | "流失";
  channel: string;
}

export interface SupplierItem {
  id: string;
  name: string;
  region: string;
  type: "原厂" | "贸易商" | "加工厂";
  rating: "S" | "A" | "B" | "C";
  fulfillmentRate: number;
  avgLeadTime: number;
  annualSupply: number;
  overdueCount: number;
  status: "活跃" | "待审核" | "暂停";
  riskLabel?: "供货稳定" | "高风险" | "低优先级";
}

export interface TimeSeriesPoint {
  date: string;
  revenue: number;
  orders: number;
  cost: number;
  profit: number;
}

export interface TradeDataSet {
  orders: OrderItem[];
  products: ProductItem[];
  customers: CustomerItem[];
  suppliers: SupplierItem[];
  revenueSeries: TimeSeriesPoint[];
}

export interface TradeMetrics {
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  grossMargin: number;
  totalOrders: number;
  avgOrderValue: number;
  activeCustomers: number;
  newCustomers: number;
  churnedCustomers: number;
  returnRate: number;
  overdueAR: number;
  supplierFulfillment: number;
  inventoryTurnover: number;
  momGrowth: number;
  yoyGrowth: number;
  riskLevel: "low" | "medium" | "high";
}

export interface AnalysisWarning {
  type: "payment" | "stock" | "supplier" | "customer";
  level: "warning" | "danger";
  message: string;
  detail?: string;
}

// ============ 映射辅助函数 ============

export function mapCountryToRegion(country: string): string {
  const map: Record<string, string> = {
    中国: "内地",
    中国香港: "中国香港",
    日本: "亚太",
    韩国: "亚太",
    美国: "北美",
    加拿大: "北美",
    英国: "欧洲",
    德国: "欧洲",
    法国: "欧洲",
  };
  return map[country] || "其他";
}

// ============ 时间标签 ============

export const timeRangeLabels: Record<TimeGranularity, string> = {
  "1h": "最近1小时",
  "1d": "今天",
  "1w": "本周",
  "1m": "本月",
  "3m": "最近3个月",
  "6m": "最近6个月",
  "1y": "最近1年",
};

// ============ 时间标签 ============

function getHoursAgo(range: TimeGranularity): number {
  switch (range) {
    case "1h":
      return 1;
    case "1d":
      return 24;
    case "1w":
      return 24 * 7;
    case "1m":
      return 24 * 30;
    case "3m":
      return 24 * 90;
    case "6m":
      return 24 * 180;
    case "1y":
      return 24 * 365;
  }
}

function getMonthsAgo(range: TimeGranularity): number {
  switch (range) {
    case "1h":
      return 0;
    case "1d":
      return 0;
    case "1w":
      return 0;
    case "1m":
      return 1;
    case "3m":
      return 3;
    case "6m":
      return 6;
    case "1y":
      return 12;
  }
}

function getReferenceDate(orders: OrderItem[] = []): Date {
  if (orders.length > 0) {
    const maxDate = orders.reduce((max, o) => {
      const d = new Date(o.date);
      return d > max ? d : max;
    }, new Date(0));
    if (maxDate.getTime() > 0) return maxDate;
  }
  return new Date();
}

export function filterOrdersByTimeRange(orders: OrderItem[], range: TimeGranularity): OrderItem[] {
  const now = getReferenceDate(orders);
  if (range === "1h" || range === "1d" || range === "1w") {
    const hoursAgo = getHoursAgo(range);
    const cutoff = new Date(now.getTime() - hoursAgo * 3600000);
    return orders.filter((o) => new Date(o.date) >= cutoff);
  }
  const monthsAgo = getMonthsAgo(range);
  const cutoffDate = new Date(now);
  cutoffDate.setMonth(cutoffDate.getMonth() - monthsAgo);
  return orders.filter((o) => new Date(o.date) >= cutoffDate);
}

export function filterRevenueByTimeRange(series: TimeSeriesPoint[], range: TimeGranularity): TimeSeriesPoint[] {
  if (range === "1h" || range === "1d" || range === "1w") return [];
  const monthsAgo = getMonthsAgo(range);
  return series.slice(-monthsAgo);
}

// ============ 指标计算 ============

export function calculateMetrics(dataSet: TradeDataSet, range: TimeGranularity): TradeMetrics {
  const filteredOrders = filterOrdersByTimeRange(dataSet.orders, range);
  const filteredRevenue = filterRevenueByTimeRange(dataSet.revenueSeries, range);

  // 基本统计
  const totalRevenue = filteredOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalCost = filteredOrders.reduce((sum, o) => sum + o.unitCost * o.quantity, 0);
  const totalProfit = filteredOrders.reduce((sum, o) => sum + o.grossProfit, 0);
  const totalRealOrders = filteredOrders.filter((o) => !o.isTestOrder && o.status !== "已取消");
  const avgOrderValue = totalRealOrders.length > 0 ? totalRevenue / totalRealOrders.length : 0;
  const grossMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  // 客户统计
  const activeCustomerIds = new Set(filteredOrders.map((o) => o.customerId));
  const allCustomerIds = new Set(dataSet.customers.filter((c) => c.status !== "流失").map((c) => c.id));
  const activeCustomers = activeCustomerIds.size;
  const totalCustomers = allCustomerIds.size;

  // 新客户（首次下单在时间范围内）
  const customerFirstOrderMap: Record<string, string> = {};
  dataSet.orders.forEach((o) => {
    if (!customerFirstOrderMap[o.customerId] || o.date < customerFirstOrderMap[o.customerId]) {
      customerFirstOrderMap[o.customerId] = o.date;
    }
  });
  const referenceDate = getReferenceDate(dataSet.orders);
  const monthsAgo = getMonthsAgo(range);
  const cutoffDate = new Date(referenceDate);
  cutoffDate.setMonth(cutoffDate.getMonth() - (monthsAgo || 1));
  const cutoffStr = cutoffDate.toISOString().split("T")[0];
  const newCustomers = Object.entries(customerFirstOrderMap).filter(([_, date]) => date >= cutoffStr).length;

  // 流失客户（在时间范围内有订单但status=流失）
  const churnedCustomers = dataSet.customers.filter((c) => c.status === "流失").length;

  // 退换货率
  const returnRate =
    filteredOrders.length > 0
      ? (filteredOrders.filter((o) => o.status === "已取消" || o.paymentStatus === "已退款").length /
          filteredOrders.length) *
        100
      : 0;

  // 逾期应收款
  const overdueAR = filteredOrders
    .filter((o) => o.paymentStatus === "未付款" && new Date(o.date) < cutoffDate)
    .reduce((sum, o) => sum + o.totalAmount, 0);

  // 供应商履约率
  const supplierFulfillment =
    dataSet.suppliers
      .filter((s) => s.status === "活跃")
      .reduce((sum, s) => sum + s.fulfillmentRate, 0) /
    Math.max(1, dataSet.suppliers.filter((s) => s.status === "活跃").length);

  // 库存周转天数（简化：平均库存 / (月销售成本 / 30)）
  const totalStock = dataSet.products.reduce((sum, p) => sum + p.stock, 0);
  const monthlyCost =
    filteredRevenue.length > 0 ? filteredRevenue[filteredRevenue.length - 1].cost : totalCost / Math.max(1, monthsAgo);
  const inventoryTurnover = monthlyCost > 0 ? (totalStock * 30) / monthlyCost : 0;

  // 环比增长率（与上一个同等时段对比）
  const prevMonths = monthsAgo * 2;
  const prevCutoffDate = new Date(cutoffDate);
  const prevOrders = dataSet.orders.filter((o) => {
    const d = new Date(o.date);
    return d >= prevCutoffDate && d < cutoffDate;
  });
  const prevRevenue = prevOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const momGrowth = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;

  // 同比增长率
  const yoyGrowth = 13.5; // 模拟值

  // 风险等级
  let riskLevel: TradeMetrics["riskLevel"] = "low";
  const riskScore =
    (overdueAR > 10000 ? 2 : 0) +
    (supplierFulfillment < 90 ? 2 : 0) +
    (returnRate > 5 ? 1 : 0) +
    (inventoryTurnover > 90 ? 1 : 0) +
    (momGrowth < -5 ? 2 : 0);
  if (riskScore >= 4) riskLevel = "high";
  else if (riskScore >= 2) riskLevel = "medium";

  return {
    totalRevenue,
    totalCost,
    totalProfit,
    grossMargin: Math.round(grossMargin * 10) / 10,
    totalOrders: totalRealOrders.length,
    avgOrderValue: Math.round(avgOrderValue),
    activeCustomers,
    newCustomers,
    churnedCustomers,
    returnRate: Math.round(returnRate * 10) / 10,
    overdueAR,
    supplierFulfillment: Math.round(supplierFulfillment * 10) / 10,
    inventoryTurnover: Math.round(inventoryTurnover),
    momGrowth: Math.round(momGrowth * 10) / 10,
    yoyGrowth: Math.round(yoyGrowth * 10) / 10,
    riskLevel,
  };
}

// ============ 预警检测 ============

export function detectWarnings(dataSet: TradeDataSet, metrics: TradeMetrics): AnalysisWarning[] {
  const warnings: AnalysisWarning[] = [];

  // 库存预警
  const lowStockProducts = dataSet.products.filter((p) => p.stock < p.safetyStock && p.status === "在售");
  if (lowStockProducts.length > 0) {
    warnings.push({
      type: "stock",
      level: "danger",
      message: `库存告急：${lowStockProducts.map((p) => p.name).join("、")} 库存低于安全阈值`,
      detail: `当前库存 ${lowStockProducts.map((p) => `${p.name}(${p.stock}件/阈值${p.safetyStock}件)`).join("，")}`,
    });
  }

  const staleStock = dataSet.products.filter((p) => p.hotLabel === "滞销" && p.stock > 0);
  if (staleStock.length > 0) {
    warnings.push({
      type: "stock",
      level: "warning",
      message: `库存积压：${staleStock.map((p) => p.name).join("、")} 滞销积压`,
      detail: `建议制定清仓促销方案`,
    });
  }

  // 逾期应收款
  if (metrics.overdueAR > 5000) {
    warnings.push({
      type: "payment",
      level: metrics.overdueAR > 15000 ? "danger" : "warning",
      message: `逾期应收款 $${(metrics.overdueAR / 1000).toFixed(1)}K，需跟进催款`,
      detail: "建议立即联系逾期客户，必要时暂停发货",
    });
  }

  // 供应商风险
  const riskySuppliers = dataSet.suppliers.filter((s) => s.riskLabel === "高风险" && s.status === "活跃");
  if (riskySuppliers.length > 0) {
    warnings.push({
      type: "supplier",
      level: "warning",
      message: `供应商风险：${riskySuppliers.map((s) => s.name).join("、")} 标记为高风险`,
      detail: `履约率 ${riskySuppliers.map((s) => `${s.name}(${s.fulfillmentRate}%)`).join("，")}，建议准备备选供应商`,
    });
  }

  // 客户流失风险
  const atRiskCustomerIds = new Set(
    dataSet.orders
      .filter((o) => o.paymentStatus === "未付款" || o.status === "已取消")
      .map((o) => o.customerId)
  );
  const atRiskCustomers = dataSet.customers.filter((c) => atRiskCustomerIds.has(c.id) && c.status !== "流失");
  if (atRiskCustomers.length > 0) {
    warnings.push({
      type: "customer",
      level: "warning",
      message: `客户流失风险：${atRiskCustomers.length} 位客户存在异常，需关注`,
      detail: atRiskCustomers.map((c) => c.name).join("、"),
    });
  }

  return warnings;
}

// ============ 汇总数据（提供给 AI 的格式化输入） ============

export interface TradeSummaryForAI {
  timeRange: TimeGranularity;
  timeRangeLabel: string;
  metrics: TradeMetrics;
  topProducts: { name: string; revenue: number; margin: number }[];
  topCustomers: { name: string; orders: number; revenue: number }[];
  regionBreakdown: { region: string; revenue: number; percentage: number }[];
  monthlyTrend: TimeSeriesPoint[];
  warnings: AnalysisWarning[];
  supplierSummary: { name: string; rating: string; fulfillment: number }[];
}

export function buildAISummary(dataSet: TradeDataSet, range: TimeGranularity): TradeSummaryForAI {
  const metrics = calculateMetrics(dataSet, range);
  const filteredOrders = filterOrdersByTimeRange(dataSet.orders, range);
  const warnings = detectWarnings(dataSet, metrics);

  // 产品排行
  const productRevenue: Record<string, { name: string; revenue: number; margin: number }> = {};
  filteredOrders.forEach((o) => {
    if (!productRevenue[o.productId]) {
      const product = dataSet.products.find((p) => p.id === o.productId);
      productRevenue[o.productId] = {
        name: o.productName,
        revenue: 0,
        margin: product?.marginRate || 0,
      };
    }
    productRevenue[o.productId].revenue += o.totalAmount;
  });
  const topProducts = Object.values(productRevenue)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // 客户排行
  const customerRevenue: Record<string, { name: string; orders: number; revenue: number }> = {};
  filteredOrders.forEach((o) => {
    if (!customerRevenue[o.customerId]) {
      customerRevenue[o.customerId] = { name: "", orders: 0, revenue: 0 };
    }
    const customer = dataSet.customers.find((c) => c.id === o.customerId);
    customerRevenue[o.customerId].name = customer?.name || o.customerId;
    customerRevenue[o.customerId].orders += 1;
    customerRevenue[o.customerId].revenue += o.totalAmount;
  });
  const topCustomers = Object.values(customerRevenue)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // 区域分布
  const regionMap: Record<string, number> = {};
  filteredOrders.forEach((o) => {
    regionMap[o.region] = (regionMap[o.region] || 0) + o.totalAmount;
  });
  const totalRegionRevenue = Object.values(regionMap).reduce((sum, v) => sum + v, 0);
  const regionBreakdown = Object.entries(regionMap).map(([region, revenue]) => ({
    region,
    revenue,
    percentage: totalRegionRevenue > 0 ? Math.round((revenue / totalRegionRevenue) * 1000) / 10 : 0,
  }));

  // 月度趋势
  const monthlyTrend = filterRevenueByTimeRange(dataSet.revenueSeries, range);

  // 供应商汇总
  const supplierSummary = dataSet.suppliers
    .filter((s) => s.status === "活跃")
    .map((s) => ({ name: s.name, rating: s.rating, fulfillment: s.fulfillmentRate }));

  return {
    timeRange: range,
    timeRangeLabel: timeRangeLabels[range],
    metrics,
    topProducts,
    topCustomers,
    regionBreakdown,
    monthlyTrend,
    warnings,
    supplierSummary,
  };
}
