import { NextResponse } from "next/server";
import { customerDataManager } from "@/storage/database/customerDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('customers-stats-route');
export async function GET() {
  try {
    const stats = await customerDataManager.getStats();
    return NextResponse.json(stats);
  } catch (error) {
    logger.error("获取客户统计失败:", error);
    return NextResponse.json(
      { error: "获取客户统计失败" },
      { status: 500 }
    );
  }
}
