import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { purchaseOrderDataManager } from "@/storage/database/purchaseOrderDataManager";
import { isPurchaseStatus } from "@/lib/trade/purchase-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * POST /api/trade/purchase-orders/[id]/transition
 * 迁移采购单状态。确认下单记「在途」，取消冲回在途。
 *
 * Body: { toStatus: PurchaseStatus, operator?, note? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.purchase.order", req);
    const { id } = await params;
    const body = await parseBody(req);

    if (!isPurchaseStatus(body.toStatus)) {
      return createErrorResponse(400, "无效的 toStatus", "VALIDATION_ERROR");
    }

    const order = await purchaseOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("采购单");

    const result = await purchaseOrderDataManager.transitionOrder(id, {
      toStatus: body.toStatus,
      operator: body.operator,
      note: body.note,
    });

    return successResponse(result);
  } catch (error) {
    return createErrorResponse(error);
  }
}
