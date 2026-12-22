import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { purchaseOrderDataManager } from "@/storage/database/purchaseOrderDataManager";
import { isPurchaseStatus, PURCHASE_STATUSES } from "@/lib/trade/purchase-status";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/trade/purchase-orders
 * Query: status, supplierId, sku, from, to, limit, offset
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { limit, offset } = getPaginationParams(sp, 100, 500);
    const statusRaw = sp.get("status");

    const orders = await purchaseOrderDataManager.listOrders({
      status: isPurchaseStatus(statusRaw) ? statusRaw : undefined,
      supplierId: sp.get("supplierId") || undefined,
      sku: sp.get("sku") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      limit,
      offset,
    });

    return successResponse({ orders, limit, offset, statuses: PURCHASE_STATUSES });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/trade/purchase-orders
 * 建采购单（初始为草稿）。
 *
 * Body: { supplierId?, supplierName?, currency?, exchangeRate?, expectedAt?, warehouseId?,
 *         notes?, operator?, lines: [{ sku, quantity, unitPrice, freight?, tariff?, weight?,
 *         volume?, batchNo?, productId?, productName? }] }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.purchase.order", req);
    const body = await parseBody(req);
    const result = await purchaseOrderDataManager.createOrder({
      orderNumber: body.orderNumber,
      supplierId: body.supplierId,
      supplierName: body.supplierName,
      currency: body.currency,
      exchangeRate: body.exchangeRate === undefined ? undefined : Number(body.exchangeRate),
      expectedAt: body.expectedAt,
      warehouseId: body.warehouseId,
      notes: body.notes,
      operator: body.operator,
      lines: Array.isArray(body.lines)
        ? body.lines.map((l: any) => ({
            sku: l?.sku,
            productId: l?.productId,
            productName: l?.productName,
            quantity: Number(l?.quantity),
            unitPrice: Number(l?.unitPrice),
            freight: l?.freight === undefined ? undefined : Number(l.freight),
            tariff: l?.tariff === undefined ? undefined : Number(l.tariff),
            weight: l?.weight === undefined ? undefined : Number(l.weight),
            volume: l?.volume === undefined ? undefined : Number(l.volume),
            batchNo: l?.batchNo,
          }))
        : [],
    });

    return successResponse(result, result.created ? 201 : 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
