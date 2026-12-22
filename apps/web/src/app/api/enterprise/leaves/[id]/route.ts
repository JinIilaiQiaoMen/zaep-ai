import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { leaveRequestManager } from "@/storage/database";

// GET /api/enterprise/leaves/[id] - 获取单条请假申请
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const leave = await leaveRequestManager.getById(id);
    
    if (!leave) {
      return NextResponse.json(
        { success: false, error: "请假申请不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, leave });
  } catch (error) {
    console.error("[Leave API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取请假申请失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/leaves/[id] - 更新请假申请（审批）
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const leave = await leaveRequestManager.update(id, body);
    
    if (!leave) {
      return NextResponse.json(
        { success: false, error: "请假申请不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, leave });
  } catch (error) {
    console.error("[Leave API] Update error:", error);
    return NextResponse.json(
      { success: false, error: "更新请假申请失败" },
      { status: 500 }
    );
  }
}

// DELETE /api/enterprise/leaves/[id] - 删除请假申请
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await leaveRequestManager.delete(id);
    
    if (!success) {
      return NextResponse.json(
        { success: false, error: "删除请假申请失败" },
        { status: 400 }
      );
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Leave API] Delete error:", error);
    return NextResponse.json(
      { success: false, error: "删除请假申请失败" },
      { status: 500 }
    );
  }
}
