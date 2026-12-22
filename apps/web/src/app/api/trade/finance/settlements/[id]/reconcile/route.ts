import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { financeDataManager } from "@/storage/database/financeDataManager";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * POST /api/trade/finance/settlements/[id]/reconcile
 * 结算核销：把结算单内逐订单实收与订单应收逐笔匹配，差异分类挂账。
 * 同一结算单重复核销为覆盖写（先删后写），不会重复挂账。
 *
 * Body: {
 *   allocations: [{ orderNumber, amount, settledAt? }],   // 结算单内逐订单实收
 *   receivables: [{ orderNumber, amount, occurredAt }],   // 订单应收
 *   options?: { asOf?, lagDays?, epsilon? }
 * }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.finance.settlement", req);
    const { id } = await params;
    const body = await parseBody(req);

    const settlement = await financeDataManager.getSettlement(id);
    if (!settlement) return notFoundResponse("结算单");

    const allocations = Array.isArray(body.allocations)
      ? body.allocations.map((a: any) => ({
          orderNumber: String(a?.orderNumber ?? ""),
          amount: Number(a?.amount),
          settledAt: a?.settledAt ? String(a.settledAt) : new Date().toISOString(),
        }))
      : [];
    const receivables = Array.isArray(body.receivables)
      ? body.receivables.map((r: any) => ({
          orderNumber: String(r?.orderNumber ?? ""),
          amount: Number(r?.amount),
          occurredAt: String(r?.occurredAt ?? new Date().toISOString()),
        }))
      : [];

    if (allocations.length === 0) {
      return createErrorResponse(400, "allocations 不能为空", "VALIDATION_ERROR");
    }

    const result = await financeDataManager.reconcileSettlement(id, allocations, receivables, {
      asOf: body.options?.asOf,
      lagDays: body.options?.lagDays === undefined ? undefined : Number(body.options.lagDays),
      epsilon: body.options?.epsilon === undefined ? undefined : Number(body.options.epsilon),
    });

    return successResponse(result);
  } catch (error) {
    return createErrorResponse(error);
  }
}
