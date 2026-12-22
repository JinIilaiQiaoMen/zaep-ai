import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { financeDataManager } from "@/storage/database/financeDataManager";
import { PROFIT_FORMULA } from "@/lib/trade/profit";

/**
 * GET /api/trade/finance/profit?period=2026-09
 * 读取某周期已物化的 SKU 利润快照与汇总。
 */
export async function GET(req: NextRequest) {
  try {
    const period = req.nextUrl.searchParams.get("period");
    if (!period) {
      return createErrorResponse(400, "缺少 period", "VALIDATION_ERROR");
    }
    const [snapshots, summary] = await Promise.all([
      financeDataManager.getProfitSnapshots(period),
      financeDataManager.summarizeProfit(period),
    ]);
    return successResponse({ period, formula: PROFIT_FORMULA, snapshots, summary });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/finance/profit
 * 按周期物化 SKU 利润快照（同一 period+sku 覆盖写，口径统一）。
 *
 * Body: { period, currency?, lines: [{ sku, revenue, productCost, firstLegFreight,
 *         platformFee?, adSpend?, storageFee?, refund? }] }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req);
    const snapshots = await financeDataManager.saveProfitSnapshots(
      String(body.period ?? ""),
      Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            revenue: Number(l?.revenue) || 0,
            productCost: Number(l?.productCost) || 0,
            firstLegFreight: Number(l?.firstLegFreight) || 0,
            platformFee: l?.platformFee === undefined ? undefined : Number(l.platformFee),
            adSpend: l?.adSpend === undefined ? undefined : Number(l.adSpend),
            storageFee: l?.storageFee === undefined ? undefined : Number(l.storageFee),
            refund: l?.refund === undefined ? undefined : Number(l.refund),
          }))
        : [],
      body.currency || "CNY"
    );
    return successResponse({ formula: PROFIT_FORMULA, snapshots }, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
