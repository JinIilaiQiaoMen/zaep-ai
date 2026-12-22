import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, notFoundResponse } from "@/lib/api-utils";
import { shipmentDataManager } from "@/storage/database/shipmentDataManager";
import { SHIPMENT_STATUS_LABELS, SHIPMENT_STATE_MACHINE } from "@/lib/trade/shipment-status";
import { nextStates } from "@/lib/trade/state-machine";

/**
 * GET /api/trade/shipments/[id]
 * 发货单详情 + 物流轨迹 + 当前状态可迁移目标。
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const shipment = await shipmentDataManager.getShipment(id);
    if (!shipment) return notFoundResponse("发货单");

    const trackingEvents = await shipmentDataManager.getTrackingEvents(id);

    return successResponse({
      shipment,
      trackingEvents,
      allowedTransitions: nextStates(SHIPMENT_STATE_MACHINE, shipment.status),
      statusLabels: SHIPMENT_STATUS_LABELS,
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}
