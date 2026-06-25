import { NextRequest, NextResponse } from "next/server";
import { departmentManager } from "@/storage/database";

// GET /api/enterprise/departments - 获取所有部门
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || undefined;
    
    const departments = await departmentManager.getAll({ status });
    return NextResponse.json({ success: true, departments });
  } catch (error) {
    console.error("[Departments API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取部门列表失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/departments - 创建部门
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const department = await departmentManager.create(body);
    return NextResponse.json({ success: true, department });
  } catch (error) {
    console.error("[Departments API] Create error:", error);
    return NextResponse.json(
      { success: false, error: "创建部门失败" },
      { status: 500 }
    );
  }
}
