import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { reportManager } from "@/storage/database/reportManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('reports-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = searchParams.get("page") ? parseInt(searchParams.get("page")!) : 1;
    const pageSize = searchParams.get("pageSize") ? parseInt(searchParams.get("pageSize")!) : 10;

    const result = await reportManager.getReports(page, pageSize);
    
    return NextResponse.json({
      success: true,
      data: result.reports,
      total: result.total,
      page,
      pageSize
    });
  } catch (error) {
    logger.error("Get reports error:", error);
    return NextResponse.json({
      success: false,
      error: "获取报告列表失败"
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const type = body.type as 'business_plan' | 'sales_analysis' | 'customer_analysis' | 'inventory_report';
    
    const report = await reportManager.generateReport(type);
    
    return NextResponse.json({
      success: true,
      data: report
    }, { status: 201 });
  } catch (error) {
    logger.error("Generate report error:", error);
    return NextResponse.json({
      success: false,
      error: "生成报告失败"
    }, { status: 500 });
  }
}
