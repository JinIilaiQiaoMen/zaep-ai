import { NextRequest, NextResponse } from "next/server";
import { enterpriseQueryService } from "@/storage/database/enterpriseQuery";
import { createLogger } from "@/lib/logger";

const logger = createLogger('enterprise-due-diligence-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const creditCode = searchParams.get("creditCode");

    if (!creditCode) {
      return NextResponse.json({
        success: false,
        error: "缺少企业信用代码"
      }, { status: 400 });
    }

    const report = await enterpriseQueryService.generateDueDiligenceReport(creditCode);

    return NextResponse.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error("Due diligence report error:", error);
    return NextResponse.json({
      success: false,
      error: "生成报告失败"
    }, { status: 500 });
  }
}
