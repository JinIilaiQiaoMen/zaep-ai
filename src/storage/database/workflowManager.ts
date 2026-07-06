/**
 * 工作流管理器
 * 负责工作流的 CRUD 操作和执行管理
 */

import { getDbInstance } from "./index";
import {
  workflows,
  workflowExecutions,
  workflowStepExecutions,
  type Workflow,
  type InsertWorkflow,
  type UpdateWorkflow,
  type WorkflowExecution,
  type InsertWorkflowExecution,
  type UpdateWorkflowExecution,
  type WorkflowStepExecution,
  type InsertWorkflowStepExecution,
  type UpdateWorkflowStepExecution,
} from "./shared/schema";
import { eq, desc, and, or, like, sql } from "drizzle-orm";
import { mockData } from "./mockManager";

let _seeded = false;

function ensureSeedData() {
  if (_seeded) return;
  _seeded = true;
  
  if (mockData.workflows.length === 0) {
    mockData.workflows = [
      {
        id: "wf_1",
        name: "客户咨询自动回复",
        description: "当收到客户咨询时，自动使用AI生成回复并发送",
        type: "event",
        status: "active",
        isTemplate: false,
        tags: null,
        metadata: {
          nodes: [
            { id: "n1", type: "webhook", name: "接收消息", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["message"] },
            { id: "n2", type: "llm", name: "生成回复", position: { x: 350, y: 150 }, config: { model: "doubao", temperature: 0.7 }, inputs: ["message"], outputs: ["reply"] },
            { id: "n3", type: "message", name: "发送回复", position: { x: 600, y: 150 }, config: { platform: "taobao" }, inputs: ["reply"], outputs: [] },
          ],
          edges: [
            { id: "e1", source: "n1", target: "n2", label: "消息内容" },
            { id: "e2", source: "n2", target: "n3", label: "AI回复" },
          ],
        },
        createdBy: "system",
        createdAt: new Date("2024-01-15T10:00:00"),
        updatedAt: new Date("2024-03-05T14:30:00"),
        lastRunAt: new Date("2024-03-05T14:30:00"),
        runCount: 1523,
        successCount: 1498,
        failCount: 25,
      },
      {
        id: "wf_2",
        name: "订单状态通知",
        description: "订单状态变更时，自动发送通知给客户",
        type: "event",
        status: "active",
        isTemplate: false,
        tags: null,
        metadata: {
          nodes: [
            { id: "n1", type: "webhook", name: "订单事件", position: { x: 100, y: 150 }, config: {}, inputs: [], outputs: ["order"] },
            { id: "n2", type: "condition", name: "状态判断", position: { x: 350, y: 150 }, config: { field: "status" }, inputs: ["order"], outputs: ["true", "false"] },
            { id: "n3", type: "email", name: "发送邮件", position: { x: 600, y: 100 }, config: {}, inputs: ["true"], outputs: [] },
            { id: "n4", type: "message", name: "发送短信", position: { x: 600, y: 200 }, config: {}, inputs: ["false"], outputs: [] },
          ],
          edges: [
            { id: "e1", source: "n1", target: "n2" },
            { id: "e2", source: "n2", target: "n3", label: "已发货" },
            { id: "e3", source: "n2", target: "n4", label: "其他" },
          ],
        },
        createdBy: "system",
        createdAt: new Date("2024-02-01T09:00:00"),
        updatedAt: new Date("2024-03-04T16:00:00"),
        lastRunAt: new Date("2024-03-05T10:00:00"),
        runCount: 892,
        successCount: 885,
        failCount: 7,
      },
      {
        id: "wf_3",
        name: "数据同步工作流",
        description: "定时同步多平台数据到本地数据库",
        type: "scheduled",
        status: "paused",
        isTemplate: false,
        tags: null,
        metadata: {
          nodes: [
            { id: "n1", type: "schedule", name: "每日同步", position: { x: 100, y: 150 }, config: { cron: "0 2 * * *" }, inputs: [], outputs: ["trigger"] },
            { id: "n2", type: "http", name: "获取API数据", position: { x: 350, y: 150 }, config: { url: "https://api.example.com/data" }, inputs: ["trigger"], outputs: ["data"] },
            { id: "n3", type: "transform", name: "数据转换", position: { x: 600, y: 150 }, config: {}, inputs: ["data"], outputs: ["transformed"] },
            { id: "n4", type: "database", name: "写入数据库", position: { x: 850, y: 150 }, config: { table: "sync_data" }, inputs: ["transformed"], outputs: [] },
          ],
          edges: [
            { id: "e1", source: "n1", target: "n2" },
            { id: "e2", source: "n2", target: "n3" },
            { id: "e3", source: "n3", target: "n4" },
          ],
        },
        createdBy: "system",
        createdAt: new Date("2024-02-15T14:00:00"),
        updatedAt: new Date("2024-03-03T11:00:00"),
        lastRunAt: new Date("2024-03-05T02:00:00"),
        runCount: 45,
        successCount: 42,
        failCount: 3,
      },
      {
        id: "wf_template_1",
        name: "智能客服工作流（模板）",
        description: "完整的智能客服处理流程，支持多平台接入",
        type: "manual",
        status: "draft",
        isTemplate: true,
        tags: null,
        metadata: {
          nodes: [
            { id: "n1", type: "trigger", name: "开始", position: { x: 100, y: 200 }, config: {}, inputs: [], outputs: ["start"] },
            { id: "n2", type: "agent", name: "客服智能体", position: { x: 350, y: 200 }, config: { agentId: "customer_service" }, inputs: ["start"], outputs: ["response"] },
            { id: "n3", type: "condition", name: "是否转人工", position: { x: 600, y: 200 }, config: {}, inputs: ["response"], outputs: ["yes", "no"] },
            { id: "n4", type: "message", name: "转人工客服", position: { x: 850, y: 150 }, config: {}, inputs: ["yes"], outputs: [] },
            { id: "n5", type: "message", name: "发送回复", position: { x: 850, y: 250 }, config: {}, inputs: ["no"], outputs: [] },
          ],
          edges: [
            { id: "e1", source: "n1", target: "n2" },
            { id: "e2", source: "n2", target: "n3" },
            { id: "e3", source: "n3", target: "n4", label: "需要人工" },
            { id: "e4", source: "n3", target: "n5", label: "AI回复" },
          ],
        },
        createdBy: "system",
        createdAt: new Date("2024-03-01T10:00:00"),
        updatedAt: new Date("2024-03-01T10:00:00"),
        lastRunAt: null,
        runCount: 0,
        successCount: 0,
        failCount: 0,
      },
    ] as any;
  }
}

export async function getWorkflows(options?: {
  status?: string;
  type?: string;
  createdBy?: string;
  isTemplate?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<any[]> {
  ensureSeedData();

  try {
    let result = [...mockData.workflows];

    if (options?.status) {
      result = result.filter(w => w.status === options.status);
    }
    if (options?.type) {
      result = result.filter(w => w.type === options.type);
    }
    if (options?.createdBy) {
      result = result.filter(w => w.createdBy === options.createdBy);
    }
    if (options?.isTemplate !== undefined) {
      result = result.filter(w => w.isTemplate === options.isTemplate);
    }
    if (options?.search) {
      const q = options.search.toLowerCase();
      result = result.filter(w =>
        w.name.toLowerCase().includes(q) ||
        (w.description && w.description.toLowerCase().includes(q))
      );
    }

    result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (options?.offset) {
      result = result.slice(options.offset);
    }
    if (options?.limit) {
      result = result.slice(0, options.limit);
    }

    return result;
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflows failed:", error);
    return [...mockData.workflows];
  }
}

/**
 * 根据 ID 获取工作流
 */
export async function getWorkflowById(id: string): Promise<any | null> {
  ensureSeedData();
  return mockData.workflows.find(w => w.id === id) || null;
}

/**
 * 创建工作流
 */
export async function createWorkflow(data: any): Promise<any> {
  ensureSeedData();
  const newWorkflow = {
    id: `wf_${Date.now()}`,
    name: data.name,
    description: data.description || null,
    type: data.type || "manual",
    status: data.status || "draft",
    isTemplate: data.isTemplate || false,
    tags: data.tags || null,
    metadata: data.metadata || {},
    createdBy: data.createdBy || "system",
    createdAt: new Date(),
    updatedAt: null,
    lastRunAt: null,
    runCount: 0,
    successCount: 0,
    failCount: 0,
  };
  mockData.workflows.push(newWorkflow as any);
  return newWorkflow;
}

/**
 * 更新工作流
 */
export async function updateWorkflow(
  id: string,
  data: any
): Promise<any | null> {
  ensureSeedData();
  const index = mockData.workflows.findIndex(w => w.id === id);
  if (index !== -1) {
    mockData.workflows[index] = { 
      ...mockData.workflows[index], 
      ...data, 
      updatedAt: new Date() 
    };
    return mockData.workflows[index];
  }
  return null;
}

/**
 * 删除工作流
 */
export async function deleteWorkflow(id: string): Promise<boolean> {
  ensureSeedData();
  const index = mockData.workflows.findIndex(w => w.id === id);
  if (index !== -1) {
    mockData.workflows.splice(index, 1);
    return true;
  }
  return false;
}

/**
 * 更新工作流执行统计
 */
export async function updateWorkflowStats(
  id: string,
  success: boolean
): Promise<void> {
  ensureSeedData();
  const workflow = mockData.workflows.find(w => w.id === id);
  if (workflow) {
    (workflow as any).runCount = ((workflow as any).runCount || 0) + 1;
    if (success) {
      (workflow as any).successCount = ((workflow as any).successCount || 0) + 1;
    } else {
      (workflow as any).failCount = ((workflow as any).failCount || 0) + 1;
    }
    (workflow as any).lastRunAt = new Date();
    (workflow as any).updatedAt = new Date();
  }
}

// ==========================================
// 工作流执行 CRUD 操作
// ==========================================

/**
 * 获取工作流执行记录
 */
export async function getWorkflowExecutions(options?: {
  workflowId?: string;
  status?: string;
  triggerType?: string;
  limit?: number;
  offset?: number;
}): Promise<WorkflowExecution[]> {
  try {
    const db = await getDbInstance();

    let query = db.select().from(workflowExecutions);

    const conditions = [];

    if (options?.workflowId) {
      conditions.push(eq(workflowExecutions.workflowId, options.workflowId));
    }

    if (options?.status) {
      conditions.push(eq(workflowExecutions.status, options.status));
    }

    if (options?.triggerType) {
      conditions.push(eq(workflowExecutions.triggerType, options.triggerType));
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    query = query.orderBy(desc(workflowExecutions.createdAt)) as any;

    if (options?.limit) {
      query = query.limit(options.limit) as any;
    }

    if (options?.offset) {
      query = query.offset(options.offset) as any;
    }

    return query;
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflowExecutions failed, returning empty array:", error);
    return [];
  }
}

/**
 * 获取执行记录详情
 */
export async function getWorkflowExecutionById(
  id: string
): Promise<WorkflowExecution | null> {
  try {
    const db = await getDbInstance();
    const [execution] = await db
      .select()
      .from(workflowExecutions)
      .where(eq(workflowExecutions.id, id))
      .limit(1);

    return execution || null;
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflowExecutionById failed:", error);
    return null;
  }
}

/**
 * 创建工作流执行记录
 */
export async function createWorkflowExecution(
  data: InsertWorkflowExecution
): Promise<WorkflowExecution> {
  try {
    const db = await getDbInstance();
    const [execution] = await db
      .insert(workflowExecutions)
      .values(data)
      .returning();
    return execution;
  } catch (error) {
    console.warn("[WorkflowManager] createWorkflowExecution failed:", error);
    const newExecution: WorkflowExecution = {
      id: Date.now().toString(),
      workflowId: data.workflowId,
      status: data.status || "pending",
      triggerType: data.triggerType,
      triggerBy: data.triggerBy,
      createdAt: new Date(),
      completedAt: data.completedAt || null,
      errorMessage: data.errorMessage || null,
      input: data.input || {},
      output: data.output || null,
      logs: data.logs || null,
      metadata: data.metadata || {},
    } as WorkflowExecution;
    return newExecution;
  }
}

/**
 * 更新工作流执行记录
 */
export async function updateWorkflowExecution(
  id: string,
  data: UpdateWorkflowExecution
): Promise<WorkflowExecution | null> {
  try {
    const db = await getDbInstance();
    const [execution] = await db
      .update(workflowExecutions)
      .set(data)
      .where(eq(workflowExecutions.id, id))
      .returning();

    return execution || null;
  } catch (error) {
    console.warn("[WorkflowManager] updateWorkflowExecution failed:", error);
    return null;
  }
}

/**
 * 获取正在运行的执行记录
 */
export async function getRunningExecutions(
  workflowId?: string
): Promise<WorkflowExecution[]> {
  try {
    const db = await getDbInstance();
    const conditions = [
      eq(workflowExecutions.status, "running"),
    ];

    if (workflowId) {
      conditions.push(eq(workflowExecutions.workflowId, workflowId));
    }

    return db
      .select()
      .from(workflowExecutions)
      .where(and(...conditions))
      .orderBy(desc(workflowExecutions.createdAt));
  } catch (error) {
    console.warn("[WorkflowManager] getRunningExecutions failed:", error);
    return [];
  }
}

// ==========================================
// 工作流步骤执行 CRUD 操作
// ==========================================

/**
 * 获取步骤执行记录
 */
export async function getWorkflowStepExecutions(
  executionId: string
): Promise<WorkflowStepExecution[]> {
  try {
    const db = await getDbInstance();
    return db
      .select()
      .from(workflowStepExecutions)
      .where(eq(workflowStepExecutions.executionId, executionId))
      .orderBy(workflowStepExecutions.createdAt);
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflowStepExecutions failed:", error);
    return [];
  }
}

/**
 * 创建步骤执行记录
 */
export async function createWorkflowStepExecution(
  data: InsertWorkflowStepExecution
): Promise<WorkflowStepExecution> {
  try {
    const db = await getDbInstance();
    const [step] = await db
      .insert(workflowStepExecutions)
      .values(data)
      .returning();
    return step;
  } catch (error) {
    console.warn("[WorkflowManager] createWorkflowStepExecution failed:", error);
    const newStep: WorkflowStepExecution = {
      id: Date.now().toString(),
      executionId: data.executionId,
      workflowId: (data as any).workflowId || "",
      nodeId: data.nodeId || "",
      nodeName: data.nodeName || "",
      nodeType: data.nodeType || "",
      status: data.status || "pending",
      input: data.input || null,
      output: data.output || null,
      errorMessage: data.errorMessage || null,
      startedAt: data.startedAt || null,
      completedAt: data.completedAt || null,
      duration: data.duration || null,
      retryCount: data.retryCount || 0,
      metadata: null,
      createdAt: new Date(),
    } as any;
    return newStep;
  }
}

/**
 * 更新步骤执行记录
 */
export async function updateWorkflowStepExecution(
  id: string,
  data: UpdateWorkflowStepExecution
): Promise<WorkflowStepExecution | null> {
  try {
    const db = await getDbInstance();
    const [step] = await db
      .update(workflowStepExecutions)
      .set(data)
      .where(eq(workflowStepExecutions.id, id))
      .returning();

    return step || null;
  } catch (error) {
    console.warn("[WorkflowManager] updateWorkflowStepExecution failed:", error);
    return null;
  }
}

// ==========================================
// 统计查询
// ==========================================

/**
 * 获取工作流执行统计
 */
export async function getWorkflowStats(): Promise<{
  total: number;
  active: number;
  paused: number;
  totalRuns: number;
  runningExecutions: number;
}> {
  ensureSeedData();
  return {
    total: mockData.workflows.length,
    active: mockData.workflows.filter(w => w.status === 'active').length,
    paused: mockData.workflows.filter(w => w.status === 'paused').length,
    totalRuns: mockData.workflows.reduce((sum, w) => sum + ((w as any).runCount || 0), 0),
    runningExecutions: 0,
  };
}

/**
 * 获取最近的工作流执行记录（用于监控面板）
 */
export async function getRecentExecutions(limit: number = 20): Promise<
  (WorkflowExecution & { workflowName: string })[]
> {
  try {
    const db = await getDbInstance();

    const results = await db
      .select({
        id: workflowExecutions.id,
        workflowId: workflowExecutions.workflowId,
        status: workflowExecutions.status,
        triggerType: workflowExecutions.triggerType,
        triggerBy: workflowExecutions.triggerBy,
        input: workflowExecutions.input,
        output: workflowExecutions.output,
        currentStep: workflowExecutions.currentStep,
        totalSteps: workflowExecutions.totalSteps,
        progress: workflowExecutions.progress,
        startedAt: workflowExecutions.startedAt,
        completedAt: workflowExecutions.completedAt,
        duration: workflowExecutions.duration,
        errorMessage: workflowExecutions.errorMessage,
        errorStack: workflowExecutions.errorStack,
        logs: workflowExecutions.logs,
        metadata: workflowExecutions.metadata,
        createdAt: workflowExecutions.createdAt,
        workflowName: workflows.name,
      })
      .from(workflowExecutions)
      .innerJoin(workflows, eq(workflowExecutions.workflowId, workflows.id))
      .orderBy(desc(workflowExecutions.createdAt))
      .limit(limit);

    return results;
  } catch (error) {
    console.warn("[WorkflowManager] getRecentExecutions failed, returning mock data:", error);
    // 返回空的mock数据
    return [];
  }
}
