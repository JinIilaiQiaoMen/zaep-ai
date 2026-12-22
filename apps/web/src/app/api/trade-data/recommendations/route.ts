import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-recommendations-rou');
export async function GET() {
  try {
    const recommendations = await tradeDataManager.getRecommendations();
    return NextResponse.json(recommendations);
  } catch (error) {
    logger.error("Fetch recommendations error:", error);
    return NextResponse.json(
      { error: "Failed to fetch recommendations" },
      { status: 500 }
    );
  }
}
