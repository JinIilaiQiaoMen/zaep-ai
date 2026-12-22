import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { shipmentDataManager } from "@/storage/database/shipmentDataManager";
import { isShipmentStatus } from "@/lib/trade/shipment-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * POST /api/trade/shipments/[id]/transition
 * 迁移发货单状态。到达「已发货」执行锁定出库并联动订单；到达「已退回」执行退货入库。
 *
 * Body: { toStatus: ShipmentStatus, carrier?, trackingNo?, operator?, note? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.shipment", req);
    const { id } = await params;
    const body = await parseBody(req);

    if (!isShipmentStatus(body.toStatus)) {
      return createErrorResponse(400, "无效的 toStatus", "VALIDATION_ERROR");
    }

    const shipment = await shipmentDataManager.getShipment(id);
    if (!shipment) return notFoundResponse("发货单");

    const result = await shipmentDataManager.transitionShipment(id, {
      toStatus: body.toStatus,
      carrier: body.carrier,
      trackingNo: body.trackingNo,
      operator: body.operator,
      note: body.note,
    });

    return successResponse(result);
  } catch (error) {
    return createErrorResponse(error);
  }
}
