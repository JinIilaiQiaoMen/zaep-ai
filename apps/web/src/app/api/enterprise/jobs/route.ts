import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { jobPositionManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/jobs - 获取所有职位
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || undefined;
    const departmentId = searchParams.get("departmentId") || undefined;
    
    const positions = await jobPositionManager.getAll({ status, departmentId });
    return NextResponse.json({ success: true, positions });
  } catch (error) {
    console.error("[Jobs API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取职位列表失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/jobs - 创建职位
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    
    // 设置创建者
    if (!body.createdBy) {
      body.createdBy = "hr_admin";
    }
    
    const position = await jobPositionManager.create(body);
    return NextResponse.json({ success: true, position });
  } catch (error) {
    console.error("[Jobs API] Create error:", error);
    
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
    const errorMessage = error instanceof Error ? error.message : "创建职位失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
