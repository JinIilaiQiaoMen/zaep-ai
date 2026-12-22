import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { jobPositionManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/jobs/[id] - 获取单个职位
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const position = await jobPositionManager.getById(id);
    
    if (!position) {
      return NextResponse.json(
        { success: false, error: "职位不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, position });
  } catch (error) {
    console.error("[Job API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取职位失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/jobs/[id] - 更新职位
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const position = await jobPositionManager.update(id, body);
    
    if (!position) {
      return NextResponse.json(
        { success: false, error: "职位不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, position });
  } catch (error) {
    console.error("[Job API] Update error:", error);
    
    // 处理 Zod 验证错误
    if (error instanceof ZodError) {
      const fieldErrors = error.issues.map((e) => {
        const field = e.path.join(".");
        const fieldNames: Record<string, string> = {
          title: "职位名称",
          departmentId: "部门",
          location: "工作地点",
          type: "工作类型",
          headcount: "招聘人数",
          description: "职位描述",
          salaryMin: "最低薪资",
          salaryMax: "最高薪资",
          requirements: "任职要求",
          benefits: "福利待遇",
          status: "状态",
          priority: "优先级",
        };
        const fieldName = fieldNames[field] || field;
        return `${fieldName}: ${e.message}`;
      });
      return NextResponse.json(
        { success: false, error: `数据验证失败：${fieldErrors.join("、")}` },
        { status: 400 }
      );
    }
    
    // 处理其他错误
    const errorMessage = error instanceof Error ? error.message : "更新职位失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}

// DELETE /api/enterprise/jobs/[id] - 删除职位
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await jobPositionManager.delete(id);
    
    if (!success) {
      return NextResponse.json(
        { success: false, error: "职位不存在或已被删除" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Job API] Delete error:", error);
    const errorMessage = error instanceof Error ? error.message : "删除职位失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
