import { NextRequest, NextResponse } from "next/server";
import { leaveRequestManager } from "@/storage/database";

// GET /api/enterprise/leaves - 获取所有请假申请
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") || undefined;
    const status = searchParams.get("status") || undefined;
    const type = searchParams.get("type") || undefined;
    
    const leaves = await leaveRequestManager.getAll({ employeeId, status, type });
    return NextResponse.json({ success: true, leaves });
  } catch (error) {
    console.error("[Leaves API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取请假申请失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/leaves - 创建请假申请
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const leave = await leaveRequestManager.create(body);
    return NextResponse.json({ success: true, leave });
  } catch (error) {
    console.error("[Leaves API] Create error:", error);
    return NextResponse.json(
      { success: false, error: "创建请假申请失败" },
      { status: 500 }
    );
  }
}
