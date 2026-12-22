import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { inventoryDataManager } from "@/storage/database/inventoryDataManager";

/**
 * GET /api/inventory/warehouses
 * 仓库列表（首次访问会自动创建默认主仓）。
 */
export async function GET() {
  try {
    const warehouses = await inventoryDataManager.listWarehouses();
    return successResponse({ warehouses });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/inventory/warehouses
 * 新建/更新仓库（按 id 或 code 命中即更新）。
 *
 * Body: { id?, code, name, type?, country?, isActive? }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req);
    const warehouse = await inventoryDataManager.upsertWarehouse({
      id: body.id,
      code: body.code,
      name: body.name,
      type: body.type,
      country: body.country,
      isActive: body.isActive,
    });
    return successResponse(warehouse, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
