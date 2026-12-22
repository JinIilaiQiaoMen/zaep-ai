import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { ContentAgentConfig } from "@/types/publish";
import { getConfig, saveConfig, type PublishScope } from "@/lib/publish/store";
import { resolvePublishScope } from "@/lib/publish/scope";

// 获取默认配置（id 绑定归属作用域，避免不同用户互相覆盖同一行）
function getDefaultConfig(scope: PublishScope = {}): ContentAgentConfig {
  const owner = (scope.ownerId ?? "").trim();
  return {
    id: owner ? `default:${owner}` : "default",
    name: "默认内容Agent",
    dailyLimit: 10,
    contentStyle: "professional",
    contentLength: "medium",
    generalization: "balanced",
    targetAudience: [],
    keywords: ["跨境电商", "品牌出海"],
    publishWindows: [
      { start: "09:00", end: "11:00", weight: 8 },
      { start: "12:00", end: "14:00", weight: 6 },
      { start: "18:00", end: "21:00", weight: 10 },
    ],
    channels: [
      { platform: "xiaohongshu", enabled: true, authorized: false, dailyLimit: 3 },
      { platform: "douyin", enabled: false, authorized: false, dailyLimit: 5 },
      { platform: "wechat", enabled: false, authorized: false, dailyLimit: 1 },
      { platform: "tiktok", enabled: false, authorized: false, dailyLimit: 3 },
      { platform: "amazon", enabled: false, authorized: false, dailyLimit: 0 },
      { platform: "weibo", enabled: false, authorized: false, dailyLimit: 10 },
    ],
    reviewMode: "hybrid",
    isActive: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// GET: 获取配置
export async function GET(request: NextRequest) {
  try {
    const scope = await resolvePublishScope(request);
    let config = await getConfig(scope);

    if (!config) {
      config = getDefaultConfig(scope);
      await saveConfig(config, scope);
    }

    return NextResponse.json({
      success: true,
      config,
    });
  } catch (error) {
    console.error("[Publish Config] GET error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "获取配置失败" }, { status: 500 });
  }
}

// PUT: 更新配置
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const scope = await resolvePublishScope(request);
    const existingConfig = await getConfig(scope);

    const updatedConfig: ContentAgentConfig = {
      ...(existingConfig || getDefaultConfig(scope)),
      ...body,
      id: existingConfig?.id ?? getDefaultConfig(scope).id,
      updatedAt: new Date().toISOString(),
    };

    // 如果是从未激活变为激活，记录激活时间
    if (!existingConfig?.isActive && updatedConfig.isActive) {
      updatedConfig.lastRunAt = new Date().toISOString();
    }

    await saveConfig(updatedConfig, scope);

    return NextResponse.json({
      success: true,
      config: updatedConfig,
      message: "配置已保存",
    });
  } catch (error) {
    console.error("[Publish Config] PUT error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "保存配置失败" }, { status: 500 });
  }
}

// POST: 启动/停止Agent
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;
    const scope = await resolvePublishScope(request);

    const config = await getConfig(scope) || getDefaultConfig(scope);

    if (action === "start") {
      config.isActive = true;
      config.lastRunAt = new Date().toISOString();
    } else if (action === "stop") {
      config.isActive = false;
    }

    config.updatedAt = new Date().toISOString();
    await saveConfig(config, scope);

    return NextResponse.json({
      success: true,
      config,
      message: action === "start" ? "Agent已启动" : "Agent已停止",
    });
  } catch (error) {
    console.error("[Publish Config] POST error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "操作失败" }, { status: 500 });
  }
}
