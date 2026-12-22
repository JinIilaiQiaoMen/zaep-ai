import { NextResponse } from "next/server";
import { getTradeDataSet } from "@/lib/trade-data-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dataSet = await getTradeDataSet();

    return NextResponse.json({
      success: true,
      data: dataSet,
    });
  } catch (err: any) {
    console.error("[Trade DataSet API] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to load data set" },
      { status: 500 }
    );
  }
}
