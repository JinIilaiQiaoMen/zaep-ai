import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { departmentManager } from "@/storage/database";
import { parseBody, createErrorResponse } from "@/lib/api-utils";

/** 创建部门入参校验（looseObject：校验已知字段，保留未知键） */
const createDepartmentSchema = z.looseObject({
  name: z.string().trim().min(1, "部门名称不能为空").max(100),
  parentId: z.string().max(128).nullish(),
  description: z.string().max(2000).optional(),
});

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
    const body = await parseBody(request, createDepartmentSchema);
    const department = await departmentManager.create(body);
    return NextResponse.json({ success: true, department });
  } catch (error) {
    console.error("[Departments API] Create error:", error);
    return createErrorResponse(error, "创建部门失败");
  }
}
