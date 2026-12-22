import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { financeDataManager } from "@/storage/database/financeDataManager";
import { requireGrayFlag } from "@/lib/gray/gate";

const BASES = ["weight", "volume", "quantity"] as const;

/**
 * POST /api/trade/finance/cost-allocations
 * 把头程/关税等总额按重量/体积/数量分摊到 SKU，并落库。
 * 分摊明细之和严格等于总额（最大余数法），同一 batchId 重复提交为覆盖写。
 *
 * Body: { batchId?, refType?, refId?, currency?, total, basis, onZeroBasis?,
 *         lines: [{ sku, weight?, volume?, quantity? }] }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.finance.settlement", req);
    const body = await parseBody(req);
    const basis = String(body.basis ?? "");

    if (!(BASES as readonly string[]).includes(basis)) {
      return createErrorResponse(400, `无效的 basis，可选值：${BASES.join(", ")}`, "VALIDATION_ERROR");
    }

    const result = await financeDataManager.saveCostAllocation({
      batchId: body.batchId,
      refType: body.refType,
      refId: body.refId,
      currency: body.currency,
      total: Number(body.total),
      basis: basis as (typeof BASES)[number],
      onZeroBasis: body.onZeroBasis === "error" ? "error" : "equal",
      lines: Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            weight: l?.weight === undefined ? undefined : Number(l.weight),
            volume: l?.volume === undefined ? undefined : Number(l.volume),
            quantity: l?.quantity === undefined ? undefined : Number(l.quantity),
          }))
        : [],
    });

    return successResponse(result, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * GET /api/trade/finance/cost-allocations?batchId=xxx
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const batchId = sp.get("batchId");
    if (!batchId) {
      return createErrorResponse(400, "缺少 batchId", "VALIDATION_ERROR");
    }
    const items = await financeDataManager.getCostAllocations(batchId);
    const allocatedSum = Number(items.reduce((s, i) => s + i.allocated, 0).toFixed(2));
    return successResponse({ batchId, items, allocatedSum });
  } catch (error) {
    return createErrorResponse(error);
  }
}
