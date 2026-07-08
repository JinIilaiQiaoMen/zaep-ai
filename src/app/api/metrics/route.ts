/**
 * Prometheus 指标导出端点
 *
 * GET /api/metrics - 导出 Prometheus 兼容指标
 *
 * 用于 Prometheus 抓取, Grafana 可视化
 */

import { NextRequest, NextResponse } from "next/server";
import { getGlobalMetrics } from "@/lib/monitoring/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { registry } = getGlobalMetrics();
    const text = registry.export();

    return new NextResponse(text, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (e: any) {
    return new NextResponse(`# Error: ${e.message}\n`, {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
