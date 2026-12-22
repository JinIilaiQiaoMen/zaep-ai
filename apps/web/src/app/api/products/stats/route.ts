import { NextResponse } from "next/server";
import { productDataManager } from "@/storage/database/productDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('products-stats-route');
export async function GET() {
  try {
    const stats = await productDataManager.getStats();
    return NextResponse.json(stats);
  } catch (error) {
    logger.error("获取产品统计失败:", error);
    return NextResponse.json(
      { error: "获取产品统计失败" },
      { status: 500 }
    );
  }
}
