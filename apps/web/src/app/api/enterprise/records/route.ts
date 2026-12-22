import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { attendanceManager } from "@/storage/database";

// GET /api/enterprise/records - 获取所有考勤记录
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") || undefined;
    const date = searchParams.get("date") || undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;
    
    const records = await attendanceManager.getAll({ employeeId, date, startDate, endDate });
    return NextResponse.json({ success: true, records });
  } catch (error) {
    console.error("[Records API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取考勤记录失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/records - 创建考勤记录（打卡）
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const record = await attendanceManager.create(body);
    return NextResponse.json({ success: true, record });
  } catch (error) {
    console.error("[Records API] Create error:", error);
    return NextResponse.json(
      { success: false, error: "创建考勤记录失败" },
      { status: 500 }
    );
  }
}
