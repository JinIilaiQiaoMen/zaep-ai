import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { reportManager } from "@/storage/database/reportManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('reports-settings-route');
export async function GET() {
  try {
    const settings = await reportManager.getSettings();
    
    return NextResponse.json({
      success: true,
      data: settings
    });
  } catch (error) {
    logger.error("Get report settings error:", error);
    return NextResponse.json({
      success: false,
      error: "获取报告设置失败"
    }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    
    const settings = await reportManager.updateSettings(body);
    
    return NextResponse.json({
      success: true,
      data: settings
    });
  } catch (error) {
    logger.error("Update report settings error:", error);
    return NextResponse.json({
      success: false,
      error: "更新报告设置失败"
    }, { status: 500 });
  }
}
