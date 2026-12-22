import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import { GRAY_THRESHOLDS } from "@/lib/gray/metrics";
import { isGrayStage } from "@/lib/gray/feature-flags";
import { requireOpsRole } from "@/lib/gray/gate";

/**
 * GET /api/gray/metrics
 * 带 tenantId + evaluate=1：实时采集并评估（不落快照）。
 * 带 tenantId：返回该租户的指标快照历史。
 * 不带：返回全局指标快照历史。
 */
export async function GET(req: NextRequest) {
  try {
    // 指标快照与实时评估属于运维数据，只读也需要运维角色
    await requireOpsRole(req);
    const sp = req.nextUrl.searchParams;
    const tenantId = sp.get("tenantId") ?? undefined;

    if (sp.get("evaluate") === "1") {
      const stageParam = sp.get("stage");
      const evaluated = await grayReleaseDataManager.evaluateAndRecord({
        tenantId,
        stage: isGrayStage(stageParam) ? stageParam : undefined,
        persist: false,
      });
      return successResponse({ ...evaluated, thresholds: GRAY_THRESHOLDS });
    }

    const { limit } = getPaginationParams(sp, 50, 200);
    const snapshots = await grayReleaseDataManager.listMetricSnapshots(limit, tenantId);
    return successResponse({ snapshots, limit, thresholds: GRAY_THRESHOLDS });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/gray/metrics
 * 采集 → 判据 → 落快照；可选择直接应用阶段动作（放量或回退）。
 * Body: { tenantId?, stage?, metrics?, windowStart?, windowEnd?, apply?, operator? }
 */
export async function POST(req: NextRequest) {
  try {
    await requireOpsRole(req);
    const body = await parseBody(req);

    const evaluated = await grayReleaseDataManager.evaluateAndRecord({
      tenantId: body.tenantId ? String(body.tenantId) : undefined,
      stage: isGrayStage(body.stage) ? body.stage : undefined,
      metrics: body.metrics && typeof body.metrics === "object" ? body.metrics : undefined,
      windowStart: body.windowStart ? String(body.windowStart) : undefined,
      windowEnd: body.windowEnd ? String(body.windowEnd) : undefined,
    });

    if (body.apply !== true) {
      return successResponse({ ...evaluated, applied: false });
    }

    const { event, stage } = await grayReleaseDataManager.applyDecision({
      tenantId: evaluated.tenantId,
      fromStage: evaluated.stage,
      decision: evaluated.decision,
      metricSnapshotId: evaluated.snapshot?.id ?? null,
      operator: body.operator ? String(body.operator) : undefined,
    });

    return successResponse({ ...evaluated, applied: true, event, currentStage: stage });
  } catch (error) {
    return createErrorResponse(error);
  }
}
