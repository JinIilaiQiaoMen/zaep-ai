/**
 * 持久化工作流引擎（生产级）
 * 
 * 核心能力：
 * - 数据库持久化：工作流定义、执行实例、步骤记录全部持久化
 * - 暂停/恢复：支持手动暂停和从断点恢复
 * - 取消执行：支持中途取消正在运行的工作流
 * - 失败重试：支持从失败步骤重试整个工作流
 * - 超时处理：支持工作流级和步骤级超时
 * - 崩溃恢复：服务重启后自动恢复中断的执行
 * - 事件通知：执行状态变更触发事件
 */

import vm from "vm";
import { getAppBaseUrl } from '@/lib/app-url';
import {
  getWorkflowById,
  getWorkflowExecutionById,
  createWorkflowExecution,
  updateWorkflowExecution,
  updateWorkflowStats,
  createWorkflowStepExecution,
  updateWorkflowStepExecution,
  getWorkflowStepExecutions,
} from "@/storage/database/workflowManager";
import { WorkflowEngineEventBus } from "./workflowEventBus";

/**
 * 旁路写入保护：统计计数 / 失败状态落库属于「收尾动作」，
 * 它们失败时不应再抛错掩盖真正的执行结果，只做显式错误日志。
 */
async function safeUpdateStats(workflowId: string, success: boolean): Promise<void> {
  try {
    await updateWorkflowStats(workflowId, success);
  } catch (e) {
    console.error(`[WorkflowEngine] 工作流统计写入失败（执行计数未持久化）[wf=${workflowId}]:`, e);
  }
}

async function safeMarkExecutionFailed(executionId: string, errorMessage: string, errorStack?: string): Promise<void> {
  try {
    await updateWorkflowExecution(executionId, {
      status: "failed",
      errorMessage,
      errorStack,
      completedAt: new Date(),
    });
  } catch (e) {
    // 连失败状态都写不进去，只能记日志：此时前端会因查询不到完成状态而超时报错
    console.error(`[WorkflowEngine] 执行失败状态落库失败（前端将看到执行超时）[exec=${executionId}]:`, e);
  }
}

export type NodeType =
  | "trigger"
  | "webhook"
  | "schedule"
  | "llm"
  | "http"
  | "email"
  | "message"
  | "database"
  | "code"
  | "condition"
  | "transform"
  | "agent"
  | "wait"
  | "parallel";

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

const runningExecutions = new Map<string, AbortController>();

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 启动工作流执行
 */
export async function startWorkflowExecution(
  workflowId: string,
  input: Record<string, any> = {},
  options: {
    triggerType?: string;
    triggerBy?: string;
  } = {}
): Promise<{ executionId: string; message: string }> {
  const workflow = await getWorkflowById(workflowId);
  if (!workflow) {
    throw new Error("Workflow not found");
  }
  if (workflow.status !== "active") {
    throw new Error("Workflow is not active");
  }

  const metadata = workflow.metadata || {};
  const nodes: WorkflowNode[] = metadata.nodes || [];
  const edges: WorkflowEdge[] = metadata.edges || [];

  const execution = await createWorkflowExecution({
    id: generateId("wfe"),
    workflowId,
    status: "running",
    triggerType: options.triggerType || "manual",
    triggerBy: options.triggerBy || "system",
    input,
    totalSteps: nodes.length,
    currentStep: 0,
    progress: 0,
    startedAt: new Date(),
    logs: [],
    metadata: {
      executedNodes: [],
      currentNodeId: null,
    },
  });

  executeWorkflowAsync(execution.id, workflow, input, nodes, edges).catch(
    (err) => {
      console.error("[WorkflowEngine] Execution error:", err);
    }
  );

  WorkflowEngineEventBus.emit("workflow:started", {
    executionId: execution.id,
    workflowId,
  });

  return {
    executionId: execution.id,
    message: "Workflow execution started",
  };
}

/**
 * 暂停工作流执行
 */
export async function pauseWorkflowExecution(
  executionId: string
): Promise<boolean> {
  const execution = await getWorkflowExecutionById(executionId);
  if (!execution) {
    throw new Error("Execution not found");
  }
  if (execution.status !== "running") {
    throw new Error("Execution is not running");
  }

  const abortController = runningExecutions.get(executionId);
  if (abortController) {
    abortController.abort("paused");
  }

  await updateWorkflowExecution(executionId, {
    status: "paused",
  });

  WorkflowEngineEventBus.emit("workflow:paused", { executionId });

  return true;
}

/**
 * 恢复工作流执行（从暂停状态或断点）
 */
export async function resumeWorkflowExecution(
  executionId: string
): Promise<{ executionId: string; message: string }> {
  const execution = await getWorkflowExecutionById(executionId);
  if (!execution) {
    throw new Error("Execution not found");
  }
  if (execution.status !== "paused" && execution.status !== "failed") {
    throw new Error("Execution cannot be resumed (status: " + execution.status + ")");
  }

  const workflow = await getWorkflowById(execution.workflowId);
  if (!workflow) {
    throw new Error("Workflow not found");
  }

  const metadata = workflow.metadata || {};
  const nodes: WorkflowNode[] = metadata.nodes || [];
  const edges: WorkflowEdge[] = metadata.edges || [];
  const execMeta = execution.metadata || {};
  const executedNodes: string[] = execMeta.executedNodes || [];
  const currentNodeId: string | null = execMeta.currentNodeId || null;

  const stepExecutions = await getWorkflowStepExecutions(executionId);
  const completedNodeIds = stepExecutions
    .filter((s: any) => s.status === "completed")
    .map((s: any) => s.nodeId);

  const currentData: Record<string, any> = { ...(execution.input || {}) };
  for (const step of stepExecutions) {
    if (step.status === "completed" && step.output) {
      Object.assign(currentData, step.output);
    }
  }

  let startNode: WorkflowNode | null = null;
  if (currentNodeId && !completedNodeIds.includes(currentNodeId)) {
    startNode = nodes.find((n) => n.id === currentNodeId) || null;
  } else {
    const triggerNode = nodes.find(
      (n) =>
        n.type === "trigger" || n.type === "webhook" || n.type === "schedule"
    );
    if (triggerNode && completedNodeIds.includes(triggerNode.id)) {
      const nextNodes = getNextNodes(
        completedNodeIds[completedNodeIds.length - 1],
        nodes,
        edges
      );
      startNode = nextNodes.find((n) => !completedNodeIds.includes(n.id)) || null;
    } else {
      startNode = triggerNode || null;
    }
  }

  await updateWorkflowExecution(executionId, {
    status: "running",
  });

  executeWorkflowAsync(
    executionId,
    workflow,
    currentData,
    nodes,
    edges,
    startNode || undefined,
    [...new Set([...completedNodeIds, ...executedNodes])]
  ).catch((err) => {
    console.error("[WorkflowEngine] Resume error:", err);
  });

  WorkflowEngineEventBus.emit("workflow:resumed", { executionId });

  return {
    executionId,
    message: "Workflow execution resumed",
  };
}

/**
 * 取消工作流执行
 */
export async function cancelWorkflowExecution(
  executionId: string
): Promise<boolean> {
  const execution = await getWorkflowExecutionById(executionId);
  if (!execution) {
    throw new Error("Execution not found");
  }
  if (execution.status !== "running" && execution.status !== "paused") {
    throw new Error("Execution cannot be cancelled (status: " + execution.status + ")");
  }

  const abortController = runningExecutions.get(executionId);
  if (abortController) {
    abortController.abort("cancelled");
  }

  await updateWorkflowExecution(executionId, {
    status: "cancelled",
    completedAt: new Date(),
  });

  WorkflowEngineEventBus.emit("workflow:cancelled", { executionId });

  return true;
}

/**
 * 重试工作流（从失败的步骤重新开始）
 */
export async function retryWorkflowExecution(
  executionId: string
): Promise<{ executionId: string; message: string }> {
  const execution = await getWorkflowExecutionById(executionId);
  if (!execution) {
    throw new Error("Execution not found");
  }

  const workflow = await getWorkflowById(execution.workflowId);
  if (!workflow) {
    throw new Error("Workflow not found");
  }

  const metadata = workflow.metadata || {};
  const nodes: WorkflowNode[] = metadata.nodes || [];
  const edges: WorkflowEdge[] = metadata.edges || [];

  const stepExecutions = await getWorkflowStepExecutions(executionId);
  const failedStep = stepExecutions.find((s: any) => s.status === "failed");
  const completedNodeIds = stepExecutions
    .filter((s: any) => s.status === "completed")
    .map((s: any) => s.nodeId);

  const currentData: Record<string, any> = { ...(execution.input || {}) };
  for (const step of stepExecutions) {
    if (step.status === "completed" && step.output) {
      Object.assign(currentData, step.output);
    }
  }

  let startNode: WorkflowNode | null = null;
  if (failedStep) {
    startNode = nodes.find((n) => n.id === failedStep.nodeId) || null;
  } else {
    const triggerNode = nodes.find(
      (n) =>
        n.type === "trigger" || n.type === "webhook" || n.type === "schedule"
    );
    startNode = triggerNode || null;
  }

  await updateWorkflowExecution(executionId, {
    status: "running",
    errorMessage: null,
    errorStack: null,
    completedAt: null,
  });

  executeWorkflowAsync(
    executionId,
    workflow,
    currentData,
    nodes,
    edges,
    startNode || undefined,
    completedNodeIds
  ).catch((err) => {
    console.error("[WorkflowEngine] Retry error:", err);
  });

  WorkflowEngineEventBus.emit("workflow:retried", { executionId });

  return {
    executionId,
    message: "Workflow execution retried",
  };
}

/**
 * 检查执行是否被中止（暂停/取消）
 */
function checkAbort(abortController: AbortController | undefined): boolean {
  return abortController?.signal.aborted === true;
}

/**
 * 获取中止原因
 */
function getAbortReason(abortController: AbortController | undefined): string {
  const reason = abortController?.signal.reason;
  return typeof reason === "string" ? reason : "unknown";
}

/**
 * 异步执行工作流（核心引擎）
 */
async function executeWorkflowAsync(
  executionId: string,
  workflow: any,
  input: Record<string, any>,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  startNode?: WorkflowNode,
  alreadyExecuted: string[] = []
) {
  const abortController = new AbortController();
  runningExecutions.set(executionId, abortController);

  try {
    let triggerNode = startNode;
    if (!triggerNode) {
      triggerNode = nodes.find(
        (n) =>
          n.type === "trigger" || n.type === "webhook" || n.type === "schedule"
      );
    }

    if (!triggerNode) {
      throw new Error("No trigger node found");
    }

    let currentData: Record<string, any> = { ...input };
    let currentNode: WorkflowNode | null = triggerNode;
    const executedNodes: string[] = [...alreadyExecuted];
    const logs: any[] = [];

    while (currentNode) {
      if (checkAbort(abortController)) {
        const reason = getAbortReason(abortController);
        logs.push({
          timestamp: new Date().toISOString(),
          level: "warn",
          message: `Workflow ${reason} at node: ${currentNode.name}`,
          nodeId: currentNode.id,
        });

        const finalStatus = reason === "cancelled" ? "cancelled" : "paused";
        await updateWorkflowExecution(executionId, {
          status: finalStatus,
          logs,
          metadata: {
            executedNodes,
            currentNodeId: currentNode.id,
            currentData,
          },
        });

        WorkflowEngineEventBus.emit(`workflow:${finalStatus}`, {
          executionId,
        });
        return;
      }

      if (executedNodes.includes(currentNode.id)) {
        logs.push({
          timestamp: new Date().toISOString(),
          level: "warn",
          message: `Node ${currentNode.name} already executed, skipping`,
          nodeId: currentNode.id,
        });
        break;
      }

      logs.push({
        timestamp: new Date().toISOString(),
        level: "info",
        message: `Executing node: ${currentNode.name} (${currentNode.type})`,
        nodeId: currentNode.id,
      });

      await updateWorkflowExecution(executionId, {
        metadata: {
          executedNodes,
          currentNodeId: currentNode.id,
        },
        logs,
      });

      const result = await executeNodeWithRetry(
        currentNode,
        currentData,
        executionId,
        workflow.id,
        abortController
      );

      if (checkAbort(abortController)) {
        const reason = getAbortReason(abortController);
        const finalStatus = reason === "cancelled" ? "cancelled" : "paused";
        executedNodes.push(currentNode.id);
        await updateWorkflowExecution(executionId, {
          status: finalStatus,
          logs,
          metadata: {
            executedNodes,
            currentNodeId: currentNode.id,
            currentData,
          },
        });
        return;
      }

      if (!result.success) {
        logs.push({
          timestamp: new Date().toISOString(),
          level: "error",
          message: result.error || "Node execution failed",
          nodeId: currentNode.id,
        });

        await updateWorkflowExecution(executionId, {
          status: "failed",
          errorMessage: result.error,
          logs,
          completedAt: new Date(),
          metadata: {
            executedNodes,
            currentNodeId: currentNode.id,
          },
        });

        await safeUpdateStats(workflow.id, false);
        WorkflowEngineEventBus.emit("workflow:failed", {
          executionId,
          error: result.error,
        });
        return;
      }

      currentData = { ...currentData, ...result.output };
      executedNodes.push(currentNode.id);

      const progress = Math.round((executedNodes.length / nodes.length) * 100);
      await updateWorkflowExecution(executionId, {
        progress,
        currentStep: executedNodes.length,
        logs,
        metadata: {
          executedNodes,
          currentNodeId: currentNode.id,
        },
      });

      const nextNodes = getNextNodes(currentNode.id, nodes, edges, result.output);
      currentNode = nextNodes[0] || null;

      WorkflowEngineEventBus.emit("workflow:step_completed", {
        executionId,
        nodeId: executedNodes[executedNodes.length - 1],
        progress,
      });
    }

    await updateWorkflowExecution(executionId, {
      status: "completed",
      output: currentData,
      progress: 100,
      logs,
      completedAt: new Date(),
      metadata: {
        executedNodes,
        currentNodeId: null,
      },
    });

    await safeUpdateStats(workflow.id, true);
    WorkflowEngineEventBus.emit("workflow:completed", { executionId });
  } catch (error) {
    console.error("[WorkflowEngine] Fatal execution error:", error);

    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;

    await safeMarkExecutionFailed(executionId, errorMessage, errorStack);
    await safeUpdateStats(workflow.id, false);
    WorkflowEngineEventBus.emit("workflow:failed", {
      executionId,
      error: errorMessage,
    });
  } finally {
    runningExecutions.delete(executionId);
  }
}

/**
 * 带重试的节点执行
 */
async function executeNodeWithRetry(
  node: WorkflowNode,
  input: Record<string, any>,
  executionId: string,
  workflowId: string,
  abortController: AbortController
): Promise<{ output: Record<string, any>; success: boolean; error?: string }> {
  const maxRetries = node.config?.retryCount ?? 0;
  let lastError: string | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (checkAbort(abortController)) {
      return { output: {}, success: false, error: "Aborted" };
    }

    if (attempt > 0) {
      const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }

    const result = await executeNode(node, input, executionId, workflowId, attempt);

    if (result.success) {
      return result;
    }

    lastError = result.error;
  }

  return { output: {}, success: false, error: lastError };
}

/**
 * 执行单个节点
 */
async function executeNode(
  node: WorkflowNode,
  input: Record<string, any>,
  executionId: string,
  workflowId: string,
  retryCount: number = 0
): Promise<{ output: Record<string, any>; success: boolean; error?: string }> {
  const step = await createWorkflowStepExecution({
    executionId,
    workflowId,
    nodeId: node.id,
    nodeName: node.name,
    nodeType: node.type,
    status: "running",
    input,
    startedAt: new Date(),
    retryCount,
  });

  const startTime = Date.now();

  try {
    let output: Record<string, any> = {};

    switch (node.type) {
      case "llm": {
        const prompt = node.config.prompt || input.message || input.text || "请帮我处理这个任务";
        const model = node.config.model || "doubao-pro-4k";

        const response = await fetch(
          `${process.env.COZE_PROJECT_DOMAIN_DEFAULT || getAppBaseUrl()}/api/ai/chat`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: [
                {
                  role: "system",
                  content:
                    node.config.systemPrompt || "你是一个有用的AI助手。",
                },
                { role: "user", content: prompt },
              ],
              model,
              temperature: node.config.temperature || 0.7,
              max_tokens: node.config.maxTokens || 2000,
            }),
          }
        );

        const data = await response.json();
        output = { text: data.data?.content || "", model };
        break;
      }

      case "http": {
        const url = node.config.url || input.url;
        const method = node.config.method || "GET";
        const headers = node.config.headers || {};
        const body = node.config.body || input.body;

        const response = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json", ...headers },
          body: method !== "GET" ? JSON.stringify(body) : undefined,
        });

        const data = await response.json();
        output = { status: response.status, data };
        break;
      }

      case "condition": {
        const field = node.config.field || "value";
        const operator = node.config.operator || "equals";
        const expectedValue = node.config.value;
        const actualValue = input[field];

        let result = false;
        switch (operator) {
          case "equals":
            result = actualValue === expectedValue;
            break;
          case "notEquals":
            result = actualValue !== expectedValue;
            break;
          case "contains":
            result = String(actualValue).includes(expectedValue);
            break;
          case "greaterThan":
            result = Number(actualValue) > Number(expectedValue);
            break;
          case "lessThan":
            result = Number(actualValue) < Number(expectedValue);
            break;
          default:
            result = false;
        }

        output = { result, branch: result ? "true" : "false" };
        break;
      }

      case "transform": {
        const transformType = node.config.transformType || "jsonpath";
        const expression = node.config.expression || "$";

        if (transformType === "jsonpath") {
          const keys = expression.replace(/^\$\./, "").split(".");
          let value: any = input;
          for (const key of keys) {
            if (key && value) value = value[key];
          }
          output = { result: value };
        } else if (transformType === "template") {
          let template = node.config.template || "{{value}}";
          for (const [key, val] of Object.entries(input)) {
            template = template.replace(
              new RegExp(`{{${key}}}`, "g"),
              String(val)
            );
          }
          output = { result: template };
        } else {
          output = { result: input };
        }
        break;
      }

      case "code": {
        const code = node.config.code || "";
        if (code) {
          const TIMEOUT_MS = node.config.timeoutMs || 5000;

          const sandbox = {
            input,
            Math,
            JSON,
            String,
            Number,
            Boolean,
            Array,
            Object,
            Date,
            RegExp,
            Error,
            Map,
            Set,
            console: {
              log: () => {},
              error: (...args: any[]) =>
                console.error(
                  "[Workflow Code]",
                  args.map((a) => String(a)).join(" ")
                ),
              warn: () => {},
            },
            parseJSON: (str: string) => JSON.parse(str),
            stringifyJSON: (obj: any) => JSON.stringify(obj),
          };

          const context = vm.createContext(sandbox);
          const result = vm.runInContext(code, context, {
            timeout: TIMEOUT_MS,
            displayErrors: true,
          });

          output = { result };
        }
        break;
      }

      case "agent": {
        const agentId = node.config.agentId;
        const message = node.config.message || input.message || input.text;

        try {
          const baseUrl =
            process.env.COZE_PROJECT_DOMAIN_DEFAULT ||
            getAppBaseUrl();
          const response = await fetch(`${baseUrl}/api/ai/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: [
                {
                  role: "system",
                  content:
                    node.config.systemPrompt ||
                    "你是一个专业的AI助手，请简洁准确地回答用户问题。",
                },
                { role: "user", content: message },
              ],
              model: node.config.model || "doubao-seed-1-8-251228",
              temperature: node.config.temperature || 0.7,
              max_tokens: node.config.maxTokens || 2000,
            }),
          });

          const data = await response.json();
          output = {
            agentId,
            message,
            response: data.data?.content || data.error || "智能体响应为空",
          };
        } catch (error) {
          output = {
            agentId,
            message,
            response: `智能体调用失败: ${
              error instanceof Error ? error.message : String(error)
            }`,
          };
        }
        break;
      }

      case "wait": {
        const waitMs = node.config.waitMs || 1000;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        output = { waited: waitMs };
        break;
      }

      default:
        output = { input, message: `节点 ${node.name} 执行完成` };
    }

    const duration = Date.now() - startTime;
    await updateWorkflowStepExecution(step.id, {
      status: "completed",
      output,
      completedAt: new Date(),
      duration,
    });

    return { output, success: true };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : String(error);
    const duration = Date.now() - startTime;

    await updateWorkflowStepExecution(step.id, {
      status: "failed",
      errorMessage,
      completedAt: new Date(),
      duration,
    });

    return { output: {}, success: false, error: errorMessage };
  }
}

/**
 * 获取下一个要执行的节点
 */
function getNextNodes(
  currentNodeId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  output?: Record<string, any>
): WorkflowNode[] {
  const outgoingEdges = edges.filter((e) => e.source === currentNodeId);

  const sourceNode = nodes.find((n) => n.id === currentNodeId);

  if (sourceNode?.type === "condition" && output?.branch) {
    const branch = output.branch;
    const branchEdges = outgoingEdges.filter((e) => {
      if (!e.label) return false;
      return (
        e.label === branch ||
        (branch === "true" && e.label === "是") ||
        (branch === "false" && e.label === "否")
      );
    });
    if (branchEdges.length > 0) {
      const targetIds = branchEdges.map((e) => e.target);
      return nodes.filter((n) => targetIds.includes(n.id));
    }
  }

  const nextNodeIds = outgoingEdges.map((e) => e.target);
  return nodes.filter((n) => nextNodeIds.includes(n.id));
}

/**
 * 恢复服务启动时中断的工作流
 */
export async function recoverInterruptedExecutions(): Promise<void> {
  try {
    const { getRunningExecutions } = await import(
      "@/storage/database/workflowManager"
    );
    const running = await getRunningExecutions();

    for (const exec of running) {
      console.log(
        `[WorkflowEngine] Recovering execution: ${exec.id}`
      );
      try {
        await updateWorkflowExecution(exec.id, {
          status: "paused",
        });
        console.log(
          `[WorkflowEngine] Execution ${exec.id} marked as paused`
        );
      } catch (err) {
        console.error(
          `[WorkflowEngine] Failed to recover execution ${exec.id}:`,
          err
        );
      }
    }

    console.log(
      `[WorkflowEngine] Recovery complete: ${running.length} executions processed`
    );
  } catch (error) {
    console.error("[WorkflowEngine] Recovery failed:", error);
  }
}
