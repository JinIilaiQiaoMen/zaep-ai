import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody, getPaginationParams } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import { isShadowDimension } from "@/lib/gray/shadow";
import { requireOpsRole } from "@/lib/gray/gate";

/**
 * GET /api/gray/shadow
 * 带 runId：返回该次比对的逐笔差异明细。
 * 带 dimension：返回该维度最近一次比对。
 * 不带：返回比对历史。
 */
export async function GET(req: NextRequest) {
  try {
    // 影子比对结果属于运维数据，只读也需要运维角色
    await requireOpsRole(req);
    const sp = req.nextUrl.searchParams;

    const runId = sp.get("runId");
    if (runId) {
      const diffs = await grayReleaseDataManager.listShadowDiffs(runId);
      return successResponse({ runId, diffs });
    }

    const dimension = sp.get("dimension");
    if (dimension && isShadowDimension(dimension)) {
      const run = await grayReleaseDataManager.latestShadowRun(dimension);
      return successResponse({ run });
    }

    const { limit } = getPaginationParams(sp, 50, 200);
    const runs = await grayReleaseDataManager.listShadowRuns(limit);
    return successResponse({ runs, limit });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * POST /api/gray/shadow
 * 提交一次影子比对：主路径（老系统，权威）与影子路径（新系统）的逐笔记录。
 * Body: { dimension?, primary: [{ key, quantity?, amount? }], shadow: [...], note?, epsilon? }
 */
export async function POST(req: NextRequest) {
  try {
    // 写入比对结果属灰度写操作：人工需 admin 角色，定时调度需 x-gray-ops-token
    await requireOpsRole(req);
    const body = await parseBody(req);

    const dimension = isShadowDimension(body.dimension) ? body.dimension : undefined;
    const primary = Array.isArray(body.primary) ? body.primary : [];
    const shadow = Array.isArray(body.shadow) ? body.shadow : [];

    if (primary.length === 0 && shadow.length === 0) {
      return createErrorResponse(400, "primary 与 shadow 不能同时为空", "VALIDATION_ERROR");
    }

    const { run, result } = await grayReleaseDataManager.recordShadowRun({
      dimension,
      primary: primary.map((r: any) => ({
        key: String(r?.key ?? ""),
        dimension: isShadowDimension(r?.dimension) ? r.dimension : dimension ?? "inventory",
        quantity: r?.quantity === undefined || r?.quantity === null ? undefined : Number(r.quantity),
        amount: r?.amount === undefined || r?.amount === null ? undefined : Number(r.amount),
      })),
      shadow: shadow.map((r: any) => ({
        key: String(r?.key ?? ""),
        dimension: isShadowDimension(r?.dimension) ? r.dimension : dimension ?? "inventory",
        quantity: r?.quantity === undefined || r?.quantity === null ? undefined : Number(r.quantity),
        amount: r?.amount === undefined || r?.amount === null ? undefined : Number(r.amount),
      })),
      note: body.note ? String(body.note) : undefined,
      epsilon: body.epsilon === undefined ? undefined : Number(body.epsilon),
    });

    return successResponse({ run, result });
  } catch (error) {
    return createErrorResponse(error);
  }
}
