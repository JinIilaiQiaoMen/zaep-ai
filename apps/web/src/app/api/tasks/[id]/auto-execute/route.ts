import { NextRequest, NextResponse } from "next/server";
import { taskManager, agentManager, knowledgeBaseManager } from "@/storage/database";
import { LLMClient, Config, HeaderUtils, SearchClient, KnowledgeClient, DataSourceType } from "@/lib/coze-compat";
import { taskControl, TaskCancelledError } from "@/lib/task-control";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

const TASK_TIMEOUT_MS = 30 * 60 * 1000;

async function updateTaskProgress(taskId: string, progress: number, message?: string) {
  try {
    const task = await taskManager.getTaskById(taskId);
    if (!task) return;
    
    const existingMetadata = (task.metadata as Record<string, unknown>) || {};
    await taskManager.updateTask(taskId, {
      metadata: {
        ...existingMetadata,
        progress,
        progressMessage: message,
        lastProgressUpdate: new Date().toISOString(),
      },
    });
  } catch (e) {
    console.error(`[Task Auto-Execute] 更新进度失败:`, e);
  }
}

async function executeTaskInBackground(
  taskId: string,
  customHeaders: Record<string, string>,
  baseUrl: string
) {
  try {
    console.log(`[Task Auto-Execute] 后台执行任务开始: ${taskId}`);

    const task = await taskManager.getTaskById(taskId);
    if (!task) {
      console.error(`[Task Auto-Execute] 任务不存在: ${taskId}`);
      return;
    }

    await taskControl.throwIfCancelledDistributed(taskId);

    const config = new Config();
    const llmClient = new LLMClient(config);
    const searchClient = new SearchClient(config, customHeaders);
    const knowledgeClient = new KnowledgeClient(config);

    await updateTaskProgress(taskId, 5, "正在初始化智能体团队...");

    let agents = await agentManager.getAgents({
      filters: { isActive: true }
    });
    
    if (agents.length === 0) {
      console.log(`[Task Auto-Execute] 没有智能体，开始生成团队`);
      await updateTaskProgress(taskId, 10, "正在生成智能体团队...");

      const teamGenResponse = await fetch(
        new URL(`/api/tasks/${taskId}/generate-agents`, baseUrl),
        {
          method: "POST",
        }
      );

      if (!teamGenResponse.ok) {
        throw new Error("生成智能体团队失败");
      }

      const assignedTask = await taskManager.getTaskById(taskId);
      if (!assignedTask?.assignedAgentId) {
        throw new Error("未分配负责人智能体");
      }

      agents = await agentManager.getAgents({
        filters: { isActive: true }
      });

      console.log(`[Task Auto-Execute] 智能体团队生成完成，共 ${agents.length} 个智能体`);
    }

    const leaderAgent = agents.find(a => a.id === task.assignedAgentId) || agents[0];
    if (!leaderAgent) {
      throw new Error("没有找到负责人智能体");
    }

    const specialistAgents = agents.filter(a => a.id !== leaderAgent.id);
    console.log(`[Task Auto-Execute] 负责人: ${leaderAgent.name}, 专业智能体: ${specialistAgents.length}个`);

    await taskControl.throwIfCancelledDistributed(taskId);

    await updateTaskProgress(taskId, 15, "负责人智能体正在分析任务...");

    const analysisPrompt = `作为任务负责人，请分析以下任务并拆解为可执行的子任务：

任务标题：${task.title}
任务描述：${task.description}
任务优先级：${task.priority}

请输出：
1. 任务核心目标
2. 关键需求（3-5条）
3. 子任务拆解（每个子任务包含：任务名称、执行智能体角色、具体要求、预期成果）
4. 工作流程（步骤说明）

可用专业智能体：
${specialistAgents.map(a => `- ${a.name}（${a.role}）：${a.description || ''}`).join('\n')}

请以结构化的格式输出，便于后续执行。`;

    const analysisMessages = [
      { role: "system" as const, content: leaderAgent.systemPrompt || `你是${leaderAgent.name}，${leaderAgent.role}。` },
      { role: "user" as const, content: analysisPrompt }
    ];

    let taskAnalysis = "";
    try {
      const analysisStream = llmClient.stream(analysisMessages, { temperature: 0.7 }, undefined, customHeaders);
      for await (const chunk of analysisStream) {
        if (chunk.content) {
          taskAnalysis += chunk.content.toString();
        }
      }
      console.log(`[Task Auto-Execute] 任务分析完成，内容长度: ${taskAnalysis.length}`);
      await updateTaskProgress(taskId, 30, "任务分析完成，专业智能体开始执行子任务...");
    } catch (error) {
      console.error(`[Task Auto-Execute] 任务分析失败:`, error);
      throw new Error(`任务分析失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }

    const executionResults = [];
    const totalSpecialists = specialistAgents.length;
    
    for (let i = 0; i < specialistAgents.length; i++) {
      const specialist = specialistAgents[i];
      await taskControl.throwIfCancelledDistributed(taskId);
      console.log(`[Task Auto-Execute] 执行智能体: ${specialist.name} (${specialist.role})`);
      
      const baseProgress = 30 + Math.floor((i / totalSpecialists) * 50);
      await updateTaskProgress(taskId, baseProgress, `${specialist.name}正在执行任务...`);

      const executionPrompt = `${taskAnalysis}

作为${specialist.name}（${specialist.role}），请根据你的专业能力完成相关子任务。

你的职责：${specialist.description || ''}
你的能力：${(specialist.capabilities as string[] | undefined)?.join('、') || ''}

请执行以下操作：
1. 分析你需要完成的子任务
2. 通过联网搜索获取相关知识和最新信息
3. 生成具体的执行方案或代码
4. 将重要的知识点和参考资料添加到你的知识库
5. 输出你的成果（代码、文档、方案等）

请详细输出你的工作过程和最终成果。`;

      const specialistMessages = [
        { role: "system" as const, content: specialist.systemPrompt || `你是${specialist.name}，${specialist.role}。` },
        { role: "user" as const, content: executionPrompt }
      ];

      let result = "";
      try {
        const specialistStream = llmClient.stream(specialistMessages, { temperature: 0.7 }, undefined, customHeaders);
        for await (const chunk of specialistStream) {
          if (chunk.content) {
            result += chunk.content.toString();
          }
        }
      } catch (error) {
        console.error(`[Task Auto-Execute] 智能体 ${specialist.name} 执行失败:`, error);
        result = `执行失败: ${error instanceof Error ? error.message : '未知错误'}`;
      }

      console.log(`[Task Auto-Execute] ${specialist.name} 执行完成，内容长度: ${result.length}`);

      const searchKeywords = extractSearchKeywords(result);

      const knowledgeItems = [];
      if (specialist.knowledgeBaseId) {
        console.log(`[Task Auto-Execute] ${specialist.name} 开始自主学习`);
        
        for (const keyword of searchKeywords.slice(0, 3)) {
          try {
            const searchResult = await searchClient.webSearch(keyword, 3, false);
            
            if (searchResult.web_items && searchResult.web_items.length > 0) {
              const knowledgeContent = searchResult.web_items.map(item => 
                `标题：${item.title}\n来源：${item.site_name}\n摘要：${item.snippet}\n链接：${item.url || ''}`
              ).join('\n\n');

              const document = {
                source: DataSourceType.TEXT,
                raw_data: knowledgeContent,
              };

              const tableName = `kb_${specialist.knowledgeBaseId}`;
              await knowledgeClient.addDocuments([document], tableName);

              knowledgeItems.push({
                keyword,
                itemCount: searchResult.web_items.length
              });
            }
          } catch (error) {
            console.error(`[Task Auto-Execute] 自主学习失败 (${keyword}):`, error);
          }
        }

        console.log(`[Task Auto-Execute] ${specialist.name} 学习了 ${knowledgeItems.length} 个知识点`);

        await knowledgeBaseManager.updateDocumentCount(specialist.knowledgeBaseId, knowledgeItems.length);
      }

      executionResults.push({
        agentId: specialist.id,
        agentName: specialist.name,
        agentRole: specialist.role,
        result,
        knowledgeLearned: knowledgeItems
      });
    }

    await taskControl.throwIfCancelledDistributed(taskId);

    await updateTaskProgress(taskId, 80, "负责人智能体正在汇总成果...");
    console.log(`[Task Auto-Execute] 步骤 4: 汇总成果`);
    
    const summaryPrompt = `作为任务负责人，请汇总以下专业智能体的执行结果，整合成最终的可交付成果：

原始任务：
标题：${task.title}
描述：${task.description}

任务分析：
${taskAnalysis}

专业智能体执行结果：
${executionResults.map(r => `
【${r.agentName}（${r.agentRole}）】
${r.result}

学习知识点：
${r.knowledgeLearned.map(k => `- ${k.keyword}（${k.itemCount}条）`).join('\n')}
`).join('\n')}

请整合所有成果，输出：
1. 整体完成情况
2. 关键成果总结
3. 可交付物清单
4. 后续建议

请以专业、清晰的方式输出最终交付报告。`;

    const summaryMessages = [
      { role: "system" as const, content: leaderAgent.systemPrompt || `你是${leaderAgent.name}，${leaderAgent.role}。` },
      { role: "user" as const, content: summaryPrompt }
    ];

    let finalSummary = "";
    try {
      const summaryStream = llmClient.stream(summaryMessages, { temperature: 0.7 }, undefined, customHeaders);
      for await (const chunk of summaryStream) {
        if (chunk.content) {
          finalSummary += chunk.content.toString();
        }
      }
      console.log(`[Task Auto-Execute] 成果汇总完成`);
    } catch (error) {
      console.error(`[Task Auto-Execute] 成果汇总失败:`, error);
      finalSummary = `汇总失败: ${error instanceof Error ? error.message : '未知错误'}`;
    }

    await updateTaskProgress(taskId, 90, "正在保存任务成果...");
    console.log(`[Task Auto-Execute] 保存任务成果`);
    
    const { taskDeliverableManager } = await import("@/storage/database");
    await taskDeliverableManager.createTaskDeliverable({
      taskId,
      agentId: leaderAgent.id,
      title: `任务执行报告 - ${new Date().toLocaleString()}`,
      type: "report",
      content: `# 任务执行报告\n\n## 任务概述\n\n${task.title}\n\n${task.description}\n\n## 任务分析\n\n${taskAnalysis}\n\n## 执行过程\n\n${executionResults.map(r => `### ${r.agentName}（${r.agentRole}）\n\n${r.result}\n\n**学习知识点**：${r.knowledgeLearned.map(k => k.keyword).join('、')}\n`).join('\n')}\n\n## 最终成果\n\n${finalSummary}\n\n## 执行时间\n\n${new Date().toLocaleString()}`,
      status: "approved",
      version: 1,
    });

    await updateTaskProgress(taskId, 100, "任务执行完成");
    await taskManager.updateTask(taskId, {
      status: "completed",
      completedAt: new Date(),
    });

    console.log(`[Task Auto-Execute] 任务执行完成: ${taskId}`);
    await taskControl.clearDistributed(taskId);
  } catch (error: any) {
    // 暂停导致的主动终止：保留 paused 状态，不覆盖为 failed
    if (error instanceof TaskCancelledError || error?.name === "TaskCancelledError") {
      console.log(`[Task Auto-Execute] 任务被暂停，终止执行: ${taskId}`);
      try {
        const current = await taskManager.getTaskById(taskId);
        const currentMetadata = (current?.metadata as Record<string, unknown>) || {};
        await taskManager.updateTask(taskId, {
          status: "paused",
          metadata: {
            ...currentMetadata,
            progressMessage: "任务已暂停",
            pausedAt: currentMetadata.pausedAt || new Date().toISOString(),
          },
        });
      } catch (updateError) {
        console.error("[Task Auto-Execute] 更新暂停状态失败:", updateError);
      }
      await taskControl.clearDistributed(taskId);
      return;
    }

    console.error("[Task Auto-Execute] 后台执行错误:", error);

    try {
      await taskManager.updateTask(taskId, {
        status: "failed",
        metadata: {
          error: error.message || "未知错误",
          errorStack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
          failedAt: new Date().toISOString(),
        },
      });
    } catch (updateError) {
      console.error("[Task Auto-Execute] 更新任务失败状态失败:", updateError);
    }
    await taskControl.clearDistributed(taskId);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params;

  try {
    console.log(`[Task Auto-Execute] 收到执行请求: ${taskId}`);

    const task = await taskManager.getTaskById(taskId);
    if (!task) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    if (task.status === "in_progress") {
      const existingMetadata = (task.metadata as Record<string, unknown>) || {};
      const lastUpdate = existingMetadata.lastProgressUpdate || task.updatedAt;
      const lastUpdateTime = new Date(lastUpdate as string).getTime();
      const now = Date.now();
      
      if (now - lastUpdateTime < TASK_TIMEOUT_MS) {
        return NextResponse.json({
          success: false,
          message: "任务正在执行中，请稍候",
          data: {
            taskId,
            status: task.status,
            progress: (existingMetadata.progress as number) || 0,
            progressMessage: (existingMetadata.progressMessage as string) || "执行中...",
          }
        }, { status: 409 });
      } else {
        console.log(`[Task Auto-Execute] 任务超时，重新执行: ${taskId}`);
      }
    }

    // 重新执行前清除上一次的暂停信号，避免新流程立即被中断
    await taskControl.clearDistributed(taskId);

    await taskManager.updateTask(taskId, {
      status: "in_progress",
      metadata: {
        ...((task.metadata as Record<string, unknown>) || {}),
        progress: 0,
        progressMessage: "任务开始执行...",
        lastProgressUpdate: new Date().toISOString(),
        startedAt: new Date().toISOString(),
      },
    });

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const baseUrl = request.url;

    setImmediate(() => {
      executeTaskInBackground(taskId, customHeaders, baseUrl).catch(err => {
        console.error("[Task Auto-Execute] 后台任务未捕获异常:", err);
      });
    });

    return NextResponse.json({
      success: true,
      message: "任务已开始执行，请稍后查看结果",
      data: {
        taskId,
        status: "in_progress",
        progress: 0,
        progressMessage: "任务开始执行...",
        startedAt: new Date().toISOString(),
      }
    });

  } catch (error: any) {
    console.error("[Task Auto-Execute] Error:", error);
    
    try {
      await taskManager.updateTask(taskId, {
        status: "failed",
        metadata: { error: error.message },
      });
    } catch (updateError) {
      console.error("[Task Auto-Execute] Failed to update task status:", updateError);
    }

    return NextResponse.json(
      {
        error: "启动任务失败",
        details: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}

function extractSearchKeywords(text: string): string[] {
  const keywords: string[] = [];
  
  const quoteMatches = text.match(/["「『]([^"」』]+)["」』]/g);
  if (quoteMatches) {
    keywords.push(...quoteMatches.map(m => m.replace(/["「『」』]/g, '')));
  }
  
  const bracketMatches = text.match(/【([^】]+)】/g);
  if (bracketMatches) {
    keywords.push(...bracketMatches.map(m => m.replace(/[【】]/g, '')));
  }
  
  const techKeywords = text.match(/[A-Z]{2,}(?:[A-Z][a-z]*)?/g) || [];
  keywords.push(...techKeywords);
  
  return [...new Set(keywords)].slice(0, 10);
}
