import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { withCache } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-sales-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const months = searchParams.get("months") ? parseInt(searchParams.get("months")!) : undefined;
    const cacheKey = `trade-data-sales-${months || 'all'}`;
    
    const salesData = await withCache(cacheKey, async () => {
      return await tradeDataManager.getSalesData(months);
    }, 3 * 60 * 1000);
    
    return NextResponse.json(salesData);
  } catch (error) {
    logger.error("Fetch sales data error:", error);
    return NextResponse.json(
      { error: "Failed to fetch sales data" },
      { status: 500 }
    );
  }
}
