import { NextRequest, NextResponse } from "next/server";
import { diligenceReportManager } from "@/storage/database/diligenceReportManager";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get("keyword");

    let reports;
    if (keyword) {
      reports = await diligenceReportManager.searchReports(keyword);
    } else {
      reports = await diligenceReportManager.getAllReports();
    }

    return NextResponse.json({ reports });
  } catch (error) {
    console.error("获取背调报告失败:", error);
    return NextResponse.json(
      { error: "获取背调报告失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "缺少报告 ID" },
        { status: 400 }
      );
    }

    const success = await diligenceReportManager.deleteReport(id);

    if (!success) {
      return NextResponse.json(
        { error: "报告不存在或删除失败" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("删除背调报告失败:", error);
    return NextResponse.json(
      { error: "删除背调报告失败" },
      { status: 500 }
    );
  }
}
