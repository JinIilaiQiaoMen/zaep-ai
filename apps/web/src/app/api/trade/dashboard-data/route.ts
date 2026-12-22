/**
 * 统一 Dashboard 数据 API
 *
 * 从 PostgreSQL 权威表实时聚合所有分析数据，
 * 确保客户/产品/订单/供应商的 CRUD 操作实时反映到全球看板和分析面板。
 *
 * GET /api/trade/dashboard-data
 */
import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { pool } from "@/lib/db/connection";
import { timestampToIso } from "@/storage/database/ledger-writer";

interface MaxRow {
  m: Date | string | null;
}

/** 取某表最近更新时间列的最大值（ISO 字符串），查询失败向上抛错 */
async function latestTimestamp(sql: string): Promise<string | null> {
  const result = await pool.query<MaxRow>(sql);
  const value = result.rows[0]?.m ?? null;
  if (!value) return null;
  return timestampToIso(value);
}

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

    // 查询四个表的最大更新时间（trade_customers 无 updated_at，使用 created_at）
    const [customerAt, productAt, orderAt, supplierAt] = await Promise.all([
      latestTimestamp("SELECT MAX(created_at) AS m FROM trade_customers"),
      latestTimestamp("SELECT MAX(updated_at) AS m FROM trade_products"),
      latestTimestamp("SELECT MAX(updated_at) AS m FROM trade_orders"),
      latestTimestamp("SELECT MAX(updated_at) AS m FROM trade_suppliers"),
    ]);

    const dates = [customerAt, productAt, orderAt, supplierAt].filter(Boolean) as string[];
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
