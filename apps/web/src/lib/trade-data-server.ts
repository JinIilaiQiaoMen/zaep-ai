import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { mapCountryToRegion } from "@/lib/trade-data";
import type {
  OrderItem,
  ProductItem,
  CustomerItem,
  SupplierItem,
  TimeSeriesPoint,
  TradeDataSet,
} from "@/lib/trade-data";

function mapOrderStatus(status: string): OrderItem["status"] {
  switch (status) {
    case "draft":
    case "pending":
      return "处理中";
    case "confirmed":
      return "已确认";
    case "shipped":
      return "已发货";
    case "delivered":
      return "已送达";
    case "cancelled":
    case "returned":
      return "已取消";
    default:
      return "处理中";
  }
}

function mapPaymentStatus(status: string): OrderItem["paymentStatus"] {
  switch (status) {
    case "unpaid":
    case "partial":
      return "未付款";
    case "paid":
      return "已付款";
    case "refunded":
      return "已退款";
    default:
      return "未付款";
  }
}

export async function getTradeDataSet(): Promise<TradeDataSet> {
  const [dbOrders, dbProducts, dbCustomers, dbSuppliers, salesData] = await Promise.all([
    tradeDataManager.getOrders(),
    tradeDataManager.getProducts(),
    tradeDataManager.getCustomers(),
    tradeDataManager.getSuppliers(),
    tradeDataManager.getSalesData(12),
  ]);

  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  const productSalesMap = new Map<string, { totalSold: number; monthlySold: number }>();
  const now = new Date();
  const monthAgo = new Date(now);
  monthAgo.setMonth(monthAgo.getMonth() - 1);

  for (const order of dbOrders) {
    for (const item of order.items) {
      const stats = productSalesMap.get(item.productId) || { totalSold: 0, monthlySold: 0 };
      stats.totalSold += item.quantity;
      const orderDate = new Date(order.createdAt);
      if (orderDate >= monthAgo) {
        stats.monthlySold += item.quantity;
      }
      productSalesMap.set(item.productId, stats);
    }
  }

  const products: ProductItem[] = dbProducts.map((p) => {
    const stats = productSalesMap.get(p.id) || { totalSold: 0, monthlySold: 0 };
    const marginRate = p.price > 0 ? ((p.price - p.cost) / p.price) * 100 : 0;
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      supplierIds: [],
      price: p.price,
      cost: p.cost,
      marginRate: Math.round(marginRate * 10) / 10,
      stock: p.stock,
      safetyStock: Math.max(50, Math.round(p.stock * 0.2)),
      inTransit: 0,
      totalSold: stats.totalSold,
      monthlySold: stats.monthlySold,
      returnRate: 0,
      status: p.status === "active" ? "在售" : "下架",
      hotLabel:
        stats.totalSold > 500 ? "爆款" : stats.totalSold > 200 ? "热销" : stats.totalSold > 0 ? "正常" : "滞销",
    };
  });

  const customers: CustomerItem[] = dbCustomers.map((c) => {
    const totalOrders = c.totalOrders || 0;
    const totalAmount = c.totalAmount || 0;
    return {
      id: c.id,
      name: c.name,
      region: mapCountryToRegion(c.country),
      level: c.tier,
      annualRevenue: totalAmount,
      totalOrders,
      avgOrderValue: totalOrders > 0 ? Math.round(totalAmount / totalOrders) : 0,
      overdueCount: 0,
      lastContactDate: c.lastContact || c.createdAt,
      status: c.status === "active" ? "客户" : "流失",
      channel: "线上推广",
    };
  });

  const customerItemMap = new Map(customers.map((c) => [c.id, c]));

  const orders: OrderItem[] = dbOrders.map((o) => {
    const firstItem = o.items[0];
    const product = firstItem ? productMap.get(firstItem.productId) : undefined;
    const unitCost = product?.cost || 0;
    const quantity = firstItem?.quantity || 0;
    const unitPrice = firstItem?.price || 0;
    // 订单金额以整单 total 为准，回退到首个商品小计。
    // 只取首个商品会导致多商品订单漏算，与其他页面的整单金额对不上
    const totalAmount = o.total || firstItem?.subtotal || 0;
    const grossProfit = totalAmount - quantity * unitCost;

    return {
      id: o.id,
      date: o.createdAt,
      customerId: o.customerId,
      supplierId: "",
      productId: firstItem?.productId || "",
      productName: firstItem?.productName || "",
      quantity,
      unitPrice,
      unitCost,
      totalAmount,
      grossProfit,
      status: mapOrderStatus(o.status),
      paymentStatus: mapPaymentStatus(o.paymentStatus),
      region: customerItemMap.get(o.customerId)?.region || "其他",
      isTestOrder: false,
    };
  });

  const suppliers: SupplierItem[] = dbSuppliers.map((s) => {
    const ratingNum = s.rating || 0;
    let rating: SupplierItem["rating"];
    if (ratingNum >= 4.5) rating = "S";
    else if (ratingNum >= 3.5) rating = "A";
    else if (ratingNum >= 2.5) rating = "B";
    else rating = "C";

    return {
      id: s.id,
      name: s.name,
      region: mapCountryToRegion(s.country),
      type: "原厂",
      rating,
      fulfillmentRate: Math.min(100, Math.round(ratingNum * 20 * 10) / 10),
      avgLeadTime: 10,
      annualSupply: 500000,
      overdueCount: 0,
      status: s.status === "active" ? "活跃" : s.status === "pending" ? "待审核" : "暂停",
      riskLabel: ratingNum >= 4 ? "供货稳定" : ratingNum >= 2 ? "低优先级" : "高风险",
    };
  });

  const revenueSeries: TimeSeriesPoint[] = salesData
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((s) => {
      const cost = Math.round(s.revenue * 0.6);
      return {
        date: s.month,
        revenue: s.revenue,
        orders: s.orders,
        cost,
        profit: s.revenue - cost,
      };
    });

  return {
    orders,
    products,
    customers,
    suppliers,
    revenueSeries,
  };
}
