/**
 * 统一 Dashboard 数据 API
 * 
 * 从 SQLite 数据库（tradeDataManager）实时聚合所有分析数据，
 * 确保客户/产品/订单/供应商的 CRUD 操作实时反映到全球看板和分析面板。
 * 
 * GET /api/trade/dashboard-data
 */
import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { getDb } from "@/lib/coze-compat";

export async function GET() {
  try {
    // 并行获取所有聚合数据
    const [stats, salesData, regionData, productSales, customers, products, orders, suppliers] =
      await Promise.all([
        tradeDataManager.getDashboardStats(),
        tradeDataManager.getSalesData(12),
        tradeDataManager.getRegionData(),
        tradeDataManager.getProductSales(),
        tradeDataManager.getCustomers(),
        tradeDataManager.getProducts(),
        tradeDataManager.getOrders(),
        tradeDataManager.getSuppliers(),
      ]);

    // 查询四个表的最大更新时间（trade_customers 没有 updatedAt，使用 createdAt）
    const db = await getDb({});
    const customerResult = db.prepare("SELECT MAX(createdAt) as m FROM trade_customers").get() as { m: string | null };
    const productResult = db.prepare("SELECT MAX(updatedAt) as m FROM trade_products").get() as { m: string | null };
    const orderResult = db.prepare("SELECT MAX(updatedAt) as m FROM trade_orders").get() as { m: string | null };
    const supplierResult = db.prepare("SELECT MAX(updatedAt) as m FROM trade_suppliers").get() as { m: string | null };

    const dates = [customerResult.m, productResult.m, orderResult.m, supplierResult.m].filter(Boolean) as string[];
    const lastModified = dates.length > 0 ? dates.reduce((a, b) => (a > b ? a : b)) : null;

    return NextResponse.json({
      success: true,
      stats,
      salesData,
      regionData,
      productSales,
      counts: {
        customers: customers.length,
        products: products.length,
        orders: orders.length,
        suppliers: suppliers.length,
      },
      lastModified,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[Dashboard API] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load dashboard data" },
      { status: 500 }
    );
  }
}
