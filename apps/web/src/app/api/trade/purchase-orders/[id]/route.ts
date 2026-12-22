import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, notFoundResponse } from "@/lib/api-utils";
import { purchaseOrderDataManager } from "@/storage/database/purchaseOrderDataManager";
import { PURCHASE_STATUS_LABELS, PURCHASE_STATE_MACHINE } from "@/lib/trade/purchase-status";
import { nextStates } from "@/lib/trade/state-machine";

/**
 * GET /api/trade/purchase-orders/[id]
 * 采购单详情 + 状态日志 + 收货单列表 + 当前状态可迁移目标。
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const order = await purchaseOrderDataManager.getOrder(id);
    if (!order) return notFoundResponse("采购单");

    const [statusLog, receipts] = await Promise.all([
      purchaseOrderDataManager.getStatusLog(id),
      purchaseOrderDataManager.listReceipts(id),
    ]);

    return successResponse({
      order,
      statusLog,
      receipts,
      allowedTransitions: nextStates(PURCHASE_STATE_MACHINE, order.status),
      statusLabels: PURCHASE_STATUS_LABELS,
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
