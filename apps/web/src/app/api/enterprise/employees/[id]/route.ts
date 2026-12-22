import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { employeeManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/employees/[id] - 获取单个员工
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const employee = await employeeManager.getById(id);
    
    if (!employee) {
      return NextResponse.json(
        { success: false, error: "员工不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, employee });
  } catch (error) {
    console.error("[Employee API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取员工失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/employees/[id] - 更新员工
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const employee = await employeeManager.update(id, body);
    
    if (!employee) {
      return NextResponse.json(
        { success: false, error: "员工不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ success: true, employee });
  } catch (error) {
    console.error("[Employee API] Update error:", error);
    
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
          { success: false, error: "该邮箱已被其他员工使用" },
          { status: 400 }
        );
      }
      if (error.message.includes("employee_no")) {
        return NextResponse.json(
          { success: false, error: "该工号已被其他员工使用" },
          { status: 400 }
        );
      }
    }
    
    // 处理其他错误
    const errorMessage = error instanceof Error ? error.message : "更新员工失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}

// DELETE /api/enterprise/employees/[id] - 删除员工
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await employeeManager.delete(id);
    
    if (!success) {
      return NextResponse.json(
        { success: false, error: "删除员工失败" },
        { status: 400 }
      );
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Employee API] Delete error:", error);
    const errorMessage = error instanceof Error ? error.message : "删除员工失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
