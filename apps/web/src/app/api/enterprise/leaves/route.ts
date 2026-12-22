import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { leaveRequestManager } from "@/storage/database";

/** 兼容旧响应契约：数据库列 leaveType 在响应中同时以 type 暴露（前端使用 type 渲染） */
function toLeaveResponse(leave: any) {
  return leave ? { ...leave, type: leave.leaveType } : leave;
}

// GET /api/enterprise/leaves - 获取所有请假申请
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") || undefined;
    const status = searchParams.get("status") || undefined;
    const type = searchParams.get("type") || undefined;
    
    const leaves = await leaveRequestManager.getAll({ employeeId, status, type });
    return NextResponse.json({ success: true, leaves: leaves.map(toLeaveResponse) });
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
    const body = await parseBody(request);
    // 兼容旧请求契约：前端提交的字段名为 type，数据库列为 leave_type
    const leave = await leaveRequestManager.create({
      ...body,
      leaveType: body.leaveType || body.type || "personal",
    });
    return NextResponse.json({ success: true, leave: toLeaveResponse(leave) });
  } catch (error) {
    console.error("[Leaves API] Create error:", error);
    return NextResponse.json(
      { success: false, error: "创建请假申请失败" },
      { status: 500 }
    );
  }
}
