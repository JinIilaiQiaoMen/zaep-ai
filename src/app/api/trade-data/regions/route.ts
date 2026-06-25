import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-regions-route');
export async function GET() {
  try {
    const regionData = await tradeDataManager.getRegionData();
    return NextResponse.json(regionData);
  } catch (error) {
    logger.error("Fetch region data error:", error);
    return NextResponse.json(
      { error: "Failed to fetch region data" },
      { status: 500 }
    );
  }
}
