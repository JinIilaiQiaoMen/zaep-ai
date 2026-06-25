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

// ==========================================
// 工作流 CRUD 操作
// ==========================================

/**
 * 获取所有工作流
 */
export async function getWorkflows(options?: {
  status?: string;
  type?: string;
  createdBy?: string;
  isTemplate?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<Workflow[]> {
  try {
    const db = await getDbInstance();

    let query = db.select().from(workflows);

    const conditions = [];

    if (options?.status) {
      conditions.push(eq(workflows.status, options.status));
    }

    if (options?.type) {
      conditions.push(eq(workflows.type, options.type));
    }

    if (options?.createdBy) {
      conditions.push(eq(workflows.createdBy, options.createdBy));
    }

    if (options?.isTemplate !== undefined) {
      conditions.push(eq(workflows.isTemplate, options.isTemplate));
    }

    if (options?.search) {
      conditions.push(
        or(
          like(workflows.name, `%${options.search}%`),
          like(workflows.description, `%${options.search}%`)
        )
      );
    }

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    query = query.orderBy(desc(workflows.createdAt)) as any;

    if (options?.limit) {
      query = query.limit(options.limit) as any;
    }

    if (options?.offset) {
      query = query.offset(options.offset) as any;
    }

    return query;
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflows failed, using mock data:", error);
    return [...mockData.workflows] as any;
  }
}

/**
 * 根据 ID 获取工作流
 */
export async function getWorkflowById(id: string): Promise<Workflow | null> {
  try {
    const db = await getDbInstance();
    const [workflow] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, id))
      .limit(1);

    return workflow || null;
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflowById failed, using mock data:", error);
    return mockData.workflows.find(w => w.id === id) as any || null;
  }
}

/**
 * 创建工作流
 */
export async function createWorkflow(data: InsertWorkflow): Promise<Workflow> {
  try {
    const db = await getDbInstance();
    const [workflow] = await db.insert(workflows).values(data).returning();
    return workflow;
  } catch (error) {
    console.warn("[WorkflowManager] createWorkflow failed, creating mock workflow:", error);
    const newWorkflow: Workflow = {
      id: Date.now().toString(),
      name: data.name,
      description: data.description,
      type: data.type,
      status: data.status || "draft",
      createdAt: new Date(),
      updatedAt: null,
      lastRunAt: null,
      runCount: 0,
      successCount: 0,
      failCount: 0,
      metadata: data.metadata || {},
      createdBy: data.createdBy,
      tags: data.tags || null,
      isTemplate: data.isTemplate || false,
    } as Workflow;
    mockData.workflows.push(newWorkflow);
    return newWorkflow;
  }
}

/**
 * 更新工作流
 */
export async function updateWorkflow(
  id: string,
  data: UpdateWorkflow
): Promise<Workflow | null> {
  try {
    const db = await getDbInstance();
    const [workflow] = await db
      .update(workflows)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(eq(workflows.id, id))
      .returning();

    return workflow || null;
  } catch (error) {
    console.warn("[WorkflowManager] updateWorkflow failed:", error);
    const index = mockData.workflows.findIndex(w => w.id === id);
    if (index !== -1) {
      mockData.workflows[index] = { ...mockData.workflows[index], ...data, updatedAt: new Date() };
      return mockData.workflows[index] as any;
    }
    return null;
  }
}

/**
 * 删除工作流
 */
export async function deleteWorkflow(id: string): Promise<boolean> {
  try {
    const db = await getDbInstance();
    const [deleted] = await db
      .delete(workflows)
      .where(eq(workflows.id, id))
      .returning();

    return !!deleted;
  } catch (error) {
    console.warn("[WorkflowManager] deleteWorkflow failed:", error);
    const index = mockData.workflows.findIndex(w => w.id === id);
    if (index !== -1) {
      mockData.workflows.splice(index, 1);
      return true;
    }
    return false;
  }
}

/**
 * 更新工作流执行统计
 */
export async function updateWorkflowStats(
  id: string,
  success: boolean
): Promise<void> {
  try {
    const db = await getDbInstance();
    await db
      .update(workflows)
      .set({
        runCount: sql`${workflows.runCount} + 1`,
        successCount: success
          ? sql`${workflows.successCount} + 1`
          : workflows.successCount,
        failCount: !success
          ? sql`${workflows.failCount} + 1`
          : workflows.failCount,
        lastRunAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(workflows.id, id));
  } catch (error) {
    console.warn("[WorkflowManager] updateWorkflowStats failed:", error);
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
  try {
    const db = await getDbInstance();

    const [workflowStats] = await db
      .select({
        total: sql<number>`count(*)`,
        active: sql<number>`count(*) filter (where ${workflows.status} = 'active')`,
        paused: sql<number>`count(*) filter (where ${workflows.status} = 'paused')`,
        totalRuns: sql<number>`coalesce(sum(${workflows.runCount}), 0)`,
      })
      .from(workflows);

    const [executionStats] = await db
      .select({
        running: sql<number>`count(*)`,
      })
      .from(workflowExecutions)
      .where(eq(workflowExecutions.status, "running"));

    return {
      total: Number(workflowStats?.total || 0),
      active: Number(workflowStats?.active || 0),
      paused: Number(workflowStats?.paused || 0),
      totalRuns: Number(workflowStats?.totalRuns || 0),
      runningExecutions: Number(executionStats?.running || 0),
    };
  } catch (error) {
    console.warn("[WorkflowManager] getWorkflowStats failed, using mock data:", error);
    return {
      total: mockData.workflows.length,
      active: mockData.workflows.filter(w => w.status === 'active').length,
      paused: mockData.workflows.filter(w => w.status === 'paused').length,
      totalRuns: mockData.workflows.reduce((sum, w) => sum + ((w as any).runCount || 0), 0),
      runningExecutions: 0,
    };
  }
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
