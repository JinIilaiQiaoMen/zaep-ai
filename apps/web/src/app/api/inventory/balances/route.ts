import { NextRequest } from "next/server";
import { successResponse, createErrorResponse } from "@/lib/api-utils";
import { inventoryDataManager } from "@/storage/database/inventoryDataManager";
import { isMovementType, roundQty } from "@/lib/inventory/ledger-core";

/**
 * GET /api/inventory/balances
 * 查询实时库存余额（由流水聚合派生，非缓存字段）。
 *
 * Query: sku, warehouseId, movementType（按某类变动参与聚合，用于追溯）
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const sku = sp.get("sku") || undefined;
    const warehouseId = sp.get("warehouseId") || undefined;
    const movementTypeRaw = sp.get("movementType");
    const movementType = isMovementType(movementTypeRaw) ? movementTypeRaw : undefined;

    const [balances, warehouses] = await Promise.all([
      inventoryDataManager.listBalances({ sku, warehouseId, movementType }),
      inventoryDataManager.listWarehouses(),
    ]);

    const summary = {
      itemCount: balances.length,
      totalOnHand: roundQty(balances.reduce((sum, b) => sum + b.onHand, 0)),
      totalReserved: roundQty(balances.reduce((sum, b) => sum + b.reserved, 0)),
      totalAvailable: roundQty(balances.reduce((sum, b) => sum + b.available, 0)),
      totalInTransit: roundQty(balances.reduce((sum, b) => sum + b.inTransit, 0)),
      shortSkuCount: balances.filter((b) => b.available < 0).length,
    };

    return successResponse({ balances, warehouses, summary });
  } catch (error) {
    return createErrorResponse(error);
  }
}
