import { NextRequest, NextResponse } from "next/server";
import {
  departmentManager,
  employeeManager,
} from "@/storage/database";

// GET /api/enterprise/organization - 获取组织架构数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    if (type === "departments") {
      const departments = await departmentManager.getAll({ status: "active" });
      return NextResponse.json({ success: true, departments });
    }

    if (type === "employees") {
      const departmentId = searchParams.get("departmentId") || undefined;
      const employees = await employeeManager.getAll({ departmentId, status: "active" });
      return NextResponse.json({ success: true, employees });
    }

    if (type === "stats") {
      const [deptStats, empStats] = await Promise.all([
        departmentManager.getAll({ status: "active" }),
        employeeManager.getStats(),
      ]);
      return NextResponse.json({
        success: true,
        stats: {
          totalEmployees: empStats.total,
          activeEmployees: empStats.active,
          totalDepartments: deptStats.length,
          onLeave: empStats.onLeave,
        },
      });
    }

    // 获取全部数据
    const [departments, employees, stats] = await Promise.all([
      departmentManager.getAll({ status: "active" }),
      employeeManager.getAll({ status: "active" }),
      employeeManager.getStats(),
    ]);

    return NextResponse.json({
      success: true,
      departments,
      employees,
      stats: {
        totalEmployees: stats.total,
        activeEmployees: stats.active,
        totalDepartments: departments.length,
        onLeave: stats.onLeave,
      },
    });
  } catch (error) {
    console.error("[Organization API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取组织数据失败" },
      { status: 500 }
    );
  }
}
