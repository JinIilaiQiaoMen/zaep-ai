import { NextRequest, NextResponse } from "next/server";
import { jobPositionManager, jobApplicationManager } from "@/storage/database";

// GET /api/enterprise/recruitment - 获取招聘数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    if (type === "positions") {
      const status = searchParams.get("status") || undefined;
      const positions = await jobPositionManager.getAll({ status });
      return NextResponse.json({ success: true, positions });
    }

    if (type === "applications") {
      const positionId = searchParams.get("positionId") || undefined;
      const status = searchParams.get("status") || undefined;
      const applications = await jobApplicationManager.getAll({ positionId, status });
      return NextResponse.json({ success: true, applications });
    }

    if (type === "stats") {
      const [positionStats, appStats] = await Promise.all([
        jobPositionManager.getStats(),
        jobApplicationManager.getStats(),
      ]);
      return NextResponse.json({
        success: true,
        stats: {
          openPositions: positionStats.open,
          totalApplications: appStats.total,
          interviewing: appStats.interviewing,
          offered: appStats.offered,
        },
      });
    }

    // 获取全部数据
    const [positions, applications, positionStats, appStats] = await Promise.all([
      jobPositionManager.getAll({}),
      jobApplicationManager.getAll({}),
      jobPositionManager.getStats(),
      jobApplicationManager.getStats(),
    ]);

    return NextResponse.json({
      success: true,
      positions,
      applications,
      stats: {
        openPositions: positionStats.open,
        totalApplications: appStats.total,
        interviewing: appStats.interviewing,
        offered: appStats.offered,
      },
    });
  } catch (error) {
    console.error("[Recruitment API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取招聘数据失败" },
      { status: 500 }
    );
  }
}
