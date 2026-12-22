import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-business-plan-route');
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { timeframe } = body;
    const businessPlan = await tradeDataManager.generateBusinessPlan(timeframe || "quarterly");
    return NextResponse.json(businessPlan);
  } catch (error) {
    logger.error("Generate business plan error:", error);
    return NextResponse.json(
      { error: "Failed to generate business plan" },
      { status: 500 }
    );
  }
}
