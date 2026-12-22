import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { agentManager } from "@/storage/database";
import {
  loadAgentApiConfigs,
  saveAgentApiConfig,
  deleteAgentApiConfig,
} from "@/storage/database/mockPersistence";

/**
 * GET /api/agents/[id]/api-configs
 * 获取智能体关联的 API 配置列表
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const agent = await agentManager.getAgentById(id);
    if (!agent) {
      return NextResponse.json({ error: "智能体不存在" }, { status: 404 });
    }
    const configs = await loadAgentApiConfigs(id);
    return NextResponse.json({ success: true, configs, count: configs.length });
  } catch (error) {
    console.error("Failed to get agent api configs:", error);
    return NextResponse.json({ error: "获取 API 配置失败" }, { status: 500 });
  }
}

/**
 * POST /api/agents/[id]/api-configs
 * 创建新的 API 配置，并自动将 API 名称同步到智能体的 capabilities（能力标签）
 * body: { name, url, method?, type?, description?, ... }
 * 特殊 action: { action: "sync" } - 仅同步现有 API 配置的能力到 agent，不新建
 * 特殊 action: { action: "delete", configId } - 删除指定配置
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const agent = await agentManager.getAgentById(id);
    if (!agent) {
      return NextResponse.json({ error: "智能体不存在" }, { status: 404 });
    }

    const body = await parseBody(request);

    // 删除配置
    if (body.action === "delete" && body.configId) {
      await deleteAgentApiConfig(body.configId);
      // 重新同步能力
      const existingCaps = Array.isArray(agent.capabilities) ? agent.capabilities as string[] : [];
      const synced = await syncCapabilitiesFromApiConfigs(id, existingCaps);
      return NextResponse.json({ success: true, message: "已删除并同步能力", capabilities: synced });
    }

    // 仅同步能力
    if (body.action === "sync") {
      const existingCaps = Array.isArray(agent.capabilities) ? agent.capabilities as string[] : [];
      const synced = await syncCapabilitiesFromApiConfigs(id, existingCaps);
      return NextResponse.json({ success: true, message: "能力已同步", capabilities: synced });
    }

    // 创建新配置
    const newConfig = {
      id: body.id || Date.now().toString(),
      agentId: id,
      name: body.name || "未命名 API",
      type: body.type || "REST",
      url: body.url || "",
      method: body.method || "GET",
      headers: body.headers || null,
      queryParams: body.queryParams || null,
      bodyTemplate: body.bodyTemplate || null,
      authType: body.authType || null,
      authConfig: body.authConfig || null,
      description: body.description || null,
      isActive: body.isActive !== false,
      timeout: body.timeout ?? 30000,
      retryCount: body.retryCount ?? 0,
      rateLimit: body.rateLimit ?? 60,
      metadata: body.metadata || null,
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
    await saveAgentApiConfig(newConfig);

    // 自动同步能力：将新 API 名称合并到 agent.capabilities
    const currentCaps: string[] = Array.isArray(agent.capabilities) ? agent.capabilities as string[] : [];
    if (!currentCaps.includes(newConfig.name)) {
      const updatedCaps = [...currentCaps, newConfig.name];
      await agentManager.updateAgent(id, { capabilities: updatedCaps });
    }

    return NextResponse.json({ success: true, config: newConfig, message: "API 配置已创建，能力已同步" });
  } catch (error) {
    console.error("Failed to create agent api config:", error);
    return NextResponse.json({ error: "创建 API 配置失败" }, { status: 500 });
  }
}

/**
 * 从所有 API 配置的 name 合并能力标签到 agent.capabilities（去重）
 * 返回合并后的能力列表（但不会持久化 agent，调用方需自行 updateAgent）
 */
async function syncCapabilitiesFromApiConfigs(agentId: string, existingCaps: string[]): Promise<string[]> {
  const configs = await loadAgentApiConfigs(agentId);
  const apiNames = configs.map((c: any) => c.name).filter(Boolean);
  // 合并去重，保留原有能力 + 新增 API 名称
  const merged = Array.from(new Set([...existingCaps, ...apiNames]));
  return merged;
}
