import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

/**
 * RPA发布回调API
 * 
 * OpenClaw在发布任务完成后调用此API
 */

const PUBLISH_TASKS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_tasks.json");
const AUTH_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_authorizations.json");

interface PublishTask {
  id: string;
  status: "pending" | "running" | "success" | "failed";
  authorizationId: string;
  result?: {
    url?: string;
    error?: string;
  };
  updatedAt: string;
  completedAt?: string;
}

function readPublishTasks(): PublishTask[] {
  try {
    if (fs.existsSync(PUBLISH_TASKS_FILE)) {
      const data = fs.readFileSync(PUBLISH_TASKS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Publish Callback] Read tasks error:", error);
  }
  return [];
}

function savePublishTasks(tasks: PublishTask[]) {
  try {
    const dataDir = path.dirname(PUBLISH_TASKS_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(PUBLISH_TASKS_FILE, JSON.stringify(tasks, null, 2));
  } catch (error) {
    console.error("[Publish Callback] Save tasks error:", error);
  }
}

function updateAuthorizationStats(authId: string, success: boolean) {
  try {
    if (!fs.existsSync(AUTH_FILE)) return;
    
    const data = fs.readFileSync(AUTH_FILE, "utf-8");
    const auths = JSON.parse(data);
    const index = auths.findIndex((a: any) => a.id === authId);
    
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
    console.error("[Publish Callback] Update stats error:", error);
  }
}

// POST: OpenClaw回调，通知发布结果
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      taskId, 
      success, 
      url, 
      error,
      screenshots 
    } = body;
    
// // console.log("[Publish Callback] Received:", { taskId, success, url, error });
    
    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }
    
    const tasks = readPublishTasks();
    const taskIndex = tasks.findIndex(t => t.id === taskId);
    
    if (taskIndex === -1) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }
    
    const task = tasks[taskIndex];
    
    // 更新任务状态
    task.status = success ? "success" : "failed";
    task.updatedAt = new Date().toISOString();
    task.completedAt = new Date().toISOString();
    
    if (success) {
      task.result = {
        url: url || `发布成功_${new Date().toISOString()}`,
      };
    } else {
      task.result = {
        error: error || "发布失败，原因未知",
      };
    }
    
    savePublishTasks(tasks);
    
    // 更新授权统计
    updateAuthorizationStats(task.authorizationId, success);
    
// // console.log(`[Publish Callback] Task ${taskId} ${success ? "succeeded" : "failed"}`);
    
    return NextResponse.json({
      success: true,
      message: success ? "发布成功" : "发布失败",
      task: {
        id: task.id,
        status: task.status,
        result: task.result,
        completedAt: task.completedAt,
      },
    });
  } catch (error) {
    console.error("[Publish Callback] POST error:", error);
    return NextResponse.json({ error: "处理回调失败" }, { status: 500 });
  }
}

// GET: 查询任务状态
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");
    
    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }
    
    const tasks = readPublishTasks();
    const task = tasks.find(t => t.id === taskId);
    
    if (!task) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }
    
    return NextResponse.json({
      success: true,
      task,
    });
  } catch (error) {
    console.error("[Publish Callback] GET error:", error);
    return NextResponse.json({ error: "查询任务失败" }, { status: 500 });
  }
}
