import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-insights-route');
export async function GET() {
  try {
    const insights = await tradeDataManager.getInsights();
    return NextResponse.json(insights);
  } catch (error) {
    logger.error("Fetch insights error:", error);
    return NextResponse.json(
      { error: "Failed to fetch insights" },
      { status: 500 }
    );
  }
}
