import { NextRequest } from "next/server";
import { detectIntent, shouldAutoInvoke } from "@/lib/ai/intent-engine";
import { autoExecuteIntent, formatAutoInvokeMessage } from "@/lib/ai/auto-skill-executor";
import { getActiveLLMConfig, getActiveModelInfo } from "@/lib/model-registry";
import { 
  agentManager, 
  taskManager, 
  knowledgeBaseManager, 
  conversationManager,
  conversationSessionManager 
} from "@/storage/database";

// ================================================================
// 工具定义 —— 对接真实办公数据
// ================================================================

const tools = [
  {
    type: "function",
    function: {
      name: "create_task",
      description: "创建新任务并存入任务管理系统",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "任务标题" },
          description: { type: "string", description: "任务详细描述" },
          priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
          assignedAgentId: { type: "string", description: "分配的智能体ID（可选）" },
        },
        required: ["title", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_agent",
      description: "创建新智能体并加入团队",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "智能体名称" },
          role: { type: "string", description: "智能体角色" },
          department: { type: "string", description: "所属部门" },
          capabilities: { type: "array", items: { type: "string" }, description: "能力标签" },
          description: { type: "string", description: "智能体描述" },
        },
        required: ["name", "role", "department"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tasks",
      description: "获取真实任务列表（含状态、优先级、分配情况）",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["pending", "in_progress", "completed", "cancelled"], description: "按状态筛选" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_agents",
      description: "获取团队智能体列表（含名称、角色、部门、状态）",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "assign_task",
      description: "将任务分配给指定智能体",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "任务ID" },
          agentId: { type: "string", description: "智能体ID" },
        },
        required: ["taskId", "agentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_knowledge_bases",
      description: "获取可用的知识库列表",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "update_task_status",
      description: "更新任务状态（开始/完成/取消）",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "任务ID" },
          status: { type: "string", enum: ["in_progress", "completed", "cancelled"], description: "新状态" },
        },
        required: ["taskId", "status"],
      },
    },
  },
];

// ================================================================
// 工具执行 —— 操作真实数据
// ================================================================

async function executeTool(name: string, args: any): Promise<any> {
  try {
    switch (name) {
      case "create_task": {
        const task = await taskManager.createTask({
          title: args.title,
          description: args.description,
          priority: args.priority || "medium",
          assignedAgentId: args.assignedAgentId || null,
          createdBy: "agent-chat",
        });
        return {
          success: true,
          task,
          message: `任务"${args.title}"创建成功 #${task.id}`,
        };
      }

      case "create_agent": {
        const agent = await agentManager.createAgent({
          name: args.name,
          role: args.role,
          department: args.department,
          capabilities: args.capabilities || [],
          description: args.description || "",
          isActive: true,
        });
        return {
          success: true,
          agent,
          message: `智能体"${args.name}"（${args.role}）创建成功`,
        };
      }

      case "get_tasks": {
        const allTasks = await taskManager.getTasks();
        let filtered = allTasks;
        if (args.status) {
          filtered = allTasks.filter((t: any) => t.status === args.status);
        }
        return {
          success: true,
          tasks: filtered,
          count: filtered.length,
          totalCount: allTasks.length,
        };
      }

      case "get_agents": {
        const agents = await agentManager.getAgents();
        return {
          success: true,
          agents,
          count: agents.length,
        };
      }

      case "assign_task": {
        const result = await taskManager.assignTask(args.taskId, args.agentId);
        if (!result) {
          return { success: false, error: `任务 ${args.taskId} 不存在` };
        }
        const agent = await agentManager.getAgentById(args.agentId);
        return {
          success: true,
          task: result,
          message: `任务已分配给 ${agent?.name || args.agentId}`,
        };
      }

      case "get_knowledge_bases": {
        const kbs = await knowledgeBaseManager.getKnowledgeBases();
        return {
          success: true,
          knowledgeBases: kbs,
          count: kbs.length,
        };
      }

      case "update_task_status": {
        let result;
        if (args.status === "in_progress") {
          result = await taskManager.startTask(args.taskId);
        } else if (args.status === "completed") {
          result = await taskManager.completeTask(args.taskId);
        } else {
          result = await taskManager.updateTask(args.taskId, { status: args.status });
        }
        if (!result) {
          return { success: false, error: `任务 ${args.taskId} 不存在` };
        }
        return {
          success: true,
          task: result,
          message: `任务状态已更新为 ${args.status}`,
        };
      }

      default:
        return { success: false, error: `未知工具: ${name}` };
    }
  } catch (error: any) {
    return { success: false, error: error.message || "工具执行失败" };
  }
}

// ================================================================
// 构建带真实办公数据的 System Prompt
// ================================================================

async function buildOfficeContext(): Promise<{
  systemPrompt: string;
  contextSummary: any;
}> {
  const [agents, tasks, kbs] = await Promise.all([
    agentManager.getAgents().catch(() => []),
    taskManager.getTasks().catch(() => []),
    knowledgeBaseManager.getKnowledgeBases().catch(() => []),
  ]);

  const activeAgents = agents.filter((a: any) => a.isActive !== false);
  const pendingTasks = tasks.filter((t: any) => t.status === "pending" || t.status === "in_progress");
  const completedTasks = tasks.filter((t: any) => t.status === "completed");

  const agentSummary = activeAgents.map((a: any) => 
    `- ${a.name}（${a.role || "成员"}，${a.department || "未分配部门"}）[${a.id}]`
  ).join("\n");

  const taskSummary = pendingTasks.slice(0, 10).map((t: any) =>
    `- [${t.status === "in_progress" ? "进行中" : "待处理"}] ${t.title}（${t.priority || "中"}）[${t.id}]${t.assignedAgentId ? ` → ${t.assignedAgentId}` : ""}`
  ).join("\n");

  const kbSummary = kbs.map((k: any) =>
    `- ${k.name}（${k.documentCount || 0} 文档，类型：${k.type || "通用"}）`
  ).join("\n");

  const contextSummary = {
    totalAgents: agents.length,
    activeAgents: activeAgents.length,
    totalTasks: tasks.length,
    pendingTasks: pendingTasks.length,
    completedTasks: completedTasks.length,
    knowledgeBases: kbs.length,
    hasData: activeAgents.length > 0 || tasks.length > 0 || kbs.length > 0,
  };

  const systemPrompt = `你是智元企业AI中台的智能助手。

## 当前办公数据概览

### 团队智能体（${activeAgents.length} 位）
${agentSummary || "（暂无智能体，可以通过创建智能体来组建团队）"}

### 进行中的任务（${pendingTasks.length} 个）
${taskSummary || "（暂无进行中任务，可以创建新任务来推进工作）"}

### 知识库（${kbs.length} 个）
${kbSummary || "（暂无知识库，可以上传文档创建知识库）"}

### 统计
- 总任务: ${tasks.length}（进行中: ${pendingTasks.length}，已完成: ${completedTasks.length}）
- 团队规模: ${activeAgents.length} 位活跃智能体

## 你的能力

你可以直接在对话中帮用户：
1. 创建/查看/管理任务（用 create_task / get_tasks / update_task_status 工具）
2. 创建/查看智能体（用 create_agent / get_agents 工具）
3. 分配任务给智能体（用 assign_task 工具）
4. 查询知识库（用 get_knowledge_bases 工具）
5. 回答与上述数据相关的任何问题

## 重要规则

- 始终基于上述真实数据回答，不要说"我没有数据"——数据就在你的系统提示中
- 当用户问"有哪些任务"时，直接引用上面的任务列表
- 当用户问"有哪些团队成员"时，直接引用上面的智能体列表
- 回复要简洁、专业、数据驱动，用中文
- 如果用户问的操作你做不到，解释为什么并给出替代方案`;

  return { systemPrompt, contextSummary };
}

// ================================================================
// 智能工具检测 —— 基于关键词解析用户意图
// ================================================================

async function detectAndExecuteTools(message: string, agentInfo: any): Promise<{ results: any[]; hasToolCall: boolean }> {
  const results: any[] = [];
  const hasToolCall = true;
  const lowerMsg = message.toLowerCase();

  // 创建任务
  if (lowerMsg.includes("创建任务") || lowerMsg.includes("发布任务") || lowerMsg.includes("新建任务") || lowerMsg.includes("添加任务")) {
    const match = message.match(/(?:创建|发布|新建|添加)(?:一个)?任务[：:]\s*(.+)/i);
    const title = match ? match[1].substring(0, 80) : message.replace(/创建任务|发布任务|新建任务|添加任务/gi, "").trim() || "新任务";
    results.push(await executeTool("create_task", {
      title,
      description: match ? match[1] : message,
      priority: lowerMsg.includes("紧急") || lowerMsg.includes("urgent") ? "urgent" : 
                lowerMsg.includes("高优") || lowerMsg.includes("重要") ? "high" : "medium",
    }));
  }

  // 创建智能体
  if (lowerMsg.includes("创建智能体") || lowerMsg.includes("新建智能体") || lowerMsg.includes("添加智能体") || lowerMsg.includes("新增agent")) {
    const match = message.match(/(?:创建|新建|添加|新增)(?:一个)?(?:智能体|agent)[：:]\s*(.+)/i);
    if (match) {
      const info = match[1];
      const role = info.includes("产品") ? "产品经理" :
                   info.includes("技术") || info.includes("开发") || info.includes("工程师") ? "开发工程师" :
                   info.includes("架构") ? "架构师" :
                   info.includes("销售") ? "销售经理" :
                   info.includes("客服") ? "客服专员" :
                   info.includes("测试") || info.includes("QA") ? "测试工程师" :
                   info.includes("运维") || info.includes("devops") ? "运维工程师" :
                   info.includes("设计") || info.includes("UI") ? "UI设计师" : "通用助手";
      const dept = info.includes("产品") ? "产品部" :
                   info.includes("技术") || info.includes("开发") ? "技术部" :
                   info.includes("架构") ? "架构部" :
                   info.includes("销售") ? "销售部" :
                   info.includes("客服") ? "客服部" :
                   info.includes("测试") ? "质量部" :
                   info.includes("运维") ? "运维部" :
                   info.includes("设计") ? "设计部" : "运营部";
      results.push(await executeTool("create_agent", {
        name: info.substring(0, 30),
        role,
        department: dept,
        description: info,
        capabilities: [role],
      }));
    }
  }

  // 查看任务
  if (lowerMsg.includes("查看任务") || lowerMsg.includes("任务列表") || lowerMsg.includes("有哪些任务") || lowerMsg.includes("所有任务") || lowerMsg.includes("任务状态")) {
    let status: string | undefined;
    if (lowerMsg.includes("进行中") || lowerMsg.includes("in_progress")) status = "in_progress";
    else if (lowerMsg.includes("完成") || lowerMsg.includes("completed")) status = "completed";
    else if (lowerMsg.includes("待处理") || lowerMsg.includes("pending")) status = "pending";
    results.push(await executeTool("get_tasks", { status }));
  }

  // 查看智能体/团队
  if (lowerMsg.includes("查看智能体") || lowerMsg.includes("智能体列表") || lowerMsg.includes("团队成员") || lowerMsg.includes("有哪些智能体") || lowerMsg.includes("团队列表")) {
    results.push(await executeTool("get_agents", {}));
  }

  // 查看知识库
  if (lowerMsg.includes("知识库") && (lowerMsg.includes("查看") || lowerMsg.includes("有哪些") || lowerMsg.includes("列表"))) {
    results.push(await executeTool("get_knowledge_bases", {}));
  }

  // 分配任务
  if (lowerMsg.includes("分配") && lowerMsg.includes("任务")) {
    // 简单实现：生成一条需要更多信息的回复
    results.push({
      success: true,
      info: true,
      message: '请指定要分配的任务ID和智能体ID。你可以先说"查看任务"和"查看智能体"来获取列表。',
    });
  }

  return { results, hasToolCall: results.length > 0 };
}

// ================================================================
// POST 主处理
// ================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const { message, history = [], agentInfo = {}, conversationId, modelConfig, contextData } = JSON.parse(body);

    const activeModel = getActiveModelInfo();
    const llmConfig = modelConfig?.endpoint 
      ? modelConfig
      : getActiveLLMConfig();

    console.log("[agent/chat] 请求:", { message: message?.substring(0, 80), agent: agentInfo?.name, model: activeModel?.name });

    // 预加载办公数据上下文
    const { systemPrompt, contextSummary } = await buildOfficeContext();

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          // 1. 先发送上下文数据给前端
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ 
              type: "context", 
              context: contextSummary,
              model: { name: activeModel?.name || "DeepSeek V4 Pro", provider: activeModel?.provider || "deepseek" }
            })}\n\n`)
          );

          // 2. 意图识别 + 自动技能调用
          const intent = detectIntent(message);
          const autoResult = await autoExecuteIntent(message, {
            projectPath: process.cwd(),
            userMessage: message,
            conversationHistory: history,
            agentInfo,
            llmEndpoint: llmConfig.endpoint,
            llmApiKey: llmConfig.apiKey,
            llmModel: llmConfig.model,
          });

          if (autoResult.autoInvoked && autoResult.output) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "auto_invoke", intent: autoResult.intent, skill: autoResult.skill, message: autoResult.output })}\n\n`)
            );
          }

          // 3. 工具检测与执行
          const { results: toolResults, hasToolCall } = await detectAndExecuteTools(message, agentInfo);

          if (toolResults.length > 0) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "tool_results", results: toolResults })}\n\n`)
            );
          }

          // 4. AI 对话
          let fullContent = "";
          let useLocalResponse = true;

          try {
            const llmApiUrl = llmConfig.endpoint;
            const llmApiKey = llmConfig.apiKey;
            const llmModel = llmConfig.model;
            const authType = llmConfig.authType || "bearer_token";
            const isOllama = llmApiUrl.includes("localhost:11434") || llmApiUrl.includes("ollama") || llmApiUrl.includes("127.0.0.1");
            const hasValidConfig = llmApiUrl && (isOllama || (llmApiKey && llmApiKey.length > 10));

            if (hasValidConfig) {
              const skillHelp = autoResult.autoInvoked ? "" : getSkillSuggestions(message);

              // 将工具执行结果格式化后加入对话
              let toolContext = "";
              if (toolResults.length > 0) {
                toolContext = "\n\n工具执行结果：\n" + toolResults.map((r: any) => {
                  if (r.task) return `- 创建任务: ${r.task.title} (ID: ${r.task.id}, 优先级: ${r.task.priority})`;
                  if (r.agent) return `- 创建智能体: ${r.agent.name} (角色: ${r.agent.role})`;
                  if (r.tasks) return `- 查询到 ${r.count} 个任务: ${r.tasks.map((t: any) => `${t.title}[${t.status}]`).join(", ")}`;
                  if (r.agents) return `- 查询到 ${r.count} 个智能体: ${r.agents.map((a: any) => a.name).join(", ")}`;
                  if (r.knowledgeBases) return `- 查询到 ${r.count} 个知识库`;
                  if (r.info) return `- ${r.message}`;
                  return "";
                }).filter(Boolean).join("\n");
              }

              const fullSystemPrompt = systemPrompt + toolContext + skillHelp;

              const headers: Record<string, string> = {
                "Content-Type": "application/json",
              };
              if (!isOllama && llmApiKey && authType === "bearer_token") {
                headers["Authorization"] = `Bearer ${llmApiKey}`;
              }

              const requestBody: any = {
                model: llmModel,
                messages: [
                  { role: "system", content: fullSystemPrompt },
                  ...history.slice(-10).map((m: any) => ({ role: m.role, content: m.content })),
                  { role: "user", content: message },
                ],
                stream: true,
              };

              let apiUrl = llmApiUrl;
              if (isOllama && !llmApiUrl.endsWith("/api/chat")) {
                apiUrl = llmApiUrl + "/api/chat";
              }

              console.log("[agent/chat] 调用 LLM:", apiUrl, "model:", llmModel);

              const response = await fetch(apiUrl, {
                method: "POST",
                headers,
                body: JSON.stringify(requestBody),
              });

              if (response.ok && response.body) {
                useLocalResponse = false;
                const reader = response.body.getReader();
                const decoder = new TextDecoder();

                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  const chunk = decoder.decode(value);
                  const lines = chunk.split("\n");
                  for (const line of lines) {
                    if (line.startsWith("data: ")) {
                      const data = line.slice(6);
                      if (data === "[DONE]") continue;
                      try {
                        const parsed = JSON.parse(data);
                        const text = parsed.choices?.[0]?.delta?.content || parsed.message?.content || parsed.content || "";
                        if (text) {
                          fullContent += text;
                          controller.enqueue(
                            encoder.encode(`data: ${JSON.stringify({ type: "content", content: text })}\n\n`)
                          );
                        }
                      } catch (parseError) {
                        console.error("[agent/chat] SSE JSON parse error:", parseError);
                      }
                    }
                  }
                }
              } else {
                console.error("[agent/chat] LLM 响应失败:", response.status);
              }
            }
          } catch (llmError) {
            console.error("[agent/chat] LLM 调用异常:", llmError);
          }

          // 5. 本地回退回复
          if (useLocalResponse || !fullContent) {
            fullContent = generateSmartLocalResponse(message, toolResults, contextSummary);
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "content", content: fullContent })}\n\n`)
            );
          }

          controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
          controller.close();
        } catch (error) {
          console.error("[agent/chat] 流错误:", error);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "error", error: "处理出错，请重试" })}\n\n`)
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
    console.error("[agent/chat] API 错误:", error);
    return Response.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

// ================================================================
// 技能建议
// ================================================================

function getSkillSuggestions(message: string): string {
  const lowerMsg = message.toLowerCase();
  if (lowerMsg.includes("构思") || lowerMsg.includes("想法") || lowerMsg.includes("产品")) return "\n\n你可以使用 /ideation 技能来帮你梳理产品需求和方向";
  if (lowerMsg.includes("审查") || lowerMsg.includes("review") || lowerMsg.includes("代码")) return "\n\n你可以使用 /review 技能来帮你进行代码审查";
  if (lowerMsg.includes("调试") || lowerMsg.includes("问题") || lowerMsg.includes("报错")) return "\n\n你可以使用 /debug 技能来帮你排查问题";
  if (lowerMsg.includes("架构") || lowerMsg.includes("设计")) return "\n\n你可以使用 /architect 技能来帮你设计系统架构";
  if (lowerMsg.includes("安全") || lowerMsg.includes("漏洞")) return "\n\n你可以使用 /security 技能来帮你进行安全审计";
  if (lowerMsg.includes("测试")) return "\n\n你可以使用 /test 技能来帮你规划测试用例";
  if (lowerMsg.includes("部署") || lowerMsg.includes("发布")) return "\n\n你可以使用 /deploy 技能来帮你规划部署流程";
  return "";
}

// ================================================================
// 智能本地回复（基于真实办公数据）
// ================================================================

function generateSmartLocalResponse(message: string, toolResults: any[], context: any): string {
  let response = "";

  // 优先处理工具执行结果
  if (toolResults.length > 0) {
    for (const r of toolResults) {
      if (r.task && r.success) {
        response += `已创建任务「${r.task.title}」\n`;
        response += `- ID: ${r.task.id}\n`;
        response += `- 优先级: ${r.task.priority || "中"}\n`;
        response += `- 状态: 待处理\n`;
        response += r.task.assignedAgentId ? `- 已分配给: ${r.task.assignedAgentId}\n` : "";
        response += `\n你可以在任务面板中查看和管理这个任务。\n\n`;
      }
      if (r.agent && r.success) {
        response += `已创建智能体「${r.agent.name}」\n`;
        response += `- 角色: ${r.agent.role}\n`;
        response += `- 部门: ${r.agent.department}\n`;
        response += `\n新成员已加入团队，可以在智能体控制台查看。\n\n`;
      }
      if (r.tasks) {
        response += `当前任务列表（共 ${r.count} 个，系统总计 ${context.totalTasks} 个）：\n`;
        r.tasks.slice(0, 8).forEach((t: any) => {
          const statusLabel = t.status === "completed" ? "已完成" :
                              t.status === "in_progress" ? "进行中" :
                              t.status === "cancelled" ? "已取消" : "待处理";
          response += `- [${statusLabel}] ${t.title}（${t.priority || "中"}）\n`;
        });
        if (r.count > 8) response += `...还有 ${r.count - 8} 个任务\n`;
        response += `\n`;
      }
      if (r.agents) {
        response += `团队智能体（共 ${r.count} 位）：\n`;
        r.agents.forEach((a: any) => {
          response += `- ${a.name} - ${a.role || "成员"}（${a.department || "未分配"}）\n`;
        });
        response += `\n`;
      }
      if (r.knowledgeBases) {
        response += `知识库列表（共 ${r.count} 个）：\n`;
        r.knowledgeBases.forEach((k: any) => {
          response += `- ${k.name}（${k.documentCount || 0} 篇文档）\n`;
        });
        response += `\n`;
      }
      if (r.info) {
        response += `${r.message}\n\n`;
      }
    }
  }

  // 如果没有工具结果，基于办公数据上下文智能回复
  if (!response) {
    const lowerMsg = message.toLowerCase();

    if (lowerMsg.match(/你好|您好|hi|hello|hey|嗨/)) {
      response = `你好！我是智元企业AI中台的智能助手。\n\n`;
      response += `当前系统状态：\n`;
      response += `- 团队: ${context.activeAgents} 位活跃智能体\n`;
      response += `- 任务: ${context.pendingTasks} 个进行中/${context.totalTasks} 个总计\n`;
      response += `- 知识库: ${context.knowledgeBases} 个\n\n`;
      response += `我可以帮你管理任务、创建智能体、查询知识库。有什么需要？`;
    } else if (lowerMsg.match(/帮助|能做什么|功能/)) {
      response = `我能帮你处理这些事务：\n\n`;
      response += `任务管理\n`;
      response += `- 创建任务 / 查看所有任务\n`;
      response += `- 更新任务状态 / 分配任务\n\n`;
      response += `团队管理\n`;
      response += `- 创建智能体 / 查看团队成员\n\n`;
      response += `知识管理\n`;
      response += `- 查看知识库 / 搜索文档\n\n`;
      response += `专业技能\n`;
      response += `- /review 代码审查\n`;
      response += `- /architect 架构设计\n`;
      response += `- /debug 问题调试\n`;
      response += `- /ideation 产品构思\n\n`;
      response += `当前团队有 ${context.activeAgents} 位成员，${context.pendingTasks} 个进行中任务。想从哪开始？`;
    } else if (lowerMsg.match(/统计|概览|概况|多少/)) {
      response = `智元企业AI中台当前概况：\n\n`;
      response += `智能体: ${context.activeAgents} 位活跃 / ${context.totalAgents} 位总计\n`;
      response += `任务: ${context.pendingTasks} 个进行中 / ${context.completedTasks} 个已完成 / ${context.totalTasks} 个总计\n`;
      response += `知识库: ${context.knowledgeBases} 个\n\n`;
      response += `需要更详细的信息吗？可以说"查看任务列表"或"查看团队成员"。`;
    } else {
      response = `我理解你的需求。当前系统有 ${context.activeAgents} 位智能体、${context.pendingTasks} 个进行中任务。\n\n`;
      response += `试试这些指令：\n`;
      response += `- "查看所有任务" — 了解项目进度\n`;
      response += `- "查看团队成员" — 了解智能体阵容\n`;
      response += `- "创建一个任务：XXX" — 发布新任务\n`;
      response += `- "创建一个智能体：XXX" — 添加新成员`;
    }
  }

  return response;
}
