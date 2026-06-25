import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError, parseJson } from "@/lib/api-utils";
import { queryAuditLogs } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId") || undefined;
    const action = searchParams.get("action") || undefined;
    const resource = searchParams.get("resource") || undefined;
    const organizationId = searchParams.get("organizationId") || undefined;
    const startTime = searchParams.get("startTime") || undefined;
    const endTime = searchParams.get("endTime") || undefined;
    const limit = parseInt(searchParams.get("limit") || "50");
    const offset = parseInt(searchParams.get("offset") || "0");

    const result = queryAuditLogs({
      userId,
      action,
      resource,
      organizationId,
      startTime,
      endTime,
      limit,
      offset,
    });

    return successResponse(result, "获取审计日志成功");
  } catch (error) {
    return errorResponse(error, "获取审计日志失败");
  }
}
