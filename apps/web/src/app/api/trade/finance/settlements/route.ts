import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { financeDataManager } from "@/storage/database/financeDataManager";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/trade/finance/settlements
 * 列出结算单。Query: limit
 */
export async function GET(req: NextRequest) {
  try {
    const limit = Number(req.nextUrl.searchParams.get("limit")) || 50;
    const settlements = await financeDataManager.listSettlements(limit);
    return successResponse({ settlements });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/finance/settlements
 * 登记一张平台结算单（回款总额）。
 *
 * Body: { settlementNumber?, channel?, shopId?, period?, currency?, exchangeRate?,
 *         totalAmount, settledAt?, note? }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.finance.settlement", req);
    const body = await parseBody(req);
    const settlement = await financeDataManager.createSettlement({
      settlementNumber: body.settlementNumber,
      channel: body.channel,
      shopId: body.shopId,
      period: body.period,
      currency: body.currency,
      exchangeRate: body.exchangeRate === undefined ? undefined : Number(body.exchangeRate),
      totalAmount: Number(body.totalAmount),
      settledAt: body.settledAt,
      note: body.note,
    });
    return successResponse(settlement, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
