import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import { isGrayStage } from "@/lib/gray/feature-flags";
import { requireOpsRole, resolveOperator } from "@/lib/gray/gate";

/**
 * GET /api/gray/cutover
 * 返回切线快照流水（可按 tenantId 过滤）。
 * 快照是回滚安全基线：记录存量库存物化视图与流水最大序号，
 * 回滚只回退该基线之后的增量，存量业务单据不被触碰。
 */
export async function GET(req: NextRequest) {
  try {
    await requireOpsRole(req);
    const sp = req.nextUrl.searchParams;
    const tenantId = sp.get("tenantId") ?? undefined;
    const { limit } = getPaginationParams(sp, 50, 200);

    const cutovers = await grayReleaseDataManager.listCutovers(tenantId, limit);
    return successResponse({
      cutovers,
      limit,
      note: "进入写阶段（S2 及以上）前必须先 POST 生成切线快照；回滚以 ledgerMaxSeq 为界只回退增量",
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/gray/cutover
 * 生成切线快照。租户首次跨入写阶段前必须先生成，否则 applyDecision 会拦截推进。
 * Body: { tenantId, stage, note?, takeInventorySnapshot? }
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireOpsRole(req);
    const body = await parseBody(req);

    const tenantId = String(body.tenantId ?? "").trim();
    if (!tenantId) {
      return createErrorResponse(400, "tenantId 不能为空", "VALIDATION_ERROR");
    }

    // 未显式指定阶段时，以该租户当前阶段为准（快照锚定在「即将进入的写阶段」）
    const current = await grayReleaseDataManager.getTenantStage(tenantId);
    const stage = isGrayStage(body.stage) ? body.stage : current.stage;

    const cutover = await grayReleaseDataManager.recordCutover({
      tenantId,
      stage,
      note: body.note ? String(body.note) : undefined,
      operator: resolveOperator(user, body.operator),
      takeInventorySnapshot: body.takeInventorySnapshot === undefined ? true : Boolean(body.takeInventorySnapshot),
    });

    return successResponse({ cutover }, 201);
  } catch (error) {
    return createErrorResponse(error);
  }
}
