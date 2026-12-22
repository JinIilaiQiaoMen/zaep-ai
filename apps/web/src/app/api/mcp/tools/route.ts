import { NextResponse } from "next/server";

import { connectMcp } from "@/lib/mcp/invoke";

/**
 * MCP 工具列表
 *
 * 供前端展示「已接入哪些 MCP 服务、每个服务下有哪些工具、哪些是写操作」。
 * 未配置或连接失败时仍返回 200，用 success:false + message 说明原因，
 * 让前端能把「没配置」和「配置了但连不上」区分开。
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const { manager, error } = await connectMcp();

  if (!manager) {
    return NextResponse.json({
      success: false,
      message: error || "MCP 服务不可用",
      servers: [],
      tools: [],
    });
  }

  try {
    const statuses = manager.getStatuses();
    const servers = statuses.map((status) => ({
      name: status.name,
      status: status.connected ? "connected" : "failed",
      toolCount: status.toolCount,
      error: status.error,
    }));

    const tools = manager.getToolDetails().map((detail) => ({
      server: detail.server,
      name: detail.namespacedName,
      description: detail.description,
      isWrite: detail.isWrite,
    }));

    const connected = servers.filter((server) => server.status === "connected").length;
    if (connected === 0) {
      const reasons = servers
        .map((server) => `${server.name}：${server.error || "未发现可用工具"}`)
        .join("；");
      return NextResponse.json({
        success: false,
        message: reasons ? `MCP 服务均未连接成功（${reasons}）` : "MCP 服务均未连接成功",
        servers,
        tools,
      });
    }

    return NextResponse.json({ success: true, servers, tools });
  } finally {
    await manager.closeAll().catch(() => undefined);
  }
}
