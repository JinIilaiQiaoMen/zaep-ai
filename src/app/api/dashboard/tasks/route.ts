import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data");

// 读取JSON数据
function readJsonFile<T>(filename: string, defaultValue: T): T {
  try {
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error(`[Tasks] Read ${filename} error:`, error);
  }
  return defaultValue;
}

// 获取任务列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");
    
    // 读取工作流执行记录
    const workflows = readJsonFile<any[]>("workflow_executions.json", []);
    
    // 读取任务队列
    const taskQueue = readJsonFile<any[]>("task_queue.json", []);
    
    // 读取内容队列
    const contentQueue = readJsonFile<any[]>("publish_content.json", []);
    
    // 合并所有任务
    let allTasks: any[] = [];
    
    // 添加工作流任务
    workflows.forEach(w => {
      allTasks.push({
        id: w.id,
        type: "workflow",
        title: w.taskName || "工作流任务",
        description: w.description || "",
        status: w.status,
        agentName: w.agentName,
        agentId: w.agentId,
        startTime: w.startTime,
        endTime: w.endTime,
        duration: w.duration,
        steps: w.steps || [],
        result: w.result,
        error: w.error,
      });
    });
    
    // 添加任务队列任务
    taskQueue.forEach(t => {
      allTasks.push({
        id: t.id,
        type: "task",
        title: t.title || "待处理任务",
        description: t.description || "",
        status: t.status,
        priority: t.priority,
        assignedAgent: t.assignedAgent,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        deadline: t.deadline,
        metadata: t.metadata,
      });
    });
    
    // 添加内容发布任务
    contentQueue.forEach(c => {
      allTasks.push({
        id: c.id,
        type: "content",
        title: c.title || "内容发布任务",
        description: c.content?.substring(0, 100) || "",
        status: c.status,
        style: c.style,
        channels: c.channels,
        createdAt: c.createdAt,
        publishedAt: c.publishedAt,
        qualityScore: c.qualityScore,
      });
    });
    
    // 按状态过滤
    if (status && status !== "all") {
      allTasks = allTasks.filter(t => t.status === status);
    }
    
    // 按时间排序
    allTasks.sort((a, b) => {
      const timeA = new Date(a.startTime || a.createdAt || 0).getTime();
      const timeB = new Date(b.startTime || b.createdAt || 0).getTime();
      return timeB - timeA;
    });
    
    // 分页
    const total = allTasks.length;
    const tasks = allTasks.slice(offset, offset + limit);
    
    // 统计
    const stats = {
      total: allTasks.length,
      pending: allTasks.filter(t => t.status === "pending").length,
      inProgress: allTasks.filter(t => t.status === "in_progress").length,
      completed: allTasks.filter(t => t.status === "completed").length,
      failed: allTasks.filter(t => t.status === "failed").length,
    };

    return NextResponse.json({
      success: true,
      tasks,
      stats,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total,
      },
    });
  } catch (error) {
    console.error("[Tasks] Error:", error);
    return NextResponse.json({ error: "获取任务列表失败" }, { status: 500 });
  }
}

// 获取单个任务详情
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { taskId } = body;
    
    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }
    
    // 读取各类任务数据
    const workflows = readJsonFile<any[]>("workflow_executions.json", []);
    const taskQueue = readJsonFile<any[]>("task_queue.json", []);
    const contentQueue = readJsonFile<any[]>("publish_content.json", []);
    
    // 查找任务
    let task = workflows.find(w => w.id === taskId);
    let taskType = "workflow";
    
    if (!task) {
      task = taskQueue.find(t => t.id === taskId);
      taskType = "task";
    }
    
    if (!task) {
      task = contentQueue.find(c => c.id === taskId);
      taskType = "content";
    }
    
    if (!task) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      task: {
        ...task,
        type: taskType,
      },
    });
  } catch (error) {
    console.error("[Task Detail] Error:", error);
    return NextResponse.json({ error: "获取任务详情失败" }, { status: 500 });
  }
}
