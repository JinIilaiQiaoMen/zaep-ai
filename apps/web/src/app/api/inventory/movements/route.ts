import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { inventoryDataManager } from "@/storage/database/inventoryDataManager";
import { isMovementType, MOVEMENT_TYPES } from "@/lib/inventory/ledger-core";
import { requireGrayFlag } from "@/lib/gray/gate";

/**
 * GET /api/inventory/movements
 * 查询库存流水（唯一真相来源）。
 *
 * Query: sku, warehouseId, movementType, refType, refId, from, to, limit, offset
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { limit, offset } = getPaginationParams(sp, 100, 1000);
    const movementTypeRaw = sp.get("movementType");

    const movements = await inventoryDataManager.listMovements({
      sku: sp.get("sku") || undefined,
      warehouseId: sp.get("warehouseId") || undefined,
      movementType: isMovementType(movementTypeRaw) ? movementTypeRaw : undefined,
      refType: sp.get("refType") || undefined,
      refId: sp.get("refId") || undefined,
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      limit,
      offset,
    });

    return successResponse({ movements, limit, offset, movementTypes: MOVEMENT_TYPES });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/inventory/movements
 * 记一笔库存变动。支持幂等键：同一 idempotencyKey 重复提交只记一次账。
 *
 * Body:
 * {
 *   movementType: "purchase_in" | "sale_out" | ...,
 *   sku, warehouseId, quantity,      // quantity 为正数，方向由 movementType 决定
 *   unitCost?, batchNo?, refType?, refId?, operator?, note?, occurredAt?,
 *   productId?, idempotencyKey?
 * }
 */
export async function POST(req: NextRequest) {
  try {
    await requireGrayFlag("erp.inventory.ledger", req);
    const body = await parseBody(req);

    if (!isMovementType(body.movementType)) {
      return createErrorResponse(
        400,
        `无效的 movementType，可选值：${MOVEMENT_TYPES.join(", ")}`,
        "VALIDATION_ERROR"
      );
    }

    const result = await inventoryDataManager.recordMovement({
      movementType: body.movementType,
      sku: body.sku,
      warehouseId: body.warehouseId,
      quantity: Number(body.quantity),
      unitCost: body.unitCost === undefined ? undefined : Number(body.unitCost),
      batchNo: body.batchNo,
      refType: body.refType,
      refId: body.refId,
      operator: body.operator,
      note: body.note,
      occurredAt: body.occurredAt,
      productId: body.productId,
      idempotencyKey: body.idempotencyKey,
      groupId: body.groupId,
    });

    // 幂等命中返回 200，真实记账返回 201
    return successResponse(result, result.applied ? 201 : 200);
  } catch (error) {
    return createErrorResponse(error);
  }
}
