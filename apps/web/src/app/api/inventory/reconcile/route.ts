import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { inventoryDataManager } from "@/storage/database/inventoryDataManager";

/**
 * GET /api/inventory/reconcile
 * 查询历史对账任务。
 *
 * Query: limit
 */
export async function GET(req: NextRequest) {
  try {
    const limit = Number(req.nextUrl.searchParams.get("limit")) || 20;
    const runs = await inventoryDataManager.listReconciliationRuns(limit);
    return successResponse({ runs });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/inventory/reconcile
 * 以流水聚合余额为基准，与最近一次快照比对并落一份对账报告。
 *
 * Body: { note? }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req).catch(() => ({} as any));
    const result = await inventoryDataManager.reconcile({ note: body.note });
    return successResponse(result, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
