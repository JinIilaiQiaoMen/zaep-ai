import { NextRequest, NextResponse } from "next/server";
import { reportManager } from "@/storage/database/reportManager";
import { exportToExcel } from "@/lib/export-utils";
import { createLogger } from "@/lib/logger";

const logger = createLogger('reports-[id]-route');
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const report = await reportManager.getReportById(id);
    
    if (!report) {
      return NextResponse.json({
        success: false,
        error: "报告不存在"
      }, { status: 404 });
    }
    
    return NextResponse.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error("Get report error:", error);
    return NextResponse.json({
      success: false,
      error: "获取报告失败"
    }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await reportManager.deleteReport(id);
    
    if (!success) {
      return NextResponse.json({
        success: false,
        error: "报告不存在"
      }, { status: 404 });
    }
    
    return NextResponse.json({
      success: true,
      message: "删除成功"
    });
  } catch (error) {
    logger.error("Delete report error:", error);
    return NextResponse.json({
      success: false,
      error: "删除报告失败"
    }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");
    
    if (action === "export") {
      const report = await reportManager.getReportById(id);
      
      if (!report) {
        return NextResponse.json({
          success: false,
          error: "报告不存在"
        }, { status: 404 });
      }
      
      return NextResponse.json({
        success: true,
        data: report.data
      });
    }
    
    return NextResponse.json({
      success: false,
      error: "无效操作"
    }, { status: 400 });
  } catch (error) {
    logger.error("Report action error:", error);
    return NextResponse.json({
      success: false,
      error: "操作失败"
    }, { status: 500 });
  }
}
