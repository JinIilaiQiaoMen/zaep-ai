import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { employeeManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/employees - 获取所有员工
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId") || undefined;
    const status = searchParams.get("status") || undefined;
    const skip = searchParams.get("skip") ? parseInt(searchParams.get("skip")!) : 0;
    const limit = searchParams.get("limit") ? parseInt(searchParams.get("limit")!) : 100;

    const [employees, stats] = await Promise.all([
      employeeManager.getAll({ departmentId, status, skip, limit }),
      employeeManager.getStats(),
    ]);

    return NextResponse.json({ success: true, employees, stats });
  } catch (error) {
    console.error("[Employees API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取员工列表失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/employees - 创建员工
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    
    // 生成工号（如果未提供）
    if (!body.employeeNo) {
      const timestamp = Date.now().toString().slice(-8);
      body.employeeNo = `EMP${timestamp}`;
    }
    
    // 设置默认入职日期
    if (!body.hireDate) {
      body.hireDate = new Date().toISOString().split('T')[0];
    }
    
    const employee = await employeeManager.create(body);
    return NextResponse.json({ success: true, employee });
  } catch (error) {
    console.error("[Employees API] Create error:", error);
    
    // 处理 Zod 验证错误
    if (error instanceof ZodError) {
      const fieldErrors = error.issues.map((e) => {
        const field = e.path.join(".");
        const fieldNames: Record<string, string> = {
          name: "姓名",
          email: "邮箱",
          phone: "手机号",
          employeeNo: "工号",
          departmentId: "部门",
          position: "职位",
          hireDate: "入职日期",
          baseSalary: "基本薪资",
          contractFile: "合同文件",
          contractStartDate: "合同开始日期",
          contractEndDate: "合同结束日期",
        };
        const fieldName = fieldNames[field] || field;
        return `${fieldName}: ${e.message}`;
      });
      return NextResponse.json(
        { success: false, error: `数据验证失败：${fieldErrors.join("、")}` },
        { status: 400 }
      );
    }
    
    // 处理数据库唯一约束错误
    if (error instanceof Error && error.message.includes("duplicate key")) {
      if (error.message.includes("email")) {
        return NextResponse.json(
          { success: false, error: "该邮箱已被使用，请更换邮箱" },
          { status: 400 }
        );
      }
      if (error.message.includes("employee_no")) {
        return NextResponse.json(
          { success: false, error: "该工号已被使用，请更换工号" },
          { status: 400 }
        );
      }
    }
    
    // 处理其他错误
    const errorMessage = error instanceof Error ? error.message : "创建员工失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
