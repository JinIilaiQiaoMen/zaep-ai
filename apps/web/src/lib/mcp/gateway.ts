/**
 * MCP 工具调用网关
 *
 * 所有 MCP 工具调用（无论读写）都经过这里，统一施加：
 *   - 只读工具：限流（在客户端内）+ 审计留痕
 *   - 写工具：功能开关 → 生成待审批动作（不直接落库）
 *   - 审批执行：状态校验 → 幂等去重 → 真实调用 → 审计 → 回写审批单
 *
 * 这样「审批门控 / 幂等 / 审计」三件事只在一处实现，读路径与写路径
 * 共享同一套语义，避免散落在各调用点导致漏保护。
 */

import { logAudit } from "@/lib/audit";

import {
  approveApproval,
  createApproval,
  getApproval,
  markApprovalExecuted,
  markApprovalFailed,
  rejectApproval,
  type ApprovalRecord,
} from "./approval-store";
import {
  buildIdempotencyKey,
  completeIdempotencyKey,
  failIdempotencyKey,
  findIdempotencyRecord,
  reserveIdempotencyKey,
} from "./idempotency";
import type { ToolPolicy } from "./tool-policy";

/** 归一化后的工具结果（由适配层把 MCP content 块转换而来） */
export interface NormalizedToolResult {
  success: boolean;
  content: string;
  error?: string;
}

/** 真实调用入口：由适配层用 McpClient 实现 */
export interface ToolInvoker {
  call(toolName: string, args: Record<string, unknown>): Promise<NormalizedToolResult>;
}

export interface McpExecutionContext {
  userId?: string;
  organizationId?: string;
  ipAddress?: string;
  userAgent?: string;
}

/** 写工具开关：默认关闭，保证「先只读、后写」的放量顺序 */
export function isWriteEnabled(): boolean {
  const raw = (process.env.ZAEP_MCP_WRITE_ENABLED || "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "on";
}

function auditRead(
  server: string,
  namespacedTool: string,
  args: Record<string, unknown>,
  result: NormalizedToolResult,
  context: McpExecutionContext
): void {
  logAudit({
    userId: context.userId,
    organizationId: context.organizationId,
    action: "mcp.tool.read",
    resource: "mcp_tool",
    resourceId: namespacedTool,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    details: {
      server,
      argsSummary: summarize(args),
      success: result.success,
      error: result.error,
    },
  });
}

function auditWrite(
  action: string,
  approval: Pick<ApprovalRecord, "id" | "server" | "namespacedTool" | "args">,
  context: McpExecutionContext,
  extra: Record<string, unknown> = {}
): void {
  logAudit({
    userId: context.userId,
    organizationId: context.organizationId,
    action,
    resource: "mcp_write_approval",
    resourceId: approval.id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    details: {
      server: approval.server,
      tool: approval.namespacedTool,
      argsSummary: summarize(approval.args),
      ...extra,
    },
  });
}

/** 参数摘要：截断长值，避免审计日志被大对象撑爆 */
export function summarize(args: Record<string, unknown>, maxLen = 300): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args ?? {})) {
    const text = typeof value === "string" ? value : JSON.stringify(value);
    out[key] = typeof text === "string" && text.length > maxLen ? `${text.slice(0, maxLen)}…` : value;
  }
  return out;
}

export interface ReadToolParams {
  invoker: ToolInvoker;
  server: string;
  tool: string;
  namespacedTool: string;
  args: Record<string, unknown>;
  context?: McpExecutionContext;
}

/** 执行只读工具（含审计） */
export async function runReadTool(params: ReadToolParams): Promise<NormalizedToolResult> {
  const context = params.context ?? {};
  try {
    const result = await params.invoker.call(params.tool, params.args ?? {});
    auditRead(params.server, params.namespacedTool, params.args ?? {}, result, context);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const result: NormalizedToolResult = { success: false, content: "", error: message };
    auditRead(params.server, params.namespacedTool, params.args ?? {}, result, context);
    return result;
  }
}

export interface SubmitWriteParams {
  server: string;
  tool: string;
  namespacedTool: string;
  args: Record<string, unknown>;
  policy: ToolPolicy;
  context?: McpExecutionContext;
}

/**
 * 提交写工具调用：不执行，只登记待审批动作。
 * 返回结构让编排层/前端知道「需要人工确认」以及审批单号。
 */
export async function submitWriteTool(
  params: SubmitWriteParams,
): Promise<{
  success: boolean;
  requiresApproval: boolean;
  approvalId?: string;
  status?: string;
  risk?: string;
  message: string;
}> {
  const context = params.context ?? {};

  if (!isWriteEnabled()) {
    return {
      success: false,
      requiresApproval: true,
      message:
        "写操作当前未启用（ZAEP_MCP_WRITE_ENABLED=false）。已阻止本次调用，请先在灰度开关中开放写能力。",
    };
  }

  const idempotencyKey = buildIdempotencyKey(params.server, params.tool, params.args);
  const approval = await createApproval({
    server: params.server,
    tool: params.tool,
    namespacedTool: params.namespacedTool,
    args: params.args ?? {},
    idempotencyKey,
    policy: {
      access: params.policy.access,
      risk: params.policy.risk,
      reason: params.policy.reason,
    },
    requestedBy: context.userId,
    organizationId: context.organizationId,
  });

  auditWrite("mcp.tool.write.submit", approval, context, { risk: params.policy.risk });

  return {
    success: true,
    requiresApproval: true,
    approvalId: approval.id,
    status: approval.status,
    risk: approval.policy.risk,
    message: `写操作已登记为待审批动作（${approval.id}），需人工确认后才会真正调用 ${params.namespacedTool}。`,
  };
}

export interface ExecuteApprovalParams {
  approvalId: string;
  /** 按服务名解析出可调用的 invoker */
  resolveInvoker: (server: string) => ToolInvoker | undefined;
  context?: McpExecutionContext;
}

export interface ExecuteApprovalResult {
  ok: boolean;
  status: ApprovalRecord["status"] | "not_found";
  approval?: ApprovalRecord;
  result?: NormalizedToolResult;
  message: string;
}

/**
 * 执行已审批通过的写动作。
 *
 * 幂等语义：以审批单携带的幂等键去重——同一业务意图重复提交时，
 * 第二次直接返回首次结果，不产生重复单据。
 */
export async function executeApproval(
  params: ExecuteApprovalParams
): Promise<ExecuteApprovalResult> {
  const context = params.context ?? {};
  const approval = await getApproval(params.approvalId);

  if (!approval) {
    return { ok: false, status: "not_found", message: `审批单不存在：${params.approvalId}` };
  }

  // 幂等优先：同一业务意图若已成功执行过，直接回放首次结果。
  // 必须在「审批状态校验」之前判断——因为首次执行成功后审批单会流转为
  // executed，若先校验状态，重复调用会被误判为非法而拿不到幂等结果。
  const succeeded = await findIdempotencyRecord(approval.idempotencyKey);
  if (succeeded?.status === "succeeded") {
    const cached = succeeded.result as NormalizedToolResult | undefined;
    if (approval.status === "approved") {
      await markApprovalExecuted(approval.id, cached);
    }
    auditWrite("mcp.tool.write.execute_replayed", approval, context, {
      idempotencyKey: approval.idempotencyKey,
    });
    return {
      ok: true,
      status: "executed",
      approval: await getApproval(approval.id),
      result: cached,
      message: "检测到重复提交，已返回首次执行结果（幂等命中，未重复落库）",
    };
  }

  if (approval.status !== "approved") {
    return {
      ok: false,
      status: approval.status,
      approval,
      message: `审批单状态为 ${approval.status}，仅 approved 状态可执行`,
    };
  }

  const invoker = params.resolveInvoker(approval.server);
  if (!invoker) {
    const message = `未找到服务 ${approval.server} 的可用连接，无法执行`;
    await markApprovalFailed(approval.id, message);
    auditWrite("mcp.tool.write.execute_failed", approval, context, { error: message });
    return { ok: false, status: "failed", approval: await getApproval(approval.id), message };
  }

  const reservation = await reserveIdempotencyKey(approval.idempotencyKey, {
    server: approval.server,
    tool: approval.tool,
  });

  if (!reservation.reserved) {
    const existing = reservation.existing;
    if (existing?.status === "succeeded") {
      const cached = existing.result as NormalizedToolResult | undefined;
      await markApprovalExecuted(approval.id, cached);
      auditWrite("mcp.tool.write.execute_replayed", approval, context, {
        idempotencyKey: approval.idempotencyKey,
      });
      return {
        ok: true,
        status: "executed",
        approval: await getApproval(approval.id),
        result: cached,
        message: "检测到重复提交，已返回首次执行结果（幂等命中，未重复落库）",
      };
    }
    return {
      ok: false,
      status: approval.status,
      approval,
      message: "同一业务意图正在执行中或此前失败待重试，已阻止并发重复提交",
    };
  }

  try {
    const result = await invoker.call(approval.tool, approval.args);
    if (result.success) {
      await completeIdempotencyKey(approval.idempotencyKey, result);
      await markApprovalExecuted(approval.id, result);
      auditWrite("mcp.tool.write.executed", approval, context, {
        idempotencyKey: approval.idempotencyKey,
      });
      return {
        ok: true,
        status: "executed",
        approval: await getApproval(approval.id),
        result,
        message: "写操作执行成功",
      };
    }

    await failIdempotencyKey(approval.idempotencyKey, result.error || "工具返回失败");
    await markApprovalFailed(approval.id, result.error || "工具返回失败");
    auditWrite("mcp.tool.write.execute_failed", approval, context, { error: result.error });
    return {
      ok: false,
      status: "failed",
      approval: await getApproval(approval.id),
      result,
      message: result.error || "写操作执行失败",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failIdempotencyKey(approval.idempotencyKey, message);
    await markApprovalFailed(approval.id, message);
    auditWrite("mcp.tool.write.execute_failed", approval, context, { error: message });
    return { ok: false, status: "failed", approval: await getApproval(approval.id), message };
  }
}

export { approveApproval, rejectApproval, getApproval };
