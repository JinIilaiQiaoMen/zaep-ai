import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { withCache } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-stats-route');
export async function GET() {
  try {
    const stats = await withCache("trade-data-stats", async () => {
      return await tradeDataManager.getDashboardStats();
    }, 2 * 60 * 1000);
    
    return NextResponse.json(stats);
  } catch (error) {
    logger.error("Fetch stats error:", error);
    return NextResponse.json(
      { error: "Failed to fetch stats" },
      { status: 500 }
    );
  }
}
