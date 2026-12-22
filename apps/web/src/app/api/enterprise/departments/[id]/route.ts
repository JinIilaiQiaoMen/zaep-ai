import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { departmentManager } from "@/storage/database";

// GET /api/enterprise/departments/[id] - 获取单个部门
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const department = await departmentManager.getById(id);
    
    if (!department) {
      return NextResponse.json(
        { success: false, error: "部门不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, department });
  } catch (error) {
    console.error("[Department API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取部门失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/departments/[id] - 更新部门
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const department = await departmentManager.update(id, body);
    
    if (!department) {
      return NextResponse.json(
        { success: false, error: "部门不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, department });
  } catch (error) {
    console.error("[Department API] Update error:", error);
    return NextResponse.json(
      { success: false, error: "更新部门失败" },
      { status: 500 }
    );
  }
}

// DELETE /api/enterprise/departments/[id] - 删除部门
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await departmentManager.delete(id);
    
    if (!success) {
      return NextResponse.json(
        { success: false, error: "删除部门失败" },
        { status: 400 }
      );
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Department API] Delete error:", error);
    return NextResponse.json(
      { success: false, error: "删除部门失败" },
      { status: 500 }
    );
  }
}
