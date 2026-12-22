import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { withCache } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger("trade-data-monthly-revenue-route");

/**
 * GET /api/trade-data/monthly-revenue
 *
 * 查询参数：
 * - months?: number  返回最近 N 个月数据（默认 12）
 *
 * 响应格式（SalesData[]）：
 *   [{ month, revenue, orders, customers, avgOrderValue }, ...]
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const months = searchParams.get("months")
      ? parseInt(searchParams.get("months")!)
      : 12;

    const cacheKey = `trade-data-monthly-revenue-${months}`;
    const data = await withCache(
      cacheKey,
      () => tradeDataManager.getSalesData(months),
      2 * 60 * 1000 // 缓存 2 分钟
    );

    return NextResponse.json(data);
  } catch (error) {
    logger.error("Fetch monthly-revenue error:", error);
    return NextResponse.json(
      { error: "Failed to fetch monthly revenue" },
      { status: 500 }
    );
  }
}
