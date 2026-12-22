import { NextRequest } from "next/server";

import {
  AppError,
  errorResponse,
  parseJson,
  successResponse,
} from "@/lib/api-utils";
import { getUserFromRequest } from "@/lib/auth";
import {
  approveApproval,
  executeApproval,
  getApproval,
  listApprovals,
  rejectApproval,
} from "@/lib/mcp";
import { setupMcpTools, type McpManager } from "@/lib/mcp/McpManager";
import { ToolRegistry } from "@/lib/agent-collab/ToolRegistry";
import type { ApprovalStatus } from "@/lib/mcp/approval-store";

/**
 * MCP 写操作审批单接口
 *
 * 写操作是风险分水岭：智能体只能提交「待审批动作」，必须由人工在此
 * 确认后才真正调用 ERP 写接口。因此本接口对读与写都要求登录身份，
 * 审批动作会带审批人写入审计日志。
 */

function parseStatus(value: string | null): ApprovalStatus | undefined {
  const allowed: ApprovalStatus[] = ["pending", "approved", "rejected", "executed", "failed"];
  return value && allowed.includes(value as ApprovalStatus)
    ? (value as ApprovalStatus)
    : undefined;
}

async function requireUser(request: NextRequest) {
  const user = await getUserFromRequest(request);
  if (!user) {
    throw AppError.unauthorized("审批写操作需要登录身份");
  }
  return user;
}

function contextFrom(request: NextRequest, user: { id: string; userId?: string }) {
  return {
    userId: user.userId || user.id,
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined,
    userAgent: request.headers.get("user-agent") || undefined,
  };
}

export async function GET(request: NextRequest) {
  try {
    await requireUser(request);
    const { searchParams } = new URL(request.url);

    const approvals = await listApprovals({
      status: parseStatus(searchParams.get("status")),
      server: searchParams.get("server") || undefined,
      limit: Number(searchParams.get("limit") || 100),
    });

    return successResponse({ approvals, total: approvals.length }, "获取审批单成功");
  } catch (error) {
    return errorResponse(error, "获取审批单失败");
  }
}

interface ApprovalActionBody {
  id?: string;
  action?: "approve" | "reject" | "execute";
  note?: string;
}

export async function POST(request: NextRequest) {
  let manager: McpManager | null = null;
  try {
    const user = await requireUser(request);
    const body = await parseJson<ApprovalActionBody>(request);

    const id = body.id?.trim();
    const action = body.action;
    if (!id) throw AppError.validation("缺少审批单 id");
    if (!action || !["approve", "reject", "execute"].includes(action)) {
      throw AppError.validation("action 必须为 approve / reject / execute");
    }

    const context = contextFrom(request, user);

    if (action === "approve") {
      const updated = await approveApproval(id, context.userId, body.note);
      if (!updated) throw AppError.conflict("审批单不存在或状态不允许审批");
      return successResponse(updated, "已批准，可在确认无误后执行");
    }

    if (action === "reject") {
      const updated = await rejectApproval(id, context.userId, body.note);
      if (!updated) throw AppError.conflict("审批单不存在或状态不允许驳回");
      return successResponse(updated, "已驳回");
    }

    // action === "execute"：真正调用 ERP 写接口，幂等键保证不重复落库
    const approval = await getApproval(id);
    if (!approval) throw AppError.notFound("审批单不存在");
    if (approval.status !== "approved") {
      throw AppError.conflict(`审批单状态为 ${approval.status}，仅 approved 可执行`);
    }

    const registry = new ToolRegistry({ baseUrl: "" });
    manager = await setupMcpTools(registry);
    if (!manager) {
      throw AppError.serviceUnavailable("未配置任何可用的 MCP 服务，无法执行写操作");
    }

    const result = await executeApproval({
      approvalId: id,
      resolveInvoker: (server) => manager!.resolveInvoker(server),
      context,
    });

    if (!result.ok) {
      return errorResponse(
        AppError.internal(result.message, { approval: result.approval }),
        "写操作执行失败"
      );
    }

    return successResponse(
      { approval: result.approval, result: result.result },
      result.message
    );
  } catch (error) {
    return errorResponse(error, "审批操作失败");
  } finally {
    await manager?.closeAll().catch(() => undefined);
  }
}
