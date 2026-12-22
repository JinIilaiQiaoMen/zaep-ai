import { NextRequest, NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api-utils";
import { connectMcp, invokeMcpTool } from "@/lib/mcp/invoke";
import type { McpExecutionContext } from "@/lib/mcp/gateway";

/**
 * 调用单个 MCP 工具
 *
 * 读写分流交给 lib/mcp/gateway：只读工具直接执行并审计，
 * 写工具只登记待审批动作（返回 approvalId），不会真正落库。
 */

export const dynamic = "force-dynamic";

interface CallBody {
  toolName?: string;
  args?: Record<string, unknown>;
}

function contextFrom(request: NextRequest): McpExecutionContext {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined,
    userAgent: request.headers.get("user-agent") || undefined,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseJson<CallBody>(request);
    const toolName = typeof body.toolName === "string" ? body.toolName.trim() : "";
    if (!toolName) {
      return NextResponse.json(
        { success: false, error: "缺少 toolName（要调用的 MCP 工具名）" },
        { status: 400 }
      );
    }

    const args =
      body.args && typeof body.args === "object" && !Array.isArray(body.args)
        ? body.args
        : {};

    const context = contextFrom(request);
    const { manager, error } = await connectMcp({ context });
    if (!manager) {
      return NextResponse.json({ success: false, error: error || "MCP 服务不可用" });
    }

    try {
      const outcome = await invokeMcpTool({ manager, toolName, args, context });

      if (!outcome.success) {
        return NextResponse.json({
          success: false,
          error: outcome.error || outcome.message || `MCP 工具 ${toolName} 调用失败`,
          ...(outcome.approvalId ? { approvalId: outcome.approvalId } : {}),
        });
      }

      return NextResponse.json({
        success: true,
        result: {
          server: outcome.server,
          tool: outcome.tool,
          content: outcome.content ?? null,
          requiresApproval: outcome.requiresApproval ?? false,
          approvalId: outcome.approvalId,
        },
        ...(outcome.message ? { message: outcome.message } : {}),
      });
    } finally {
      await manager.closeAll().catch(() => undefined);
    }
  } catch (error) {
    return errorResponse(error, "MCP 工具调用失败");
  }
}
