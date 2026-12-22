import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { salesOrderDataManager } from "@/storage/database/salesOrderDataManager";
import { isOrderStatus } from "@/lib/trade/order-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * POST /api/trade/sales-orders/[id]/transition
 * 迁移订单状态。审核通过会锁定库存，取消会释放锁定——库存副作用与状态变更同事务。
 *
 * Body: { toStatus: OrderStatus, operator?, note? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.trade.closure", req);
    const { id } = await params;
    const body = await parseBody(req);

    if (!isOrderStatus(body.toStatus)) {
      return createErrorResponse(400, "无效的 toStatus", "VALIDATION_ERROR");
    }

    const order = await salesOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("订单");

    const result = await salesOrderDataManager.transitionOrder(id, {
      toStatus: body.toStatus,
      operator: body.operator,
      note: body.note,
    });

    return successResponse(result);
  } catch (error) {
    return createErrorResponse(error);
  }
}
