import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { salesOrderDataManager } from "@/storage/database/salesOrderDataManager";
import { isOrderStatus, ORDER_STATUSES } from "@/lib/trade/order-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/trade/sales-orders
 * 查询销售订单。Query: status, channel, customerId, sku, from, to, limit, offset
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { limit, offset } = getPaginationParams(sp, 100, 500);
    const statusRaw = sp.get("status");

    const orders = await salesOrderDataManager.listOrders({
      status: isOrderStatus(statusRaw) ? statusRaw : undefined,
      channel: sp.get("channel") || undefined,
      customerId: sp.get("customerId") || undefined,
      sku: sp.get("sku") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      limit,
      offset,
    });

    return successResponse({ orders, limit, offset, statuses: ORDER_STATUSES });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/sales-orders
 * 归集一条销售订单（平台订单按 平台+店铺+平台单号 幂等去重）。
 *
 * Body: { channel?, shopId?, channelOrderNo?, customerId?, customerName?, currency?,
 *         exchangeRate?, warehouseId?, shippingAddress?, notes?, operator?,
 *         lines: [{ sku, quantity, unitPrice, productId?, productName? }] }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.trade.closure", req);
    const body = await parseBody(req);
    const result = await salesOrderDataManager.createOrder({
      orderNumber: body.orderNumber,
      channel: body.channel,
      shopId: body.shopId,
      channelOrderNo: body.channelOrderNo,
      customerId: body.customerId,
      customerName: body.customerName,
      currency: body.currency,
      exchangeRate: body.exchangeRate === undefined ? undefined : Number(body.exchangeRate),
      warehouseId: body.warehouseId,
      shippingAddress: body.shippingAddress,
      notes: body.notes,
      operator: body.operator,
      lines: Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            productId: l?.productId,
            productName: l?.productName,
            quantity: Number(l?.quantity),
            unitPrice: Number(l?.unitPrice),
          }))
        : [],
    });

    // 幂等命中返回 200，真实建单返回 201
    return successResponse(result, result.created ? 201 : 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
