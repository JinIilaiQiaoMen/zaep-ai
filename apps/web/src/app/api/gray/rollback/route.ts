import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import {
  DEFAULT_ROLLBACK_WINDOW_HOURS,
  GRAY_STAGES,
  isGrayStage,
  isWithinRollbackWindow,
} from "@/lib/gray/feature-flags";
import { previousStage } from "@/lib/gray/metrics";
import { requireOpsRole, resolveOperator } from "@/lib/gray/gate";

const ROLLBACK_WINDOW_HOURS = Number(process.env.GRAY_ROLLBACK_WINDOW_HOURS) || DEFAULT_ROLLBACK_WINDOW_HOURS;

/**
 * GET /api/gray/rollback
 * 返回回滚事件流水 + 补单清单（双写死信中待处理的部分）。
 *
 * 注意「只回滚增量，不回滚存量」：本接口只改灰度阶段与开关，
 * 不触碰任何业务单据——存量数据以切线前快照为准，避免二次污染。
 */
export async function GET(req: NextRequest) {
  try {
    // 回滚流水与补单清单属于运维数据，只读也需要运维角色
    await requireOpsRole(req);
    const sp = req.nextUrl.searchParams;
    const tenantId = sp.get("tenantId") ?? undefined;
    const { limit } = getPaginationParams(sp, 50, 200);

    const [events, pendingBackfill] = await Promise.all([
      grayReleaseDataManager.listRollbackEvents(tenantId, limit),
      grayReleaseDataManager.listDeadLetters({ status: "pending", limit }),
    ]);

    return successResponse({
      events,
      pendingBackfill,
      rollbackWindowHours: ROLLBACK_WINDOW_HOURS,
      stages: GRAY_STAGES,
      note: "回滚仅调整灰度阶段与开关，不改写业务单据；存量数据以切线前快照为准",
    });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/gray/rollback
 * 人工回滚：把租户阶段回退一档（或指定档位）。
 * Body: { tenantId, toStage?, reason, operator?, force? }
 *
 * 回滚窗口：距上次阶段变更超过 GRAY_ROLLBACK_WINDOW_HOURS（默认 72h）后，
 * 默认拒绝回滚并提示转正向修复；确需回滚须显式 force=true 并由人工承担风险。
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireOpsRole(req);
    const body = await parseBody(req);

    const tenantId = String(body.tenantId ?? "").trim();
    if (!tenantId) {
      return createErrorResponse(400, "tenantId 不能为空", "VALIDATION_ERROR");
    }

    const reason = String(body.reason ?? "").trim();
    if (!reason) {
      return createErrorResponse(400, "回滚必须填写 reason，便于事后追溯", "VALIDATION_ERROR");
    }

    const current = await grayReleaseDataManager.getTenantStage(tenantId);
    const toStage = isGrayStage(body.toStage) ? body.toStage : previousStage(current.stage);

    if (!toStage) {
      return createErrorResponse(
        400,
        `租户 ${tenantId} 已在最低阶段 ${current.stage}，无可回退档位，请人工定位问题`,
        "VALIDATION_ERROR"
      );
    }

    const withinWindow = isWithinRollbackWindow(current.updatedAt, ROLLBACK_WINDOW_HOURS);
    if (!withinWindow && body.force !== true) {
      return createErrorResponse(
        409,
        `距上次阶段变更已超出回滚窗口（${ROLLBACK_WINDOW_HOURS}h），请转正向修复；确需回滚请显式 force=true`,
        "ROLLBACK_WINDOW_EXPIRED"
      );
    }

    const { event, stage } = await grayReleaseDataManager.applyDecision({
      tenantId,
      fromStage: current.stage,
      decision: {
        action: "rollback",
        target: toStage,
        reason: withinWindow ? reason : `${reason}（已超回滚窗口，人工强制回滚）`,
      },
      operator: resolveOperator(user, body.operator),
    });

    return successResponse({ event, stage, withinWindow });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * PATCH /api/gray/rollback
 * 补单工具：回滚期间新系统产生的单据，重放成功或确认无需补单后销账。
 * Body: { deadLetterId, status: 'replayed' | 'discarded' }
 */
export async function PATCH(req: NextRequest) {
  try {
    await requireOpsRole(req);
    const body = await parseBody(req);

    const deadLetterId = String(body.deadLetterId ?? "").trim();
    if (!deadLetterId) {
      return createErrorResponse(400, "deadLetterId 不能为空", "VALIDATION_ERROR");
    }

    if (body.status !== "replayed" && body.status !== "discarded") {
      return createErrorResponse(400, "status 只能是 replayed 或 discarded", "VALIDATION_ERROR");
    }

    const deadLetter = await grayReleaseDataManager.resolveDeadLetter(deadLetterId, body.status);
    return successResponse({ deadLetter });
  } catch (error) {
    return createErrorResponse(error);
  }
}
