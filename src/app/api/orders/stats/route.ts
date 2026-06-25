import { NextResponse } from "next/server";
import { orderDataManager } from "@/storage/database/orderDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('orders-stats-route');
export async function GET() {
  try {
    const stats = await orderDataManager.getStats();
    return NextResponse.json(stats);
  } catch (error) {
    logger.error("获取订单统计失败:", error);
    return NextResponse.json(
      { error: "获取订单统计失败" },
      { status: 500 }
    );
  }
}
