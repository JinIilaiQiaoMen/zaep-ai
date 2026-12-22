import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { attendanceManager } from "@/storage/database";

// GET /api/enterprise/records/[id] - 获取单条考勤记录
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const record = await attendanceManager.getById(id);
    
    if (!record) {
      return NextResponse.json(
        { success: false, error: "考勤记录不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, record });
  } catch (error) {
    console.error("[Record API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取考勤记录失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/records/[id] - 更新考勤记录
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const record = await attendanceManager.update(id, body);
    
    if (!record) {
      return NextResponse.json(
        { success: false, error: "考勤记录不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, record });
  } catch (error) {
    console.error("[Record API] Update error:", error);
    return NextResponse.json(
      { success: false, error: "更新考勤记录失败" },
      { status: 500 }
    );
  }
}
