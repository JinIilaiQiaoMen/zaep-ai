import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-query-route');
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { query } = body;
    
    if (!query) {
      return NextResponse.json({
        success: false,
        error: "缺少查询参数"
      }, { status: 400 });
    }
    
    const result = await tradeDataManager.queryData(query);
    
    return NextResponse.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error("Trade data query error:", error);
    return NextResponse.json({
      success: false,
      error: "查询失败"
    }, { status: 500 });
  }
}
