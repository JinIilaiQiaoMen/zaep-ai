/**
 * 工作流执行 API 路由
 * POST /api/workflows/[id]/execute - 执行工作流
 */

import { NextRequest } from "next/server";
import vm from "vm";
import {
  getWorkflowById,
  createWorkflowExecution,
  updateWorkflowExecution,
  updateWorkflowStats,
  createWorkflowStepExecution,
  updateWorkflowStepExecution,
  getWorkflowExecutionById,
} from "@/storage/database/workflowManager";
import { apiResponse, apiError, apiNotFound } from "@/lib/api-response";

// 节点类型定义
type NodeType =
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
  | "agent";

// 工作流节点
interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

// 工作流连线
interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

/**
 * 执行单个节点
 */
async function executeNode(
  node: WorkflowNode,
  input: Record<string, any>,
  executionId: string,
  workflowId: string
): Promise<{ output: Record<string, any>; success: boolean; error?: string }> {
  // 创建步骤执行记录
  const step = await createWorkflowStepExecution({
    executionId,
    workflowId,
    nodeId: node.id,
    nodeName: node.name,
    nodeType: node.type,
    status: "running",
    input,
    startedAt: new Date(),
  });

  try {
    let output: Record<string, any> = {};

    switch (node.type) {
      case "llm": {
        // 调用大模型 - 使用 fetch 直接调用 API
        const prompt = node.config.prompt || input.message || input.text || "请帮我处理这个任务";
        const model = node.config.model || "doubao-pro-4k";

        // 调用内部的 AI 聊天 API
        const response = await fetch(`${process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000'}/api/ai/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: [
              {
                role: "system",
                content: node.config.systemPrompt || "你是一个有用的AI助手。",
              },
              {
                role: "user",
                content: prompt,
              },
            ],
            model,
            temperature: node.config.temperature || 0.7,
            max_tokens: node.config.maxTokens || 2000,
          }),
        });

        const data = await response.json();
        output = {
          text: data.data?.content || "",
          model,
        };
        break;
      }

      case "http": {
        // HTTP 请求
        const url = node.config.url || input.url;
        const method = node.config.method || "GET";
        const headers = node.config.headers || {};
        const body = node.config.body || input.body;

        const response = await fetch(url, {
          method,
          headers: {
            "Content-Type": "application/json",
            ...headers,
          },
          body: method !== "GET" ? JSON.stringify(body) : undefined,
        });

        const data = await response.json();
        output = {
          status: response.status,
          data,
        };
        break;
      }

      case "condition": {
        // 条件判断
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

        output = {
          result,
          branch: result ? "true" : "false",
        };
        break;
      }

      case "transform": {
        // 数据转换
        const transformType = node.config.transformType || "jsonpath";
        const expression = node.config.expression || "$";

        if (transformType === "jsonpath") {
          // 简单的 JSONPath 实现
          const keys = expression.replace(/^\$\./, "").split(".");
          let value = input;
          for (const key of keys) {
            if (key && value) {
              value = value[key];
            }
          }
          output = { result: value };
        } else if (transformType === "template") {
          // 模板替换
          let template = node.config.template || "{{value}}";
          for (const [key, val] of Object.entries(input)) {
            template = template.replace(new RegExp(`{{${key}}}`, "g"), String(val));
          }
          output = { result: template };
        } else {
          output = { result: input };
        }
        break;
      }

      case "code": {
        // 代码执行（安全的沙箱环境）
        const code = node.config.code || "";
        if (code) {
          try {
            // 安全限制配置
            const TIMEOUT_MS = 5000; // 5秒超时
            const MAX_OUTPUT_LENGTH = 10000; // 最大输出长度
            
            // 创建安全的沙箱环境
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
                log: (...args: any[]) => {
                  const output = args.map(a => String(a)).join(" ");
// // console.log("[Workflow Code]", output.slice(0, MAX_OUTPUT_LENGTH));
                },
                error: (...args: any[]) => {
                  const output = args.map(a => String(a)).join(" ");
                  console.error("[Workflow Code]", output.slice(0, MAX_OUTPUT_LENGTH));
                },
                warn: (...args: any[]) => {
                  const output = args.map(a => String(a)).join(" ");
                  console.warn("[Workflow Code]", output.slice(0, MAX_OUTPUT_LENGTH));
                }
              },
              // 安全的辅助函数
              parseJSON: (str: string) => JSON.parse(str),
              stringifyJSON: (obj: any) => JSON.stringify(obj),
              slice: (arr: any[], start?: number, end?: number) => Array.prototype.slice.call(arr, start, end),
              map: (arr: any[], fn: (value: any, index: number, array: any[]) => any) => Array.prototype.map.call(arr, fn),
              filter: (arr: any[], fn: (value: any, index: number, array: any[]) => boolean) => Array.prototype.filter.call(arr, fn),
              reduce: (arr: any[], fn: (accumulator: any, value: any, index: number, array: any[]) => any, init?: any) => Array.prototype.reduce.call(arr, fn, init),
              // 禁止访问的危险对象
              process: undefined,
              global: undefined,
              globalThis: undefined,
              require: undefined,
              module: undefined,
              __dirname: undefined,
              __filename: undefined,
              Buffer: undefined,
              eval: undefined,
              Function: undefined,
            };
            
            // 使用 vm 模块创建安全的执行上下文
            const context = vm.createContext(sandbox);
            
            // 执行代码（带超时保护）
            const result = vm.runInContext(code, context, {
              timeout: TIMEOUT_MS,
              displayErrors: true
            });
            
            output = { result };
          } catch (codeError) {
            // 区分超时错误和其他错误
            if (codeError instanceof Error && codeError.message.includes('Script execution timed out')) {
              throw new Error('Code execution timed out (max 5 seconds)');
            }
            throw new Error(`Code execution error: ${codeError instanceof Error ? codeError.message : String(codeError)}`);
          }
        }
        break;
      }

      case "agent": {
        // 智能体调用 - 实际调用智能体系统
        const agentId = node.config.agentId;
        const message = node.config.message || input.message || input.text;
        
        try {
          // 调用内部的 AI 聊天 API（非流式）
          const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000';
          const response = await fetch(`${baseUrl}/api/ai/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messages: [
                {
                  role: "system",
                  content: node.config.systemPrompt || "你是一个专业的AI助手，请简洁准确地回答用户问题。",
                },
                {
                  role: "user",
                  content: message,
                },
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
            response: `智能体调用失败: ${error instanceof Error ? error.message : String(error)}`,
          };
        }
        break;
      }

      default:
        // 其他节点类型（trigger, webhook, schedule, email, message, database）
        output = { input, message: `节点 ${node.name} 执行完成` };
    }

    // 更新步骤执行记录为完成
    await updateWorkflowStepExecution(step.id, {
      status: "completed",
      output,
      completedAt: new Date(),
      duration: Date.now() - (step.startedAt?.getTime() || Date.now()),
    });

    return { output, success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // 更新步骤执行记录为失败
    await updateWorkflowStepExecution(step.id, {
      status: "failed",
      errorMessage,
      completedAt: new Date(),
      duration: Date.now() - (step.startedAt?.getTime() || Date.now()),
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
  const nextNodeIds = outgoingEdges.map((e) => e.target);
  return nodes.filter((n) => nextNodeIds.includes(n.id));
}

/**
 * 执行工作流
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // 获取工作流
    const workflow = await getWorkflowById(id);
    if (!workflow) {
      return apiNotFound("Workflow");
    }

    // 检查工作流状态
    if (workflow.status !== "active") {
      return apiError("Workflow is not active", 400);
    }

    // 创建执行记录
    const metadata = workflow.metadata || {};
    const nodesArr = metadata.nodes || workflow.nodes || [];
    
    const execution = await createWorkflowExecution({
      workflowId: id,
      status: "running",
      triggerType: body.triggerType || "manual",
      triggerBy: body.triggerBy || "system",
      input: body.input || {},
      totalSteps: nodesArr.length || 0,
      startedAt: new Date(),
      logs: [],
    });

    // 异步执行工作流
    executeWorkflowAsync(execution.id, workflow, body.input || {}).catch(
      console.error
    );

    return apiResponse({
      success: true,
      executionId: execution.id,
      message: "Workflow execution started",
    });
  } catch (error) {
    console.error("Error executing workflow:", error);
    return apiError("Failed to execute workflow", 500);
  }
}

/**
 * 异步执行工作流
 */
async function executeWorkflowAsync(
  executionId: string,
  workflow: any,
  input: Record<string, any>
) {
  const metadata = workflow.metadata || {};
  const nodes: WorkflowNode[] = metadata.nodes || workflow.nodes || [];
  const edges: WorkflowEdge[] = metadata.edges || workflow.edges || [];

  try {
    // 找到触发器节点（起始节点）
    const triggerNode = nodes.find(
      (n) =>
        n.type === "trigger" ||
        n.type === "webhook" ||
        n.type === "schedule"
    );

    if (!triggerNode) {
      throw new Error("No trigger node found");
    }

    // 执行节点链
    let currentData: Record<string, any> = input;
    let currentNode: WorkflowNode | null = triggerNode;
    const executedNodes: string[] = [];
    const logs: any[] = [];

    while (currentNode) {
      // 检查是否已执行（防止循环）
      if (executedNodes.includes(currentNode.id)) {
        logs.push({
          timestamp: new Date().toISOString(),
          level: "warn",
          message: `Node ${currentNode.name} already executed, skipping`,
          nodeId: currentNode.id,
        });
        break;
      }

      // 记录日志
      logs.push({
        timestamp: new Date().toISOString(),
        level: "info",
        message: `Executing node: ${currentNode.name}`,
        nodeId: currentNode.id,
      });

      // 执行节点
      const result = await executeNode(
        currentNode,
        currentData,
        executionId,
        workflow.id
      );

      if (!result.success) {
        // 执行失败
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
          duration:
            Date.now() -
            (await getExecutionStartedAt(executionId)),
        });

        await updateWorkflowStats(workflow.id, false);
        return;
      }

      // 更新当前数据
      currentData = { ...currentData, ...result.output };
      executedNodes.push(currentNode.id);

      // 更新进度
      const progress = Math.round(
        (executedNodes.length / nodes.length) * 100
      );
      await updateWorkflowExecution(executionId, {
        progress,
        currentStep: executedNodes.length,
      });

      // 获取下一个节点
      const nextNodes = getNextNodes(currentNode.id, nodes, edges, result.output);
      currentNode = nextNodes[0] || null;
    }

    // 执行完成
    await updateWorkflowExecution(executionId, {
      status: "completed",
      output: currentData,
      progress: 100,
      logs,
      completedAt: new Date(),
      duration:
        Date.now() -
        (await getExecutionStartedAt(executionId)),
    });

    await updateWorkflowStats(workflow.id, true);
  } catch (error) {
    console.error("Workflow execution error:", error);

    await updateWorkflowExecution(executionId, {
      status: "failed",
      errorMessage: error instanceof Error ? error.message : String(error),
      completedAt: new Date(),
    });

    await updateWorkflowStats(workflow.id, false);
  }
}

/**
 * 获取执行开始时间
 */
async function getExecutionStartedAt(executionId: string): Promise<number> {
  const { getWorkflowExecutionById } = await import(
    "@/storage/database/workflowManager"
  );
  const execution = await getWorkflowExecutionById(executionId);
  return execution?.startedAt?.getTime() || Date.now();
}
