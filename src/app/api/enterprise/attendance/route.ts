import { NextRequest, NextResponse } from "next/server";
import { attendanceManager, leaveRequestManager } from "@/storage/database";

// GET /api/enterprise/attendance - 获取考勤数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";
    const employeeId = searchParams.get("employeeId") || undefined;
    const date = searchParams.get("date") || undefined;
    const startDate = searchParams.get("startDate") || undefined;
    const endDate = searchParams.get("endDate") || undefined;

    if (type === "records") {
      const records = await attendanceManager.getAll({ employeeId, date, startDate, endDate });
      return NextResponse.json({ success: true, records });
    }

    if (type === "leaves") {
      const status = searchParams.get("status") || undefined;
      const leaves = await leaveRequestManager.getAll({ employeeId, status });
      return NextResponse.json({ success: true, leaves });
    }

    if (type === "stats") {
      const stats = await attendanceManager.getStats(employeeId, startDate, endDate);
      return NextResponse.json({ success: true, stats });
    }

    // 获取全部数据
    const [records, leaves, stats] = await Promise.all([
      attendanceManager.getAll({ startDate, endDate }),
      leaveRequestManager.getAll({}),
      attendanceManager.getStats(employeeId, startDate, endDate),
    ]);

    return NextResponse.json({
      success: true,
      records,
      leaves,
      stats,
    });
  } catch (error) {
    console.error("[Attendance API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取考勤数据失败" },
      { status: 500 }
    );
  }
}
