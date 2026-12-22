import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-orders-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!) : undefined;
    const status = searchParams.get("status") || undefined;
    const orders = await tradeDataManager.getOrders(limit, status);
    return NextResponse.json(orders);
  } catch (error) {
    logger.error("Fetch orders error:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}
