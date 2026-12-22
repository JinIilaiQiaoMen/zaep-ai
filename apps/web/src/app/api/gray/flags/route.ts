import { NextRequest } from "next/server";
import { successResponse, createErrorResponse, parseBody } from "@/lib/api-utils";
import { grayReleaseDataManager } from "@/storage/database/grayReleaseDataManager";
import { FLAG_REGISTRY, isFlagKey } from "@/lib/gray/feature-flags";
import { requireOpsRole, resolveOperator } from "@/lib/gray/gate";

/**
 * GET /api/gray/flags
 * 不带 tenantId：返回全部开关的配置态与登记表（供运营看板）。
 * 带 tenantId：返回该租户的解析结果（开关 × 阶段 → 是否放行）。
 */
export async function GET(req: NextRequest) {
  try {
    // 开关配置与任意租户解析结果属于运维数据，只读也需要运维角色
    await requireOpsRole(req);
    const tenantId = req.nextUrl.searchParams.get("tenantId");
    if (tenantId) {
      const resolved = await grayReleaseDataManager.resolveFlags({ tenantId });
      return successResponse(resolved);
    }

    const flags = await grayReleaseDataManager.listFlags();
    return successResponse({ flags, registry: Object.values(FLAG_REGISTRY) });
  } catch (error) {
    return createErrorResponse(error);
  }
}

/**
 * PUT /api/gray/flags
 * Body: { key, enabled?, percent?, tenantAllowlist?, tenantBlocklist?,
 *         shopAllowlist?, warehouseAllowlist?, updatedBy? }
 */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireOpsRole(req);
    const body = await parseBody(req);

    if (!isFlagKey(body.key)) {
      return createErrorResponse(400, `未知功能开关：${String(body.key)}`, "VALIDATION_ERROR");
    }

    const toList = (value: unknown): string[] | undefined =>
      Array.isArray(value) ? value.map((v) => String(v)) : undefined;

    const flag = await grayReleaseDataManager.upsertFlag({
      key: body.key,
      enabled: body.enabled === undefined ? undefined : Boolean(body.enabled),
      percent:
        body.percent === undefined ? undefined : body.percent === null ? null : Number(body.percent),
      tenantAllowlist: toList(body.tenantAllowlist),
      tenantBlocklist: toList(body.tenantBlocklist),
      shopAllowlist: toList(body.shopAllowlist),
      warehouseAllowlist: toList(body.warehouseAllowlist),
      updatedBy: resolveOperator(user, body.updatedBy),
    });

    return successResponse({ flag });
  } catch (error) {
    return createErrorResponse(error);
  }
}
