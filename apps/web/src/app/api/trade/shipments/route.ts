import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { shipmentDataManager } from "@/storage/database/shipmentDataManager";
import { isShipmentStatus, SHIPMENT_STATUSES } from "@/lib/trade/shipment-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/trade/shipments
 * Query: status, orderId, orderNumber, trackingNo, limit, offset
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { limit, offset } = getPaginationParams(sp, 100, 500);
    const statusRaw = sp.get("status");

    const shipments = await shipmentDataManager.listShipments({
      status: isShipmentStatus(statusRaw) ? statusRaw : undefined,
      orderId: sp.get("orderId") || undefined,
      orderNumber: sp.get("orderNumber") || undefined,
      trackingNo: sp.get("trackingNo") || undefined,
      limit,
      offset,
    });

    return successResponse({ shipments, limit, offset, statuses: SHIPMENT_STATUSES });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/shipments
 * 按订单生成发货单（同一订单已有未终结发货单时复用，避免重复出库）。
 *
 * Body: { orderId, warehouseId?, carrier?, trackingNo?, notes?, operator?,
 *         lines?: [{ sku, quantity, orderLineId? }] }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.shipment", req);
    const body = await parseBody(req);
    const result = await shipmentDataManager.createShipment({
      orderId: body.orderId,
      warehouseId: body.warehouseId,
      carrier: body.carrier,
      trackingNo: body.trackingNo,
      notes: body.notes,
      operator: body.operator,
      lines: Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            quantity: Number(l?.quantity),
            orderLineId: l?.orderLineId,
          }))
        : undefined,
    });

    return successResponse(result, result.created ? 201 : 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
