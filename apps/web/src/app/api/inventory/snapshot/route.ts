import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { inventoryDataManager } from "@/storage/database/inventoryDataManager";

/**
 * GET /api/inventory/snapshot
 * 读取每个 SKU×仓库 的最近一次快照。
 *
 * Query: sku, warehouseId
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const snapshot = await inventoryDataManager.getLatestSnapshot({
      sku: sp.get("sku") || undefined,
      warehouseId: sp.get("warehouseId") || undefined,
    });
    return successResponse(snapshot);
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/inventory/snapshot
 * 把当前流水聚合结果物化为一份快照，并记录覆盖到的最大流水序号。
 *
 * Body: { sku?, warehouseId? }  —— 不传则对全量做快照
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req).catch(() => ({} as any));
    const batch = await inventoryDataManager.takeSnapshot({
      sku: body.sku || undefined,
      warehouseId: body.warehouseId || undefined,
    });
    return successResponse(batch, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
