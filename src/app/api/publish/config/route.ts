import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { ContentAgentConfig } from "@/types/publish";

const CONFIG_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_agent_config.json");

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(CONFIG_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 读取配置
function readConfig(): ContentAgentConfig | null {
  try {
    ensureDataDir();
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Publish Config] Read error:", error);
  }
  return null;
}

// 保存配置
function saveConfig(config: ContentAgentConfig) {
  try {
    ensureDataDir();
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  } catch (error) {
    console.error("[Publish Config] Save error:", error);
  }
}

// 获取默认配置
function getDefaultConfig(): ContentAgentConfig {
  return {
    id: "default",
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
export async function GET() {
  try {
    let config = readConfig();
    
    if (!config) {
      config = getDefaultConfig();
      saveConfig(config);
    }

    return NextResponse.json({
      success: true,
      config,
    });
  } catch (error) {
    console.error("[Publish Config] GET error:", error);
    return NextResponse.json({ error: "获取配置失败" }, { status: 500 });
  }
}

// PUT: 更新配置
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const existingConfig = readConfig();
    
    const updatedConfig: ContentAgentConfig = {
      ...existingConfig || getDefaultConfig(),
      ...body,
      updatedAt: new Date().toISOString(),
    };

    // 如果是从未激活变为激活，记录激活时间
    if (!existingConfig?.isActive && updatedConfig.isActive) {
      updatedConfig.lastRunAt = new Date().toISOString();
    }

    saveConfig(updatedConfig);

    return NextResponse.json({
      success: true,
      config: updatedConfig,
      message: "配置已保存",
    });
  } catch (error) {
    console.error("[Publish Config] PUT error:", error);
    return NextResponse.json({ error: "保存配置失败" }, { status: 500 });
  }
}

// POST: 启动/停止Agent
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    const config = readConfig() || getDefaultConfig();

    if (action === "start") {
      config.isActive = true;
      config.lastRunAt = new Date().toISOString();
    } else if (action === "stop") {
      config.isActive = false;
    }

    config.updatedAt = new Date().toISOString();
    saveConfig(config);

    return NextResponse.json({
      success: true,
      config,
      message: action === "start" ? "Agent已启动" : "Agent已停止",
    });
  } catch (error) {
    console.error("[Publish Config] POST error:", error);
    return NextResponse.json({ error: "操作失败" }, { status: 500 });
  }
}
