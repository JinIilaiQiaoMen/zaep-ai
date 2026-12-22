import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, notFoundResponse } from "@/lib/api-utils";
import { shipmentDataManager } from "@/storage/database/shipmentDataManager";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * POST /api/trade/shipments/[id]/tracking
 * 追加一条物流轨迹事件（不改状态）。
 *
 * Body: { status, description?, occurredAt? }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireGrayFlag("erp.shipment", req);
    const { id } = await params;
    const body = await parseBody(req);

    const shipment = await shipmentDataManager.getShipment(id);
    if (!shipment) return notFoundResponse("发货单");

    const event = await shipmentDataManager.addTrackingEvent(id, {
      status: body.status,
      description: body.description,
      occurredAt: body.occurredAt,
    });
    return successResponse(event, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
