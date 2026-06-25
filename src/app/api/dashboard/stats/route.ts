import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

// 数据文件路径 - 使用 process.cwd() 确保跨平台兼容
const DATA_DIR = path.join(process.cwd(), "data");

// 读取JSON数据
function readJsonFile<T>(filename: string, defaultValue: T): T {
  try {
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error(`[Dashboard] Read ${filename} error:`, error);
  }
  return defaultValue;
}

// 获取统计数据
export async function GET(request: NextRequest) {
  try {
    // 读取智能体配置
    const agents = readJsonFile<any[]>("agent_configs.json", []);
    const activeAgents = agents.filter(a => a.isActive);
    
    // 读取任务队列
    const tasks = readJsonFile<any[]>("task_queue.json", []);
    const pendingTasks = tasks.filter(t => t.status === "pending" || t.status === "in_progress");
    
    // 读取客户数据
    const customers = readJsonFile<any[]>("customers.json", []);
    
    // 读取内容队列
    const contents = readJsonFile<any[]>("publish_content.json", []);
    const pendingContents = contents.filter(c => c.status === "pending");
    
    // 读取工作流执行记录
    const workflows = readJsonFile<any[]>("workflow_executions.json", []);
    
    // 计算统计数据
    const stats = {
      activeAgents: activeAgents.length,
      pendingTasks: pendingTasks.length,
      totalCustomers: customers.length,
      pendingReview: pendingContents.length,
    };
    
    // 获取最近活动
    const recentActivities = workflows
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
      .slice(0, 5)
      .map(w => ({
        id: w.id,
        agentName: w.agentName || "未知智能体",
        taskName: w.taskName || "执行任务",
        status: w.status,
        startTime: w.startTime,
        endTime: w.endTime,
        duration: w.duration,
      }));

    // 获取最近使用的功能
    const recentUsedData = readJsonFile<any[]>("user_activity.json", [])
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6)
      .map(item => ({
        id: item.id,
        title: item.title,
        href: item.href,
        timestamp: item.timestamp,
        type: item.type,
        details: item.details,
      }));

    return NextResponse.json({
      success: true,
      stats,
      recentActivities,
      recentUsed: recentUsedData,
      timestamp: new Date().toISOString(),
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error("[Dashboard Stats] Error:", error);
    return NextResponse.json({ error: "获取统计数据失败" }, { status: 500 });
  }
}

// 记录用户活动
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, href, type, details } = body;
    
    const activities = readJsonFile<any[]>("user_activity.json", []);
    
    const newActivity = {
      id: `activity_${Date.now()}`,
      title,
      href,
      type: type || "feature",
      details: details || {},
      timestamp: new Date().toISOString(),
    };
    
    // 去重：如果已存在相同的功能，更新时间戳
    const existingIndex = activities.findIndex(a => a.href === href);
    if (existingIndex >= 0) {
      activities[existingIndex] = { ...activities[existingIndex], ...newActivity, id: activities[existingIndex].id };
    } else {
      activities.unshift(newActivity);
    }
    
    // 只保留最近20条
    const trimmedActivities = activities.slice(0, 20);
    
    // 保存
    const filePath = path.join(DATA_DIR, "user_activity.json");
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(trimmedActivities, null, 2));
    
    return NextResponse.json({ success: true, activity: newActivity });
  } catch (error) {
    console.error("[Dashboard Activity] Error:", error);
    return NextResponse.json({ error: "记录活动失败" }, { status: 500 });
  }
}
