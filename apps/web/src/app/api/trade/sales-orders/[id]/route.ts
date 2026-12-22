import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, notFoundResponse } from "@/lib/api-utils";
import { salesOrderDataManager } from "@/storage/database/salesOrderDataManager";
import { ORDER_STATUS_LABELS, ORDER_STATE_MACHINE } from "@/lib/trade/order-status";
import { nextStates } from "@/lib/trade/state-machine";

/**
 * GET /api/trade/sales-orders/[id]
 * 返回订单详情、状态流转日志、以及当前状态下允许迁移到的目标状态。
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const order = await salesOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("订单");

    const [statusLog] = await Promise.all([salesOrderDataManager.getStatusLog(id)]);

    return successResponse({
      order,
      statusLog,
      allowedTransitions: nextStates(ORDER_STATE_MACHINE, order.status),
      statusLabels: ORDER_STATUS_LABELS,
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
