import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { getAppBaseUrl } from '@/lib/app-url';
import { agentManager } from "@/storage/database";
import { conversationManager } from "@/storage/database";
import { knowledgeBaseManager } from "@/storage/database";
import { taskDeliverableManager } from "@/storage/database";
import { LLMClient, createLLMClient } from "@/lib/llm-client";
import { ragService } from "@/lib/rag-service";
import { TokenManager } from "@/lib/rag";
import { getPromptInjectionProtector } from "@/lib/security/prompt-injection-protector";
import { withApiMetrics } from "@/lib/api-metrics";

/**
 * POST /api/chat - 与智能体对话（流式输出）
 * 迁移自 Coze SDK，使用统一 LLM 客户端
 */
export const POST = withApiMetrics(async (request: NextRequest) => {
  let agent: any;
  let taskId: string | null = null;
  let agentId: string = "";
  let message: string = "";
  let conversationHistory: any[] = [];

  try {
    const body = await parseBody(request);
    agentId = body.agentId;
    message = body.message;
    conversationHistory = body.conversationHistory || [];
    taskId = body.taskId || null;

    if (!agentId || !message) {
      return new Response(
        JSON.stringify({ error: "缺少必填字段: agentId 和 message" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // 获取智能体信息
    agent = await agentManager.getAgentById(agentId);
    if (!agent) {
      return new Response(
        JSON.stringify({ error: "智能体不存在" }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    }

    // 获取任务信息（如果有）
    let taskContext = "";
    if (taskId) {
      try {
        const { taskManager } = await import("@/storage/database");
        const task = await taskManager.getTaskById(taskId);
        if (task) {
          taskContext = `\n【当前任务】\n任务标题：${task.title}\n任务描述：${task.description}\n任务优先级：${task.priority}\n任务状态：${task.status}\n`;
        }
      } catch (error) {
        console.error("Error getting task:", error);
      }
    }

    // 初始化 LLM 客户端（通过 AI 能力中台获取配置）
    const llmClient = createLLMClient();

    // 构建消息历史
    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [];

    // 添加系统提示词
    let systemPrompt = "";

    // 基础角色信息
    systemPrompt += `你叫${agent.name}，是公司的${agent.role}。\n`;
    if (agent.department) {
      systemPrompt += `部门：${agent.department}。\n`;
    }
    if (agent.description) {
      systemPrompt += `职责：${agent.description}\n`;
    }

    // 添加任务上下文
    if (taskContext) {
      systemPrompt += taskContext;
    }

    // 如果智能体有自定义系统提示词
    if (agent.systemPrompt) {
      systemPrompt += `\n${agent.systemPrompt}`;
    }

    // 添加能力标签
    if (agent.capabilities && Array.isArray(agent.capabilities)) {
      const capabilities = agent.capabilities.join("、");
      systemPrompt += `\n你的核心能力包括：${capabilities}。`;
    }

    // 添加联网搜索能力
    systemPrompt += `\n\n【联网搜索能力】\n`;
    systemPrompt += `你拥有联网搜索的能力。当用户询问最新的信息、实时数据、或者超出你训练数据范围的内容时，你可以使用联网搜索。\n`;
    systemPrompt += `如果需要联网搜索，请在回复的开头使用特殊格式：[SEARCH: 搜索关键词]\n`;
    systemPrompt += `系统会自动为你执行搜索，并将搜索结果提供给你。\n`;

    // 添加重要指令，避免幻觉
    systemPrompt += `\n【重要指令】\n`;
    systemPrompt += `1. 回答时请基于你角色、职责和任务信息进行回答。\n`;
    systemPrompt += `2. 如果问题超出了你的职责范围或知识范围，请明确说明，不要猜测或编造信息。\n`;
    systemPrompt += `3. 对于任务相关问题，请围绕任务的具体内容和要求进行回答。\n`;
    systemPrompt += `4. 回答要专业、准确、有针对性，避免空泛的回答。\n`;
    systemPrompt += `5. 如果遇到错误或无法处理的情况，请明确说明具体的错误原因，而不是模糊地道歉。\n`;
    systemPrompt += `6. 使用联网搜索获取最新信息时，基于搜索结果给出准确的答案。\n`;

    // Prompt 注入防护：检测并隔离用户输入
    const protector = getPromptInjectionProtector();
    const protectionResult = await protector.protect({
      systemPrompt,
      userPrompt: message,
    });

    if (protectionResult.shouldBlock) {
      return new Response(
        JSON.stringify({
          error: "输入包含潜在的安全风险",
          reason: protectionResult.inputCheck.reason,
          suggestions: protectionResult.inputCheck.suggestions,
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    messages.push({ role: "system", content: protectionResult.protectedPrompt.systemPrompt });

    // 添加知识库上下文（如果有）
    if (agent.knowledgeBaseId) {
      try {
        const knowledgeBase = await knowledgeBaseManager.getKnowledgeBaseById(
          agent.knowledgeBaseId
        );
        if (knowledgeBase && knowledgeBase.type === "individual") {
          messages.push({
            role: "system",
            content: `\n你拥有专属知识库，可以参考其中的专业知识来回答问题。`,
          });
        }
      } catch (error) {
        console.error("Error getting knowledge base:", error);
      }
    }

    // 添加通用知识库提示
    try {
      const commonKnowledgeBase = await knowledgeBaseManager.getCommonKnowledgeBase();
      if (commonKnowledgeBase && commonKnowledgeBase.documentCount > 0) {
        messages.push({
          role: "system",
          content: `\n你可以参考公司通用知识库中的信息。`,
        });
      }
    } catch (error) {
      console.error("Error getting common knowledge base:", error);
    }

    // 添加对话历史
    if (conversationHistory && Array.isArray(conversationHistory)) {
      for (const msg of conversationHistory) {
        if (msg.role === "user" || msg.role === "assistant") {
          messages.push({
            role: msg.role,
            content: msg.content,
          });
        }
      }
    }

    // 添加当前用户消息
    messages.push({ role: "user", content: message });

    // 知识库检索：使用 RAG 引擎进行向量检索
    let knowledgeContext = "";
    let knowledgeSources: any[] = [];
    try {
      const knowledgeBaseIds: string[] = [];

      if (agent.knowledgeBaseId) {
        knowledgeBaseIds.push(agent.knowledgeBaseId);
      }

      try {
        const commonKB = await knowledgeBaseManager.getCommonKnowledgeBase();
        if (commonKB && commonKB.documentCount > 0) {
          knowledgeBaseIds.push("common");
        }
      } catch (e) {
        // ignore
      }

      if (knowledgeBaseIds.length > 0) {
        const result = await ragService.formatContextForChat(
          message,
          knowledgeBaseIds,
          { topK: 5, minScore: 0.3, hybridSearch: true, rerank: true }
        );

        knowledgeContext = result.context;
        knowledgeSources = result.sources;

        if (knowledgeContext) {
          messages.splice(messages.length - 1, 0, {
            role: "system",
            content: knowledgeContext,
          });
        }
      }
    } catch (kbError) {
      console.error("[Chat] Knowledge base search failed:", kbError);
    }

    // Token 管理：上下文窗口控制
    const tokenManager = new TokenManager({
      maxTokens: 8192,
      systemReserveTokens: 1024,
      responseReserveTokens: 1024,
      strategy: "sliding_window",
    });

    const fitResult = tokenManager.fitContextWindow(messages, systemPrompt);
    if (fitResult.truncated) {
      console.log(`[Chat] Context truncated: removed ${fitResult.removedCount} messages, ${fitResult.totalTokens} tokens remaining`);
    }

    // 创建流式响应
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 先发送引用溯源信息
          if (knowledgeSources.length > 0) {
            controller.enqueue(`data: ${JSON.stringify({
              type: "citations",
              data: knowledgeSources.map((s, idx) => ({
                index: idx + 1,
                documentName: s.chunk?.metadata?.documentName || "未知来源",
                knowledgeBaseId: s.chunk?.metadata?.knowledgeBaseId || "common",
                score: s.score,
                content: s.chunk?.content?.substring(0, 200) || "",
              })),
            })}\n\n`);
          }

          // 使用新的 LLM 客户端进行流式对话
          const searchKeywords: string[] = [];
          let fullResponse = "";

          for await (const chunk of llmClient.chatStream(messages)) {
            if (chunk.done) break;

            const content = chunk.content;
            fullResponse += content;

            // 检测是否需要搜索
            const searchMatch = fullResponse.match(/\[SEARCH:\s*(.*?)\]/);
            if (searchMatch && searchMatch[1]) {
              const keyword = searchMatch[1].trim();
              if (!searchKeywords.includes(keyword)) {
                searchKeywords.push(keyword);
              }
            }

            // 发送SSE格式的数据
            controller.enqueue(`data: ${JSON.stringify({ content })}\n\n`);
          }

          // 如果检测到需要搜索
          if (searchKeywords.length > 0) {
            for (const keyword of searchKeywords) {
              try {
                controller.enqueue(`data: ${JSON.stringify({ type: "info", content: `\n\n🔍 正在搜索: ${keyword}...\n` })}\n\n`);

                // 使用内置搜索功能
                const searchResult = await performSearch(keyword);

                if (searchResult) {
                  controller.enqueue(`data: ${JSON.stringify({ content: searchResult })}\n\n`);

                  // 将搜索结果添加到消息历史中
                  messages.push({ role: "assistant", content: fullResponse });
                  messages.push({ role: "system", content: searchResult });
                  messages.push({ role: "user", content: `请基于以上搜索结果回答问题：${message}` });

                  // 重新生成回复
                  fullResponse = "";
                  for await (const chunk of llmClient.chatStream(messages.slice(-10))) {
                    if (chunk.done) break;
                    const content = chunk.content;
                    fullResponse += content;
                    controller.enqueue(`data: ${JSON.stringify({ content })}\n\n`);
                  }
                } else {
                  controller.enqueue(`data: ${JSON.stringify({ type: "info", content: `\n\n⚠️ 未找到相关搜索结果\n` })}\n\n`);
                }
              } catch (searchError) {
                console.error("Search error:", searchError);
                controller.enqueue(`data: ${JSON.stringify({ type: "error", content: `\n\n❌ 搜索失败: ${searchError instanceof Error ? searchError.message : '未知错误'}\n` })}\n\n`);
              }
            }
          }

          // 发送结束标记
          controller.enqueue("data: [DONE]\n\n");

          // 保存对话记录和任务成果
          try {
            await conversationManager.createConversation({
              agentId,
              taskId: taskId || null,
              userMessage: message,
              agentResponse: fullResponse,
              modelUsed: llmClient.getModel(),
            });

            // 如果有任务ID，将对话保存为任务成果并进行智能分类
            if (taskId && agent) {
              const deliverable = await taskDeliverableManager.createTaskDeliverable({
                taskId,
                agentId,
                title: `对话记录 - ${new Date().toLocaleString()}`,
                type: "conversation",
                content: `用户：${message}\n\n${agent.name}：${fullResponse}`,
                status: "approved",
                version: 1,
              });

              // 智能分类并保存到知识库
              try {
                const classifyResponse = await fetch(`${getAppBaseUrl()}/api/classify-deliverable`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    title: deliverable.title,
                    content: deliverable.content,
                    type: deliverable.type
                  }),
                });

                if (classifyResponse.ok) {
                  const classifyResult = await classifyResponse.json();

                  if (agent.knowledgeBaseId) {
                    await knowledgeBaseManager.updateDocumentCount(agent.knowledgeBaseId, 1);

                    await taskDeliverableManager.updateTaskDeliverable(deliverable.id, {
                      metadata: {
                        classification: classifyResult.data,
                        savedToKnowledgeBase: true,
                        knowledgeBaseId: agent.knowledgeBaseId,
                        savedAt: new Date().toISOString()
                      }
                    });
                  }
                }
              } catch (classifyError) {
                console.error("Classification error (non-blocking):", classifyError);
              }
            }
          } catch (saveError) {
            console.error("Error saving conversation or deliverable:", saveError);
          }

        } catch (error) {
          console.error("Streaming error:", error);
          const errorMessage = error instanceof Error ? error.message : "生成回复时发生未知错误";
          controller.enqueue(`data: ${JSON.stringify({ type: "error", content: `\n\n❌ 错误: ${errorMessage}\n` })}\n\n`);
        } finally {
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
    console.error("Chat error:", error);
    // 业务校验错误（无效 JSON、缺参、资源不存在等）必须保留原状态码。
    // 此前一律返回 500，导致客户端无法区分"我传错了"和"服务端炸了"，
    // 也让网关/监控把用户输入错误当成服务端故障来告警。
    const status = error instanceof AppError ? error.statusCode : 500;
    const errorMessage = error instanceof Error ? error.message : "服务器内部错误";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status, headers: { "Content-Type": "application/json" } }
    );
  }
});

/**
 * 内置搜索功能 - 替代 Coze SDK 的 SearchClient
 */
async function performSearch(query: string): Promise<string | null> {
  try {
    // 使用 DuckDuckGo 搜索 API（免费，无需 API Key）
    const response = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ZAEP/1.0)",
        },
      }
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    if (!data.RelatedTopics || data.RelatedTopics.length === 0) {
      return null;
    }

    let searchContext = `\n\n【搜索结果 - ${query}】\n`;

    // 提取相关主题
    const items = data.RelatedTopics.slice(0, 3).filter((item: any) => item.Text);

    if (items.length === 0) {
      return null;
    }

    items.forEach((item: any, index: number) => {
      searchContext += `${index + 1}. ${item.Text}\n`;
      if (item.FirstURL) {
        searchContext += `   链接: ${item.FirstURL}\n`;
      }
      searchContext += `\n`;
    });

    // 如果有摘要
    if (data.AbstractText) {
      searchContext += `【摘要】\n${data.AbstractText}\n`;
    }

    return searchContext;
  } catch (error) {
    console.error("Search API error:", error);
    return null;
  }
}
