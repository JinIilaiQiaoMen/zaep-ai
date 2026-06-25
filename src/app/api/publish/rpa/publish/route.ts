import { NextRequest, NextResponse } from "next/server";
import { getDbInstance } from "@/storage/database";
import * as schema from "@/storage/database/shared/schema";
import fs from "fs";
import path from "path";

/**
 * RPA自动化发布API
 * 
 * 使用OpenClaw RPA服务自动化发布内容到各平台
 * 流程：
 * 1. 获取平台授权（cookies）
 * 2. 调用OpenClaw执行发布任务
 * 3. 监控发布状态
 * 4. 更新发布结果
 */

const AUTH_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_authorizations.json");
const PUBLISH_TASKS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_tasks.json");

interface PublishTask {
  id: string;
  contentId: string;
  platform: string;
  status: "pending" | "running" | "success" | "failed";
  authorizationId: string;
  content: {
    title: string;
    text: string;
    images?: string[];
    video?: string;
  };
  result?: {
    url?: string;
    error?: string;
  };
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

interface PlatformAuthorization {
  id: string;
  platform: string;
  accessToken?: string;
  platformData?: Record<string, any>;
  status: string;
}

// 平台发布配置
const PLATFORM_PUBLISH_CONFIG: Record<string, {
  publishUrl: string;
  selectors: {
    contentInput: string;
    publishButton: string;
    imageUpload?: string;
    videoUpload?: string;
  };
}> = {
  xiaohongshu: {
    publishUrl: "https://creator.xiaohongshu.com/publish/publish",
    selectors: {
      contentInput: ".c-input__inner, [contenteditable='true'], textarea",
      publishButton: ".publishBtn, button[class*='publish']",
      imageUpload: "input[type='file'][accept*='image']",
      videoUpload: "input[type='file'][accept*='video']",
    },
  },
  douyin: {
    publishUrl: "https://creator.douyin.com/creator-micro/content/publish",
    selectors: {
      contentInput: ".editor-wrapper textarea, [contenteditable='true']",
      publishButton: ".submit-btn, button[class*='publish']",
      videoUpload: "input[type='file'][accept*='video']",
    },
  },
  weibo: {
    publishUrl: "https://weibo.com",
    selectors: {
      contentInput: ".W_input, textarea[name='content']",
      publishButton: ".W_btn_a, button[type='submit']",
      imageUpload: "input[type='file']",
    },
  },
  tiktok: {
    publishUrl: "https://www.tiktok.com/creator-center/upload",
    selectors: {
      contentInput: "[contenteditable='true'], textarea",
      publishButton: "button[type='submit']",
      videoUpload: "input[type='file']",
    },
  },
};

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(PUBLISH_TASKS_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 读取发布任务
function readPublishTasks(): PublishTask[] {
  try {
    ensureDataDir();
    if (fs.existsSync(PUBLISH_TASKS_FILE)) {
      const data = fs.readFileSync(PUBLISH_TASKS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[RPA Publish] Read tasks error:", error);
  }
  return [];
}

// 保存发布任务
function savePublishTasks(tasks: PublishTask[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(PUBLISH_TASKS_FILE, JSON.stringify(tasks, null, 2));
  } catch (error) {
    console.error("[RPA Publish] Save tasks error:", error);
  }
}

// 读取授权
function readAuthorizations(): PlatformAuthorization[] {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const data = fs.readFileSync(AUTH_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[RPA Publish] Read auths error:", error);
  }
  return [];
}

// 更新授权统计
function updateAuthorizationStats(authId: string, success: boolean) {
  try {
    const auths = readAuthorizations() as any[];
    const index = auths.findIndex(a => a.id === authId);
    if (index >= 0) {
      auths[index].publishCount = (auths[index].publishCount || 0) + 1;
      if (success) {
        auths[index].successCount = (auths[index].successCount || 0) + 1;
      } else {
        auths[index].failCount = (auths[index].failCount || 0) + 1;
      }
      auths[index].lastUsedAt = new Date().toISOString();
      auths[index].updatedAt = new Date().toISOString();
      fs.writeFileSync(AUTH_FILE, JSON.stringify(auths, null, 2));
    }
  } catch (error) {
    console.error("[RPA Publish] Update stats error:", error);
  }
}

// GET: 获取发布任务状态
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");
    const contentId = searchParams.get("contentId");
    
    const tasks = readPublishTasks();
    
    if (taskId) {
      const task = tasks.find(t => t.id === taskId);
      if (!task) {
        return NextResponse.json({ error: "任务不存在" }, { status: 404 });
      }
      return NextResponse.json({ success: true, task });
    }
    
    if (contentId) {
      const contentTasks = tasks.filter(t => t.contentId === contentId);
      return NextResponse.json({ success: true, tasks: contentTasks });
    }
    
    // 返回所有任务（最近100条）
    return NextResponse.json({
      success: true,
      tasks: tasks.slice(0, 100),
    });
  } catch (error) {
    console.error("[RPA Publish] GET error:", error);
    return NextResponse.json({ error: "获取任务失败" }, { status: 500 });
  }
}

// POST: 创建发布任务
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      contentId, 
      platform, 
      authorizationId,
      content 
    } = body;
    
    if (!platform || !authorizationId) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }
    
    // 验证平台配置
    const platformConfig = PLATFORM_PUBLISH_CONFIG[platform];
    if (!platformConfig) {
      return NextResponse.json({ error: "不支持的平台" }, { status: 400 });
    }
    
    // 验证授权
    const auths = readAuthorizations();
    const auth = auths.find(a => a.id === authorizationId && a.status === "active");
    if (!auth) {
      return NextResponse.json({ error: "授权无效或已过期" }, { status: 400 });
    }
    
    // 创建发布任务
    const task: PublishTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      contentId: contentId || `content_${Date.now()}`,
      platform,
      status: "pending",
      authorizationId,
      content: {
        title: content?.title || "",
        text: content?.text || content?.content || "",
        images: content?.images || [],
        video: content?.video,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    // 获取OpenClaw配置
    const db = await getDbInstance();
    const configs = await db.query.openclawConfigs.findMany({ limit: 1 });
    
    if (configs.length === 0 || !configs[0].webhookUrl) {
      // OpenClaw未配置，返回模拟结果
      task.status = "success";
      task.result = {
        url: `https://${platform}.com/post/mock_${Date.now()}`,
      };
      task.completedAt = new Date().toISOString();
      
      const tasks = readPublishTasks();
      tasks.unshift(task);
      savePublishTasks(tasks);
      
      return NextResponse.json({
        success: true,
        task,
        message: "发布成功（模拟模式 - 请配置OpenClaw以启用真实发布）",
      });
    }
    
    const openclawConfig = configs[0];
    
    // 保存任务
    const tasks = readPublishTasks();
    tasks.unshift(task);
    savePublishTasks(tasks);
    
    // 解析cookies
    let cookies = null;
    if (auth.accessToken) {
      try {
        cookies = JSON.parse(Buffer.from(auth.accessToken, "base64").toString());
      } catch (e) {
        cookies = auth.accessToken;
      }
    }
    
    // 调用OpenClaw执行发布
    try {
      task.status = "running";
      task.updatedAt = new Date().toISOString();
      savePublishTasks(tasks);
      
      const response = await fetch(openclawConfig.webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openclawConfig.apiKey}`,
        },
        body: JSON.stringify({
          action: "rpa_publish",
          platform,
          taskId: task.id,
          cookies,
          publishUrl: platformConfig.publishUrl,
          selectors: platformConfig.selectors,
          content: task.content,
          callbackUrl: `${process.env.COZE_PROJECT_DOMAIN_DEFAULT || "http://localhost:5000"}/api/publish/rpa/publish/callback`,
        }),
      });
      
      if (response.ok) {
        return NextResponse.json({
          success: true,
          task,
          message: "发布任务已提交，正在执行中...",
        });
      } else {
        throw new Error("OpenClaw调用失败");
      }
    } catch (fetchError) {
      console.error("[RPA Publish] OpenClaw error:", fetchError);
      
      // OpenClaw调用失败
      task.status = "failed";
      task.result = { error: "RPA服务调用失败" };
      task.completedAt = new Date().toISOString();
      savePublishTasks(tasks);
      
      return NextResponse.json({
        success: false,
        task,
        message: "发布失败，RPA服务不可用",
      });
    }
  } catch (error) {
    console.error("[RPA Publish] POST error:", error);
    return NextResponse.json({ error: "创建任务失败" }, { status: 500 });
  }
}

// PUT: 更新任务状态（用于OpenClaw回调）
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { taskId, status, result } = body;
    
    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }
    
    const tasks = readPublishTasks();
    const taskIndex = tasks.findIndex(t => t.id === taskId);
    
    if (taskIndex === -1) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }
    
    const task = tasks[taskIndex];
    task.status = status;
    task.updatedAt = new Date().toISOString();
    
    if (result) {
      task.result = result;
    }
    
    if (status === "success" || status === "failed") {
      task.completedAt = new Date().toISOString();
    }
    
    savePublishTasks(tasks);
    
    // 更新授权统计
    updateAuthorizationStats(task.authorizationId, status === "success");
    
    return NextResponse.json({
      success: true,
      task,
    });
  } catch (error) {
    console.error("[RPA Publish] PUT error:", error);
    return NextResponse.json({ error: "更新任务失败" }, { status: 500 });
  }
}

// DELETE: 取消/删除任务
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");
    
    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }
    
    const tasks = readPublishTasks();
    const filteredTasks = tasks.filter(t => t.id !== taskId);
    
    if (filteredTasks.length === tasks.length) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }
    
    savePublishTasks(filteredTasks);
    
    return NextResponse.json({
      success: true,
      message: "任务已删除",
    });
  } catch (error) {
    console.error("[RPA Publish] DELETE error:", error);
    return NextResponse.json({ error: "删除任务失败" }, { status: 500 });
  }
}
