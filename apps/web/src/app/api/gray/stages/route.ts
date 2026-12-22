import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import { GRAY_STAGES, STAGE_LABELS, crossesWriteBoundary, isGrayStage } from "@/lib/gray/feature-flags";
import { requireOpsRole, resolveOperator } from "@/lib/gray/gate";

/**
 * GET /api/gray/stages
 * 带 tenantId：返回单个租户的当前阶段。
 * 不带：返回全部租户阶段（分批放量总览）。
 */
export async function GET(req: NextRequest) {
  try {
    // 全量租户阶段列表属于运维数据，只读也需要运维角色
    await requireOpsRole(req);
    const tenantId = req.nextUrl.searchParams.get("tenantId");
    if (tenantId) {
      const stage = await grayReleaseDataManager.getTenantStage(tenantId);
      return successResponse({ stage });
    }

    const stages = await grayReleaseDataManager.listTenantStages();
    return successResponse({
      stages,
      stagesMeta: GRAY_STAGES.map((s) => ({ stage: s, label: STAGE_LABELS[s] })),
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * PUT /api/gray/stages
 * 显式调整租户阶段（放量或人工回退）。
 * Body: { tenantId, stage, percent?, reason?, updatedBy? }
 *
 * 高危操作：需要 admin/运维角色。跨入写阶段（S1→S2+）前必须先有切线快照，
 * 否则回滚无法界定增量边界，直接拒绝。
 */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireOpsRole(req);
    const body = await parseBody(req);

    if (!isGrayStage(body.stage)) {
      return createErrorResponse(400, `未知灰度阶段：${String(body.stage)}`, "VALIDATION_ERROR");
    }

    const tenantId = String(body.tenantId ?? "").trim();
    if (!tenantId) {
      return createErrorResponse(400, "tenantId 不能为空", "VALIDATION_ERROR");
    }

    const current = await grayReleaseDataManager.getTenantStage(tenantId);
    if (crossesWriteBoundary(current.stage, body.stage)) {
      const cutover = await grayReleaseDataManager.latestCutover(tenantId);
      if (!cutover) {
        return createErrorResponse(
          400,
          `租户 ${tenantId} 从 ${current.stage} 进入写阶段 ${body.stage} 前必须先生成切线快照（POST /api/gray/cutover）`,
          "VALIDATION_ERROR"
        );
      }
    }

    const stage = await grayReleaseDataManager.upsertTenantStage({
      tenantId,
      stage: body.stage,
      percent: body.percent === undefined || body.percent === null ? null : Number(body.percent),
      reason: body.reason ? String(body.reason) : "",
      updatedBy: resolveOperator(user, body.updatedBy),
    });

    return successResponse({ stage });
  } catch (error) {
    return createErrorResponse(error);
  }
}
