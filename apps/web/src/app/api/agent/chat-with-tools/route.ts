import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { LLMClient, Config, getDb } from "@/lib/coze-compat";
import { taskManager } from "@/storage/database";
import * as schema from "@/storage/database/shared/schema";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

interface Tool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: any;
  };
}

// 定义可用的工具
const tools: Tool[] = [
  {
    type: "function",
    function: {
      name: "create_task",
      description: "创建一个新任务。当用户想要发布任务、安排工作、启动项目时使用此工具。",
      parameters: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "任务标题",
          },
          description: {
            type: "string",
            description: "任务详细描述",
          },
          priority: {
            type: "string",
            enum: ["low", "medium", "high", "urgent"],
            description: "任务优先级",
          },
          assignedAgentId: {
            type: "string",
            description: "分配的智能体ID（可选，如果不指定会自动分配）",
          },
        },
        required: ["title", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_agent",
      description: "创建一个新的智能体。当用户需要创建新的AI助手、团队成员或角色时使用此工具。",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "智能体名称",
          },
          role: {
            type: "string",
            description: "智能体角色，如：CEO、CTO、产品经理、开发工程师等",
          },
          department: {
            type: "string",
            description: "所属部门，如：管理层、技术部、产品部、销售部等",
          },
          capabilities: {
            type: "array",
            items: {
              type: "string",
            },
            description: "能力标签列表",
          },
          description: {
            type: "string",
            description: "智能体描述",
          },
        },
        required: ["name", "role", "department"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tasks",
      description: "获取任务列表。当用户想查看任务、了解项目进度时使用此工具。",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description: "任务状态筛选（可选）：pending, assigned, in_progress, completed, cancelled",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_agents",
      description: "获取智能体列表。当用户想查看团队成员、了解可用的智能体时使用此工具。",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "assign_task",
      description: "将任务分配给智能体。当用户想要重新分配任务或指定执行人时使用此工具。",
      parameters: {
        type: "object",
        properties: {
          taskId: {
            type: "string",
            description: "任务ID",
          },
          agentId: {
            type: "string",
            description: "智能体ID",
          },
        },
        required: ["taskId", "agentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task_status",
      description: "更新任务状态。当用户想要启动、完成或取消任务时使用此工具。",
      parameters: {
        type: "object",
        properties: {
          taskId: {
            type: "string",
            description: "任务ID",
          },
          status: {
            type: "string",
            enum: ["in_progress", "completed", "cancelled"],
            description: "新状态",
          },
        },
        required: ["taskId", "status"],
      },
    },
  },
];

// 工具执行函数
async function executeToolCall(name: string, args: any): Promise<any> {
  switch (name) {
    case "create_task": {
      const task = await taskManager.createTask({
        title: args.title,
        description: args.description,
        priority: args.priority || "medium",
        status: "pending",
        assignedAgentId: args.assignedAgentId || null,
        createdBy: "user", // 默认创建者
      });
      return { success: true, task, message: `任务"${args.title}"已成功创建` };
    }

    case "create_agent": {
      // 直接使用数据库操作创建智能体
      const db = await getDb(schema);
      const [agent] = await db.insert(schema.agents).values({
        name: args.name,
        role: args.role,
        department: args.department,
        capabilities: args.capabilities || [],
        description: args.description || "",
        isActive: true,
      }).returning();
      return { success: true, agent, message: `智能体"${args.name}"已成功创建` };
    }

    case "get_tasks": {
      const tasks = await taskManager.getTasks();
      let filteredTasks = tasks;
      if (args.status) {
        filteredTasks = tasks.filter((t: any) => t.status === args.status);
      }
      return { success: true, tasks: filteredTasks, count: filteredTasks.length };
    }

    case "get_agents": {
      const agents = await taskManager.getAvailableAgents();
      return { success: true, agents, count: agents.length };
    }

    case "assign_task": {
      await taskManager.assignTask(args.taskId, args.agentId);
      return { success: true, message: "任务分配成功" };
    }

    case "update_task_status": {
      const statusMap: Record<string, string> = {
        "in_progress": "in_progress",
        "completed": "completed",
        "cancelled": "cancelled",
      };
      const task = await taskManager.updateTask(args.taskId, { 
        status: statusMap[args.status] as any 
      });
      return { success: true, message: `任务状态已更新为"${args.status}"`, task };
    }

    default:
      return { success: false, error: `未知工具: ${name}` };
  }
}

export async function POST(request: NextRequest) {
  try {
    const { message, history, agentInfo } = await parseBody(request);

    // 初始化LLM客户端
    const config = new Config();
    const client = new LLMClient(config);

    // 构建系统提示
    const systemPrompt = `你是智元企业AI中台的智能助手${agentInfo?.name ? `，名为"${agentInfo.name}"` : ''}。
${agentInfo?.role ? `你的角色是：${agentInfo.role}` : ''}

你是一个能够执行真实系统操作的企业AI助手。你可以：
1. 创建和管理任务
2. 创建和配置智能体
3. 分配任务给合适的智能体
4. 查看任务和智能体状态
5. 协调多智能体协作

重要规则：
- 当用户提出需要执行操作的需求时，你必须调用相应的工具来执行真实操作
- 不要只是描述你会做什么，而是真正调用工具去执行
- 执行操作后，向用户报告具体的执行结果（如创建的任务ID、智能体名称等）
- 如果需要更多信息才能执行操作，请明确告诉用户缺少什么信息
- 始终使用中文回复

请用专业、简洁的中文回复用户。`;

    // 构建消息历史
    const messages: Message[] = [
      { role: "system", content: systemPrompt },
      ...(history || []),
      { role: "user", content: message },
    ];

    // 创建流式响应
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 第一步：让LLM生成回复（可能包含工具调用）
          const llmStream = client.stream(messages, {
            model: "doubao-seed-1-8-251228",
            temperature: 0.7,
          });

          let fullContent = "";
          const toolCalls: any[] = [];

          // 检查流是否存在
          if (!llmStream) {
            throw new Error("LLM stream is undefined");
          }

          for await (const chunk of llmStream) {
            // 跳过空chunk
            if (!chunk) continue;
            
            if (chunk.content) {
              const text = chunk.content.toString();
              fullContent += text;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "content", content: text })}\n\n`)
              );
            }

            // 检查是否有工具调用（这里简化处理，实际需要LLM支持function calling）
            // 由于当前SDK可能不支持原生的function calling，我们使用提示词方式
          }

          // 检测用户意图并执行操作
          const lowerMessage = message.toLowerCase();
          const toolResults: any[] = [];

          // 检测创建任务意图
          if (lowerMessage.includes("创建任务") || lowerMessage.includes("发布任务") || 
              lowerMessage.includes("新建任务") || lowerMessage.includes("添加任务")) {
            
            // 从消息中提取任务信息
            const taskMatch = message.match(/(?:创建|发布|新建|添加)(?:一个)?任务[：:]\s*(.+)/);
            if (taskMatch) {
              const taskInfo = taskMatch[1];
              const result = await executeToolCall("create_task", {
                title: taskInfo.substring(0, 50),
                description: taskInfo,
                priority: "medium",
              });
              toolResults.push(result);
            }
          }

          // 检测创建智能体意图
          if (lowerMessage.includes("创建智能体") || lowerMessage.includes("新建智能体") || 
              lowerMessage.includes("添加智能体") || lowerMessage.includes("创建agent")) {
            
            const agentMatch = message.match(/(?:创建|新建|添加)(?:一个)?(?:智能体|agent)[：:]\s*(.+)/i);
            if (agentMatch) {
              const agentInfo = agentMatch[1];
              // 简单解析角色和部门
              const role = agentInfo.includes("产品") ? "产品经理" : 
                          agentInfo.includes("技术") ? "开发工程师" :
                          agentInfo.includes("销售") ? "销售经理" : "通用助手";
              const department = agentInfo.includes("产品") ? "产品部" :
                                agentInfo.includes("技术") ? "技术部" :
                                agentInfo.includes("销售") ? "销售部" : "运营部";
              
              const result = await executeToolCall("create_agent", {
                name: agentInfo.substring(0, 20),
                role,
                department,
                description: agentInfo,
              });
              toolResults.push(result);
            }
          }

          // 检测查看任务意图
          if (lowerMessage.includes("查看任务") || lowerMessage.includes("任务列表") || 
              lowerMessage.includes("有哪些任务")) {
            const result = await executeToolCall("get_tasks", {});
            toolResults.push(result);
          }

          // 检测查看智能体意图
          if (lowerMessage.includes("查看智能体") || lowerMessage.includes("智能体列表") || 
              lowerMessage.includes("有哪些智能体") || lowerMessage.includes("团队成员")) {
            const result = await executeToolCall("get_agents", {});
            toolResults.push(result);
          }

          // 如果执行了工具，发送工具执行结果
          if (toolResults.length > 0) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "tool_results", results: toolResults })}\n\n`)
            );

            // 基于工具结果生成总结
            const summaryPrompt = `基于以下工具执行结果，向用户总结操作结果：
${JSON.stringify(toolResults, null, 2)}

请用简洁友好的中文告诉用户执行了什么操作以及结果。`;
            
            const summaryStream = client.stream([
              { role: "system", content: "你是企业AI助手，负责向用户汇报操作结果。" },
              { role: "user", content: summaryPrompt },
            ], {
              model: "doubao-seed-1-8-251228",
              temperature: 0.5,
            });

            if (summaryStream) {
              for await (const chunk of summaryStream) {
                if (!chunk) continue;
                if (chunk.content) {
                  const text = chunk.content.toString();
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ type: "summary", content: text })}\n\n`)
                  );
                }
              }
            }
          }

          controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
          controller.close();
        } catch (error) {
          console.error("Stream error:", error);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", error: "对话处理出错，请重试" })}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  } catch (error) {
    console.error("API error:", error);
    return new Response(JSON.stringify({ error: "服务器错误" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
