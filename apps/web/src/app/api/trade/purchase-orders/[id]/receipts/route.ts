import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { purchaseOrderDataManager } from "@/storage/database/purchaseOrderDataManager";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/trade/purchase-orders/[id]/receipts
 * 列出该采购单的到货登记（收货单）。
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const order = await purchaseOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("采购单");
    const receipts = await purchaseOrderDataManager.listReceipts(id);
    return successResponse({ receipts });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/purchase-orders/[id]/receipts
 * 登记到货：按行登记到货量，库存执行「在途 → 在库」，全量到齐自动收口为「已完成」。
 *
 * Body: { warehouseId?, receiptNumber?, receivedAt?, operator?, note?,
 *         lines: [{ sku, quantity, unitPrice?, batchNo?, lineId? }] }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.purchase.order", req);
    const { id } = await params;
    const body = await parseBody(req);

    const order = await purchaseOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("采购单");

    const result = await purchaseOrderDataManager.receive(id, {
      warehouseId: body.warehouseId,
      receiptNumber: body.receiptNumber,
      receivedAt: body.receivedAt,
      operator: body.operator,
      note: body.note,
      lines: Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            quantity: Number(l?.quantity),
            unitPrice: l?.unitPrice === undefined ? undefined : Number(l.unitPrice),
            batchNo: l?.batchNo,
            lineId: l?.lineId,
          }))
        : [],
    });

    // 幂等命中返回 200，真实到货登记返回 201
    return successResponse(result, result.applied ? 201 : 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
