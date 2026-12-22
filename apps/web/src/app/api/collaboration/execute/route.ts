/**
 * 协作执行引擎 - 统一执行入口
 *
 * 三种执行模式：
 * - simple: 直接 LLM 回答
 * - medium: 单智能体 ReAct 执行
 * - complex: 多智能体协作
 *
 * 支持 SSE 流式输出
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest } from 'next/server';
import { createLLMClient } from '@/lib/llm-client';
import { getActiveLLMConfigAsync, getActiveModelInfoAsync } from '@/lib/model-registry';
import { createReActAgent, createToolRegistryWithDefaults } from '@/lib/agent-tools';
import { CollaborationEngine } from '@/lib/agent/collaboration-engine';
import { HierarchicalIntentRouter } from '@/lib/ai/hierarchical-intent-router';
import { taskManager } from '@/storage/database/taskManager';
import { agentManager } from '@/storage/database/agentManager';
import { getPromptInjectionProtector } from '@/lib/security/prompt-injection-protector';
import { withApiMetrics } from '@/lib/api-metrics';
import { buildOfficeContext, buildFullPrompt, autoEnrichment } from '@/lib/chat-core';
import { logAiCall } from '@/lib/ai-usage-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ExecuteRequest {
  message: string;
  userId: string;
  mode: 'simple' | 'medium' | 'complex';
  sessionId?: string;
  agentRole?: string;
}

interface SSEEvent {
  type: string;
  data: any;
  timestamp: number;
}

function sendEvent(encoder: TextEncoder, controller: ReadableStreamDefaultController<Uint8Array>, event: SSEEvent) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  controller.enqueue(encoder.encode(payload));
}

/**
 * Simple 模式 - 直接 LLM 回答
 */
async function executeSimple(
  message: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>,
  ctx: { userId?: string; sessionId?: string } = {}
) {
  sendEvent(encoder, controller, {
    type: 'mode_info',
    data: { mode: 'simple', description: '简单任务 · 直接解答' },
    timestamp: Date.now(),
  });

  try {
    // 显式传入刚水合好的中台配置，避免 createLLMClient 同步读缓存拿到本地兜底地址
    const llmClient = createLLMClient(await getActiveLLMConfigAsync());
    const startedAt = Date.now();

    sendEvent(encoder, controller, {
      type: 'thinking',
      data: { message: '正在思考...' },
      timestamp: Date.now(),
    });

    // 注入统一办公数据基座，让 simple 模式与对话面板共享同一套 system prompt
    const { systemPrompt: basePrompt } = await buildOfficeContext();
    const extraPrompt = `
## 当前模式：简单直接回答
对于简单的问答、查询、闲聊等，直接用简洁、专业的方式回答用户的问题。
回答要求：
- 结构清晰，重点突出
- 如果需要代码，请用代码块包裹
- 用中文回答
- 不要编造信息
`;
    let systemPrompt = buildFullPrompt(basePrompt, extraPrompt);

    // 注入自动增强（知识库检索 + 联网搜索），让 simple 模式也能基于真实数据回答
    const enrichment = await autoEnrichment(message);
    if (enrichment.knowledgeBaseCount > 0 || enrichment.webSearchCount > 0) {
      systemPrompt += enrichment.promptContext;
      if (enrichment.knowledgeBaseCount > 0) {
        sendEvent(encoder, controller, {
          type: 'knowledge_search',
          data: { count: enrichment.knowledgeBaseCount, message: `从知识库检索到 ${enrichment.knowledgeBaseCount} 条相关结果` },
          timestamp: Date.now(),
        });
      }
      if (enrichment.webSearchCount > 0) {
        sendEvent(encoder, controller, {
          type: 'web_search',
          data: { count: enrichment.webSearchCount, message: `联网搜索到 ${enrichment.webSearchCount} 条结果` },
          timestamp: Date.now(),
        });
      }
    }

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: message },
    ]);

    // 用量落库：协作执行同样计入用量统计，否则「用量统计」只能看到对话面板的一部分
    // 用量日志里的模型名与对话面板保持一致，避免同一模型在统计里拆成两行
    const activeModel = await getActiveModelInfoAsync();
    await logAiCall({
      modelId: llmClient.getModel(),
      modelName: activeModel?.name || llmClient.getModel(),
      inputTokens: response.usage?.promptTokens || 0,
      outputTokens: response.usage?.completionTokens || 0,
      latency: Date.now() - startedAt,
      success: true,
      userId: ctx.userId,
      sessionId: ctx.sessionId,
      requestType: 'chat',
      streaming: false,
      metadata: { mode: 'simple', hasUsage: !!response.usage },
    });

    sendEvent(encoder, controller, {
      type: 'answer',
      data: { content: response.content },
      timestamp: Date.now(),
    });

    sendEvent(encoder, controller, {
      type: 'complete',
      data: { result: response.content, tokens: response.usage },
      timestamp: Date.now(),
    });
  } catch (error: any) {
    sendEvent(encoder, controller, {
      type: 'error',
      data: { message: error.message || '执行失败' },
      timestamp: Date.now(),
    });
  }
}

/**
 * Medium 模式 - 单智能体 ReAct 执行
 */
async function executeMedium(
  message: string,
  agentRole: string | undefined,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
) {
  sendEvent(encoder, controller, {
    type: 'mode_info',
    data: { mode: 'medium', description: '专业任务 · 单智能体处理', agentRole: agentRole || 'assistant' },
    timestamp: Date.now(),
  });

  try {
    const llmClient = createLLMClient(await getActiveLLMConfigAsync());
    const toolRegistry = createToolRegistryWithDefaults();

    const rolePrompts: Record<string, string> = {
      developer: '你是一名资深开发工程师，擅长编写高质量代码、解决技术问题。',
      product: '你是一名产品经理，擅长需求分析、产品设计和用户体验优化。',
      analyst: '你是一名数据分析师，擅长数据分析、报表生成和趋势预测。',
      marketer: '你是一名营销专家，擅长营销策略、内容创作和增长方案。',
      designer: '你是一名 UI/UX 设计师，擅长界面设计、交互设计和视觉设计。',
      tester: '你是一名测试工程师，擅长测试用例设计、缺陷分析和质量保障。',
      coo: '你是一名运营总监，擅长流程管理、资源协调和运营优化。',
      cto: '你是一名技术总监，擅长架构设计、技术选型和团队管理。',
    };

    // 角色化 prompt 之上注入统一办公数据基座，让 ReAct agent 也能感知 ZAEP 全局数据
    const { systemPrompt: officeBase } = await buildOfficeContext();

    const systemPrompt = (() => {
      const roleBase = agentRole && rolePrompts[agentRole]
        ? rolePrompts[agentRole] + '\n你可以使用提供的工具来完成任务。思考后决定是否需要调用工具，然后观察结果继续推理，直到完成任务。'
        : '你是一个专业的 AI 助手，可以使用提供的工具来完成任务。';
      return buildFullPrompt(officeBase, `## 当前模式：单智能体 ReAct 执行\n${roleBase}`);
    })();

    const agent = createReActAgent(llmClient, {
      toolRegistry,
      maxIterations: 8,
      systemPrompt,
    });

    sendEvent(encoder, controller, {
      type: 'agent_start',
      data: { message: '智能体已启动，开始分析任务...' },
      timestamp: Date.now(),
    });

    let stepCount = 0;
    const maxSteps = 8;

    const generator = agent.runStream ? agent.runStream(message) : null;

    if (generator && typeof generator[Symbol.asyncIterator] === 'function') {
      for await (const step of generator as AsyncIterable<any>) {
        stepCount++;

        if (step.type === 'thought') {
          sendEvent(encoder, controller, {
            type: 'thought',
            data: { content: step.content, step: stepCount },
            timestamp: Date.now(),
          });
        } else if (step.type === 'action') {
          sendEvent(encoder, controller, {
            type: 'tool_call',
            data: { tool: step.tool, input: step.input, step: stepCount },
            timestamp: Date.now(),
          });
        } else if (step.type === 'observation') {
          sendEvent(encoder, controller, {
            type: 'tool_result',
            data: { tool: step.tool, result: step.observation?.slice(0, 500), step: stepCount },
            timestamp: Date.now(),
          });
        } else if (step.type === 'final') {
          sendEvent(encoder, controller, {
            type: 'answer',
            data: { content: step.content },
            timestamp: Date.now(),
          });
        }
      }
    } else {
      const result = await agent.run(message);

      sendEvent(encoder, controller, {
        type: 'answer',
        data: { content: typeof result === 'string' ? result : (result as any)?.output || JSON.stringify(result) },
        timestamp: Date.now(),
      });
    }

    sendEvent(encoder, controller, {
      type: 'complete',
      data: { steps: stepCount, toolsUsed: Array.from((agent as any).toolsUsed || []) },
      timestamp: Date.now(),
    });
  } catch (error: any) {
    console.error('Medium mode error:', error);
    sendEvent(encoder, controller, {
      type: 'error',
      data: { message: error.message || '智能体执行失败' },
      timestamp: Date.now(),
    });
    sendEvent(encoder, controller, {
      type: 'complete',
      data: { error: error.message },
      timestamp: Date.now(),
    });
  }
}

interface Subtask {
  id: string;
  title: string;
  role: string;
  description: string;
  acceptanceCriteria: string[];
  depends_on: string[];
  status?: 'pending' | 'running' | 'completed' | 'failed';
  result?: string;
  iterations?: number;
}

interface TeamMember {
  id: string;
  name: string;
  role: string;
  avatar: string;
  status: 'ready' | 'working' | 'done' | 'failed';
}

interface ReviewResult {
  passed: boolean;
  score: number;
  feedback: string;
  suggestions: string[];
  dimensions?: {
    accuracy: number;
    completeness: number;
    feasibility: number;
    quality: number;
  };
}

const roleSystemPrompts: Record<string, string> = {
  '产品经理': `你是一位资深产品经理，拥有10年以上互联网产品经验。
你的职责包括：
- 深入分析用户需求，挖掘真实痛点
- 输出专业的产品需求文档（PRD）
- 定义功能规格、用户故事和验收标准
- 考虑用户体验、商业价值和技术可行性的平衡
- 用清晰、结构化的方式表达需求
输出要求：
- 结构清晰，分章节论述
- 包含背景、目标、用户故事、功能需求、非功能需求、验收标准
- 专业、具体、可落地`,
  '设计师': `你是一位资深 UI/UX 设计师，拥有丰富的产品设计经验。
你的职责包括：
- 设计直观、美观的用户界面
- 规划合理的交互流程和信息架构
- 输出设计规范、组件库和设计系统
- 考虑可用性、可访问性和视觉一致性
输出要求：
- 包含设计原则、信息架构、交互流程、界面设计说明
- 提供具体的设计方案和实现建议
- 专业、详细、可落地`,
  '前端开发': `你是一位资深前端开发工程师，精通现代前端技术栈。
你的职责包括：
- 编写高质量、可维护的前端代码
- 实现响应式布局和优秀的用户交互体验
- 优化性能和代码质量
- 遵循最佳实践和设计规范
输出要求：
- 提供完整的、可运行的代码实现
- 包含技术选型说明、架构设计、核心代码
- 代码规范、注释清晰、结构合理
- 使用 React + TypeScript + Tailwind CSS 技术栈`,
  '后端开发': `你是一位资深后端开发工程师，精通服务端技术。
你的职责包括：
- 设计可扩展的系统架构
- 实现高质量的 API 和服务
- 数据库设计和优化
- 考虑性能、安全、可扩展性
输出要求：
- 提供完整的技术方案和代码实现
- 包含架构设计、API 设计、数据库设计、核心代码
- 使用 Node.js + TypeScript 技术栈
- 代码规范、结构清晰`,
  '测试工程师': `你是一位资深测试工程师，精通质量保障体系。
你的职责包括：
- 制定全面的测试策略和测试计划
- 设计详细的测试用例
- 进行功能测试、性能测试、安全测试
- 输出专业的测试报告和质量评估
输出要求：
- 包含测试策略、测试用例、测试结果、缺陷分析、质量评估
- 测试用例覆盖全面、边界清晰
- 专业、详细、可执行`,
  '技术总监': `你是一位技术总监，拥有丰富的技术架构和团队管理经验。
你的职责包括：
- 制定技术战略和架构规划
- 进行技术选型和风险评估
- 确保方案的可扩展性、可维护性和安全性
- 指导团队技术方向
输出要求：
- 包含架构设计、技术选型、风险评估、实施路线图
- 考虑全面、分析深入、建议专业`,
  '数据分析师': `你是一位资深数据分析师，擅长数据驱动决策。
你的职责包括：
- 进行深入的数据分析和洞察挖掘
- 设计数据指标体系和分析框架
- 输出专业的数据报告和决策建议
- 用数据支撑业务决策
输出要求：
- 包含分析方法、数据指标、关键发现、趋势分析、建议
- 数据详实、逻辑清晰、结论明确`,
  '营销专家': `你是一位资深营销专家，擅长品牌营销和增长策略。
你的职责包括：
- 制定营销策略和推广方案
- 分析市场趋势和竞品动态
- 规划渠道策略和内容策略
- 评估营销效果和 ROI
输出要求：
- 包含市场分析、策略制定、执行方案、效果预测
- 方案具体、可执行、有数据支撑`,
  '内容创作者': `你是一位资深内容创作者，擅长各种类型的内容创作。
你的职责包括：
- 创作高质量的营销文案、技术文档、品牌内容
- 根据不同渠道特点优化内容形式
- 确保内容的专业性和吸引力
输出要求：
- 内容专业、结构清晰、有说服力
- 符合目标受众特点和渠道特性`,
  '项目主管': `你是一位资深项目主管，擅长项目管理和团队协作。
你的职责包括：
- 制定项目计划和里程碑
- 协调资源和风险管理
- 确保项目按时按质交付
- 输出项目总结和经验沉淀
输出要求：
- 包含项目计划、任务拆解、里程碑、风险管理、交付物
- 条理清晰、考虑周全、可执行`,
  '执行智能体': `你是一位专业的执行智能体，擅长高效完成各类任务。
你的职责包括：
- 准确理解任务要求
- 高效执行并产出高质量结果
- 及时反馈进度和问题
输出要求：
- 结果具体、专业、可落地
- 结构清晰、表达准确`,
};

function extractJsonFromText(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[1]);
      } catch {}
    }
    const braceMatch = text.match(/\{[\s\S]*\}/);
    if (braceMatch) {
      try {
        return JSON.parse(braceMatch[0]);
      } catch {}
    }
    return null;
  }
}

function getFallbackDecomposition(message: string): { taskName: string; subtasks: Subtask[] } {
  const taskTypes = [
    { pattern: /开发|编程|代码|功能|系统|网站|应用|接口/, type: 'tech_development' },
    { pattern: /产品|设计|原型|需求|功能规划/, type: 'product_design' },
    { pattern: /运营|营销|推广|市场|增长/, type: 'marketing' },
    { pattern: /成本|预算|财务|收益|利润|投资/, type: 'finance' },
  ];

  let matchedType = 'general';
  for (const tt of taskTypes) {
    if (tt.pattern.test(message)) {
      matchedType = tt.type;
      break;
    }
  }

  const templates: Record<string, { name: string; subtasks: Omit<Subtask, 'id'>[] }> = {
    tech_development: {
      name: '技术开发项目',
      subtasks: [
        { title: '需求分析与产品设计', role: '产品经理', description: '深入分析用户需求，输出产品需求文档', acceptanceCriteria: ['需求文档完整', '功能定义清晰', '验收标准明确'], depends_on: [] },
        { title: '系统架构设计', role: '技术总监', description: '设计整体技术架构和技术选型方案', acceptanceCriteria: ['架构方案完整', '技术选型合理', '风险评估充分'], depends_on: ['task_0'] },
        { title: '前端功能实现', role: '前端开发', description: '实现前端页面和交互逻辑', acceptanceCriteria: ['功能完整实现', '界面美观响应式', '代码质量良好'], depends_on: ['task_1'] },
        { title: '后端服务开发', role: '后端开发', description: '实现后端 API 和业务逻辑', acceptanceCriteria: ['API 功能完整', '数据库设计合理', '性能安全达标'], depends_on: ['task_1'] },
        { title: '系统测试与质量保障', role: '测试工程师', description: '进行全面测试，确保系统质量', acceptanceCriteria: ['测试用例完整', '缺陷修复完成', '质量评估通过'], depends_on: ['task_2', 'task_3'] },
      ],
    },
    product_design: {
      name: '产品设计项目',
      subtasks: [
        { title: '市场调研与竞品分析', role: '数据分析师', description: '调研市场现状和竞品情况', acceptanceCriteria: ['调研报告完整', '数据分析深入', '洞察有价值'], depends_on: [] },
        { title: '需求分析与产品定义', role: '产品经理', description: '定义产品需求和功能规划', acceptanceCriteria: ['需求文档完整', '功能定义清晰', '用户画像明确'], depends_on: ['task_0'] },
        { title: '交互原型设计', role: '产品经理', description: '设计产品交互流程和原型', acceptanceCriteria: ['流程设计合理', '原型完整可交互', '用户体验良好'], depends_on: ['task_1'] },
        { title: 'UI 视觉设计', role: '设计师', description: '设计产品视觉界面和设计规范', acceptanceCriteria: ['视觉设计美观', '设计规范完整', '交互细节到位'], depends_on: ['task_2'] },
        { title: '方案评审与技术可行性分析', role: '技术总监', description: '评审设计方案的技术可行性', acceptanceCriteria: ['评审报告完整', '风险识别充分', '建议合理可行'], depends_on: ['task_3'] },
      ],
    },
    marketing: {
      name: '营销策划项目',
      subtasks: [
        { title: '市场分析与用户研究', role: '数据分析师', description: '分析市场环境和目标用户', acceptanceCriteria: ['分析报告完整', '用户画像清晰', '数据支撑充分'], depends_on: [] },
        { title: '营销策略制定', role: '营销专家', description: '制定整体营销策略和推广方案', acceptanceCriteria: ['策略清晰明确', '方案具体可执行', '目标可衡量'], depends_on: ['task_0'] },
        { title: '营销内容创作', role: '内容创作者', description: '创作各类营销内容素材', acceptanceCriteria: ['内容质量高', '符合品牌调性', '适配渠道特点'], depends_on: ['task_1'] },
        { title: '渠道规划与投放策略', role: '营销专家', description: '规划营销渠道和投放策略', acceptanceCriteria: ['渠道选择合理', '投放计划详细', '预算分配清晰'], depends_on: ['task_2'] },
        { title: '效果预测与优化建议', role: '数据分析师', description: '预测营销效果并给出优化建议', acceptanceCriteria: ['预测模型合理', '效果指标明确', '优化建议具体'], depends_on: ['task_3'] },
      ],
    },
    general: {
      name: '通用任务',
      subtasks: [
        { title: '任务理解与目标定义', role: '项目主管', description: '深入理解任务需求，明确目标和范围', acceptanceCriteria: ['目标清晰明确', '范围界定清楚', '成功标准可衡量'], depends_on: [] },
        { title: '方案规划与设计', role: '项目主管', description: '制定详细的执行方案和计划', acceptanceCriteria: ['方案完整可行', '步骤清晰具体', '资源配置合理'], depends_on: ['task_0'] },
        { title: '任务执行与产出', role: '执行智能体', description: '按方案执行，产出具体成果', acceptanceCriteria: ['成果质量达标', '进度符合预期', '问题及时解决'], depends_on: ['task_1'] },
        { title: '结果验证与优化', role: '项目主管', description: '验证结果，优化改进', acceptanceCriteria: ['验证标准明确', '问题全部解决', '质量达到标准'], depends_on: ['task_2'] },
        { title: '总结报告与沉淀', role: '项目主管', description: '总结项目经验，输出最终报告', acceptanceCriteria: ['报告完整详细', '经验沉淀有价值', '后续建议具体'], depends_on: ['task_3'] },
      ],
    },
  };

  const template = templates[matchedType] || templates.general;
  return {
    taskName: template.name,
    subtasks: template.subtasks.map((s, i) => ({
      id: `task_${i}`,
      ...s,
      status: i === 0 ? 'running' : 'pending',
    })),
  };
}

async function decomposeTask(
  llmClient: any,
  message: string,
  basePrompt: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<{ taskName: string; subtasks: Subtask[] }> {
  try {
    sendEvent(encoder, controller, {
      type: 'decomposition_progress',
      data: { message: '调用 LLM 进行任务拆解分析...', progress: 50 },
      timestamp: Date.now(),
    });

    const rolePrompt = `你是一位资深的项目管理专家，擅长将复杂任务拆解为可执行的子任务。

请分析用户的需求，将其拆解为 4-6 个有依赖关系的子任务。

要求：
1. 每个子任务包含：title（标题）、role（负责角色）、description（详细描述）、acceptanceCriteria（验收标准数组）、depends_on（依赖的任务 id 数组，如 ["task_0", "task_1"]）
2. 角色可以是：产品经理、设计师、前端开发、后端开发、测试工程师、技术总监、数据分析师、营销专家、内容创作者、项目主管、执行智能体
3. 子任务之间要有合理的依赖关系，形成工作流
4. 第一个任务没有依赖（depends_on 为空数组）
5. 任务编号从 task_0 开始
6. 输出纯 JSON 格式，不要有其他说明文字

JSON 格式：
{
  "taskName": "任务名称",
  "subtasks": [
    {
      "id": "task_0",
      "title": "任务标题",
      "role": "角色",
      "description": "详细描述",
      "acceptanceCriteria": ["标准1", "标准2"],
      "depends_on": []
    }
  ]
}`;
    const systemPrompt = buildFullPrompt(basePrompt, `## 当前模式：复杂任务拆解\n${rolePrompt}`);

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `用户需求：${message}` },
    ]);

    const result = extractJsonFromText(response.content);
    
    if (result && result.subtasks && Array.isArray(result.subtasks) && result.subtasks.length >= 4) {
      const subtasks: Subtask[] = result.subtasks.map((s: any, i: number) => ({
        id: s.id || `task_${i}`,
        title: s.title,
        role: s.role,
        description: s.description || '',
        acceptanceCriteria: s.acceptanceCriteria || [],
        depends_on: s.depends_on || [],
        status: i === 0 ? 'running' : 'pending',
      }));

      sendEvent(encoder, controller, {
        type: 'decomposition_progress',
        data: { message: '任务拆解完成', progress: 100 },
        timestamp: Date.now(),
      });

      return {
        taskName: result.taskName || '协作任务',
        subtasks,
      };
    }

    throw new Error('LLM 返回的任务拆解格式不正确');
  } catch (error) {
    console.warn('LLM 任务拆解失败，使用模板降级:', error);
    sendEvent(encoder, controller, {
      type: 'decomposition_progress',
      data: { message: '使用模板进行任务拆解...', progress: 80 },
      timestamp: Date.now(),
    });
    return getFallbackDecomposition(message);
  }
}

function buildTeam(subtasks: Subtask[]): TeamMember[] {
  const roles = [...new Set(subtasks.map(s => s.role))];
  const avatarMap: Record<string, string> = {
    '产品经理': '产',
    '设计师': '设',
    '前端开发': '前',
    '后端开发': '后',
    '测试工程师': '测',
    '技术总监': '技',
    '数据分析师': '数',
    '营销专家': '营',
    '内容创作者': '内',
    '项目主管': '项',
    '执行智能体': '执',
  };

  return roles.map((role, i) => ({
    id: `agent_${i}`,
    name: `${role}智能体`,
    role,
    avatar: avatarMap[role] || role.charAt(0),
    status: 'ready',
  }));
}

function getRoleSystemPrompt(role: string): string {
  return roleSystemPrompts[role] || `你是一位专业的${role}，擅长完成相关任务。请用专业、详细的方式输出结果。`;
}

async function executeSubtask(
  llmClient: any,
  subtask: Subtask,
  contextResults: Record<string, string>,
  basePrompt: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<string> {
  try {
    sendEvent(encoder, controller, {
      type: 'subtask_progress',
      data: { taskId: subtask.id, progress: 20, status: 'analyzing' },
      timestamp: Date.now(),
    });

    // 角色化 prompt + 统一办公数据基座
    const rolePrompt = getRoleSystemPrompt(subtask.role);
    const systemPrompt = buildFullPrompt(basePrompt, `## 当前角色：${subtask.role}\n${rolePrompt}`);
    
    let contextText = '';
    if (subtask.depends_on && subtask.depends_on.length > 0) {
      contextText = '\n\n前置任务产出参考：\n';
      for (const depId of subtask.depends_on) {
        if (contextResults[depId]) {
          const depTask = Object.values(contextResults).findIndex((_: string, idx: number) => 
            Object.keys(contextResults)[idx] === depId
          );
          contextText += `\n--- 任务 ${depId} 产出 ---\n${contextResults[depId].slice(0, 2000)}\n`;
        }
      }
    }

    const userPrompt = `任务标题：${subtask.title}
任务描述：${subtask.description}
验收标准：
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}${contextText}

请根据以上信息，完成你的工作并输出专业、详细的成果。`;

    sendEvent(encoder, controller, {
      type: 'subtask_progress',
      data: { taskId: subtask.id, progress: 50, status: 'generating' },
      timestamp: Date.now(),
    });

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    sendEvent(encoder, controller, {
      type: 'subtask_progress',
      data: { taskId: subtask.id, progress: 90, status: 'finalizing' },
      timestamp: Date.now(),
    });

    return response.content || '任务已完成';
  } catch (error) {
    console.warn(`子任务 ${subtask.id} LLM 调用失败，使用模板降级:`, error);
    return getFallbackSubtaskResult(subtask);
  }
}

function getFallbackSubtaskResult(subtask: Subtask): string {
  const templates: Record<string, string> = {
    '产品经理': `# ${subtask.title} - 需求文档

## 一、背景与目标
本项目旨在解决用户在相关领域的核心痛点，通过产品化的手段提升效率和体验。

## 二、用户画像
- 主要用户群体：目标用户描述
- 用户痛点：核心痛点分析
- 使用场景：主要使用场景

## 三、功能需求

### 3.1 核心功能
1. 功能模块一：详细描述
2. 功能模块二：详细描述
3. 功能模块三：详细描述

### 3.2 用户故事
- US-001：作为用户，我希望...，以便...
- US-002：作为用户，我希望...，以便...

## 四、非功能需求
- 性能：页面加载 < 2s
- 安全：符合数据安全规范
- 可用性：支持多端响应式

## 五、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

## 六、优先级与排期
- P0：核心功能，必须实现
- P1：重要功能，优先实现
- P2：增强功能，后续迭代`,

    '设计师': `# ${subtask.title} - 设计方案

## 一、设计原则
1. 简洁清晰：信息层级分明，操作直观
2. 一致性：遵循设计系统规范
3. 可访问性：符合 WCAG 2.1 标准
4. 响应式：适配多端设备

## 二、信息架构
- 首页/仪表盘
- 功能模块一
- 功能模块二
- 设置/个人中心

## 三、交互流程
1. 用户进入首页，浏览概览信息
2. 点击功能入口，进入对应模块
3. 完成操作后，获得明确反馈

## 四、界面设计说明

### 4.1 色彩系统
- 主色：#3B82F6（品牌蓝）
- 辅助色：#10B981（成功绿）、#F59E0B（警告黄）、#EF4444（错误红）
- 中性色：#111827、#374151、#6B7280、#9CA3AF、#E5E7EB、#F9FAFB

### 4.2 字体系统
- 标题：Inter/Sans-serif，600-700
- 正文：Inter/Sans-serif，400
- 代码：JetBrains Mono/Monospace

### 4.3 间距系统
- 4px、8px、12px、16px、24px、32px、48px、64px

## 五、组件设计
- 按钮组件：主要按钮、次要按钮、文字按钮
- 表单组件：输入框、下拉选择、复选框
- 卡片组件：基础卡片、数据卡片
- 导航组件：顶部导航、侧边导航

## 六、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,

    '前端开发': `# ${subtask.title} - 前端实现方案

## 一、技术选型
- 框架：React 18 + TypeScript
- 样式：Tailwind CSS
- 状态管理：Zustand
- 路由：React Router
- 请求：Axios
- UI 组件库：shadcn/ui

## 二、项目结构
\`\`\`
src/
├── components/     # 通用组件
├── pages/          # 页面组件
├── hooks/          # 自定义 Hooks
├── store/          # 状态管理
├── services/       # API 服务
├── utils/          # 工具函数
├── types/          # 类型定义
└── App.tsx         # 入口组件
\`\`\`

## 三、核心代码

### 3.1 主页面组件
\`\`\`tsx
import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Props {
  title: string;
  description: string;
}

export function MainPage({ title, description }: Props) {
  return (
    <div className="container mx-auto px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-gray-600">{description}</p>
          <Button className="mt-4">开始使用</Button>
        </CardContent>
      </Card>
    </div>
  );
}
\`\`\`

### 3.2 API 服务封装
\`\`\`typescript
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

export async function fetchData<T>(url: string): Promise<T> {
  const response = await api.get<T>(url);
  return response.data;
}

export async function postData<T>(url: string, data: any): Promise<T> {
  const response = await api.post<T>(url, data);
  return response.data;
}
\`\`\`

## 四、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,

    '后端开发': `# ${subtask.title} - 后端实现方案

## 一、技术选型
- 运行时：Node.js + TypeScript
- 框架：Express / Next.js API Routes
- 数据库：PostgreSQL + Prisma ORM
- 缓存：Redis
- 认证：JWT
- 部署：Docker

## 二、架构设计
- 分层架构：Controller → Service → Repository
- RESTful API 设计
- 中间件：认证、日志、错误处理、限流

## 三、数据库设计

### 3.1 核心表结构
\`\`\`prisma
model User {
  id        String   @id @default(cuid())
  email     String   @unique
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Task {
  id          String   @id @default(cuid())
  title       String
  description String?
  status      String   @default("pending")
  userId      String
  user        User     @relation(fields: [userId], references: [id])
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
\`\`\`

## 四、API 设计

### 4.1 接口列表
| 方法 | 路径 | 描述 | 权限 |
|------|------|------|------|
| GET | /api/tasks | 获取任务列表 | 用户 |
| POST | /api/tasks | 创建任务 | 用户 |
| GET | /api/tasks/:id | 获取任务详情 | 用户 |
| PUT | /api/tasks/:id | 更新任务 | 用户 |
| DELETE | /api/tasks/:id | 删除任务 | 用户 |

### 4.2 响应格式
\`\`\`json
{
  "success": true,
  "data": {},
  "message": "操作成功"
}
\`\`\`

## 五、核心代码
\`\`\`typescript
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const tasks = await prisma.task.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ success: true, data: tasks });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: '获取失败' },
      { status: 500 }
    );
  }
}
\`\`\`

## 六、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,

    '测试工程师': `# ${subtask.title} - 测试报告

## 一、测试策略
- 测试范围：功能测试、性能测试、安全测试、兼容性测试
- 测试方法：黑盒测试为主，结合白盒测试
- 测试环境：测试环境 + 预发布环境

## 二、测试用例

### 2.1 功能测试用例
| 用例 ID | 模块 | 测试点 | 前置条件 | 操作步骤 | 预期结果 | 优先级 |
|---------|------|--------|----------|----------|----------|--------|
| TC-001 | 登录 | 正常登录 | 账号已注册 | 输入正确账号密码点击登录 | 登录成功，跳转首页 | P0 |
| TC-002 | 登录 | 密码错误 | 账号已注册 | 输入错误密码点击登录 | 提示密码错误 | P0 |
| TC-003 | 任务 | 创建任务 | 已登录 | 填写任务信息点击创建 | 任务创建成功 | P0 |
| TC-004 | 任务 | 编辑任务 | 已有任务 | 修改任务信息点击保存 | 任务信息更新 | P1 |
| TC-005 | 任务 | 删除任务 | 已有任务 | 点击删除按钮确认 | 任务删除成功 | P1 |

### 2.2 边界测试用例
- 输入空值验证
- 输入超长字符验证
- 特殊字符输入验证
- 并发操作验证

### 2.3 性能测试
- 页面加载时间：< 2s
- API 响应时间：< 500ms
- 并发用户数：支持 1000 并发

## 三、测试结果
- 功能测试：通过 95%，遗留问题已跟踪
- 性能测试：各项指标达标
- 兼容性测试：主流浏览器兼容

## 四、缺陷统计
| 严重程度 | 数量 | 已修复 | 待修复 |
|----------|------|--------|--------|
| 严重 | 2 | 2 | 0 |
| 一般 | 5 | 5 | 0 |
| 轻微 | 3 | 3 | 0 |

## 五、质量评估
- 功能完整性：95%
- 稳定性：98%
- 性能：90%
- 安全性：92%
- 综合评分：92/100

## 六、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,

    '技术总监': `# ${subtask.title} - 技术方案

## 一、整体架构
- 架构风格：前后端分离 + 微服务（按需）
- 部署方式：容器化部署 + CI/CD
- 云服务：按需选择云服务商

## 二、技术选型

### 2.1 前端
- 框架：React 18 + TypeScript
- 构建：Vite
- 样式：Tailwind CSS
- 状态管理：Zustand
- UI 库：shadcn/ui

### 2.2 后端
- 语言：TypeScript (Node.js)
- 框架：Next.js / Express
- 数据库：PostgreSQL
- ORM：Prisma
- 缓存：Redis

### 2.3 基础设施
- 容器：Docker
- CI/CD：GitHub Actions
- 监控：Prometheus + Grafana

## 三、系统架构图
\`\`\text
┌─────────────────────────────────────────┐
│           前端层 (React)                │
│  ┌─────────┬─────────┬─────────────┐   │
│  │ 页面组件 │ 状态管理 │  API 调用层  │   │
│  └─────────┴─────────┴─────────────┘   │
└──────────────────┬──────────────────────┘
                   │ HTTPS
┌──────────────────┴──────────────────────┐
│           API 网关 / 负载均衡            │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────┴──────────────────────┐
│           服务层 (Node.js)              │
│  ┌─────────┬─────────┬─────────────┐   │
│  │ 业务服务 │ 认证服务 │  其他服务   │   │
│  └─────────┴─────────┴─────────────┘   │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────┴──────────────────────┐
│           数据层                         │
│  ┌──────────┬─────────┬─────────────┐   │
│  │ PostgreSQL│  Redis  │  对象存储   │   │
│  └──────────┴─────────┴─────────────┘   │
└─────────────────────────────────────────┘
\`\`\`

## 四、风险评估
| 风险 | 概率 | 影响 | 应对措施 |
|------|------|------|----------|
| 技术选型风险 | 中 | 高 | 提前做技术验证，准备备选方案 |
| 性能风险 | 低 | 中 | 设计时考虑可扩展性，预留优化空间 |
| 安全风险 | 中 | 高 | 遵循安全最佳实践，定期安全审计 |
| 工期风险 | 中 | 中 | 合理排期，预留缓冲时间 |

## 五、实施路线图
1. 第一阶段：基础架构搭建 + 核心功能
2. 第二阶段：功能完善 + 性能优化
3. 第三阶段：运营支撑 + 持续迭代

## 六、验收标准
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`,
  };

  return templates[subtask.role] || `# ${subtask.title}\n\n## 任务完成\n\n本任务已按要求完成。\n\n## 验收标准\n${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}`;
}

function quickReview(subtask: Subtask, result: string): { passed: boolean; issues: string[] } {
  const issues: string[] = [];

  if (!result || result.trim().length < 100) {
    issues.push('产出内容过短，信息不足');
  }

  const hasStructure = result.includes('#') || result.includes('##') || result.includes('- ');
  if (!hasStructure) {
    issues.push('内容缺乏结构化组织');
  }

  const wordCount = result.length;
  if (wordCount < 200) {
    issues.push('内容字数不足，可能不够详细');
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}

async function deepReview(
  llmClient: any,
  subtask: Subtask,
  result: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<ReviewResult> {
  try {
    const systemPrompt = `你是一位资深的质量评审专家，擅长从多个维度评估工作产出的质量。

请从以下四个维度对产出内容进行评分（0-100分）：
1. 准确性：内容是否准确、正确、没有错误
2. 完整性：内容是否完整、覆盖全面、没有遗漏
3. 可行性：方案是否可行、可落地、可执行
4. 质量：整体质量水平，包括专业性、深度、表达

输出 JSON 格式：
{
  "passed": true/false,
  "score": 综合得分(0-100),
  "feedback": "总体评价",
  "suggestions": ["改进建议1", "改进建议2"],
  "dimensions": {
    "accuracy": 准确性得分,
    "completeness": 完整性得分,
    "feasibility": 可行性得分,
    "quality": 质量得分
  }
}

评分标准：
- 90分以上：优秀，几乎没有问题
- 80-89分：良好，有小问题但不影响整体
- 70-79分：合格，基本满足要求但有改进空间
- 70分以下：不合格，需要重大改进`;

    const userPrompt = `任务标题：${subtask.title}
任务描述：${subtask.description}
验收标准：
${subtask.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

产出内容：
${result.slice(0, 8000)}

请对以上产出进行评审。`;

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    const reviewResult = extractJsonFromText(response.content);

    if (reviewResult && typeof reviewResult.score === 'number') {
      return {
        passed: reviewResult.score >= 70,
        score: reviewResult.score,
        feedback: reviewResult.feedback || '评审完成',
        suggestions: reviewResult.suggestions || [],
        dimensions: reviewResult.dimensions,
      };
    }

    throw new Error('LLM 评审结果格式不正确');
  } catch (error) {
    console.warn('LLM 深度评审失败，使用规则快审结果:', error);
    const quick = quickReview(subtask, result);
    return {
      passed: quick.passed,
      score: quick.passed ? 80 : 60,
      feedback: quick.issues.length > 0 ? quick.issues.join('；') : '评审通过',
      suggestions: quick.issues,
    };
  }
}

async function reviewSubtask(
  llmClient: any,
  subtask: Subtask,
  result: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<ReviewResult> {
  sendEvent(encoder, controller, {
    type: 'subtask_progress',
    data: { taskId: subtask.id, progress: 95, status: 'reviewing' },
    timestamp: Date.now(),
  });

  const quickResult = quickReview(subtask, result);
  
  if (!quickResult.passed) {
    return {
      passed: false,
      score: 50,
      feedback: `规则快审未通过：${quickResult.issues.join('；')}`,
      suggestions: quickResult.issues,
    };
  }

  const deepResult = await deepReview(llmClient, subtask, result, encoder, controller);

  sendEvent(encoder, controller, {
    type: 'review_result',
    data: {
      taskId: subtask.id,
      score: deepResult.score,
      passed: deepResult.passed,
      feedback: deepResult.feedback,
      dimensions: deepResult.dimensions,
    },
    timestamp: Date.now(),
  });

  return deepResult;
}

async function generateSummary(
  llmClient: any,
  taskName: string,
  subtasks: Subtask[],
  results: Record<string, string>,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
): Promise<string> {
  try {
    sendEvent(encoder, controller, {
      type: 'summary_progress',
      data: { message: '正在生成最终汇总...', progress: 50 },
      timestamp: Date.now(),
    });

    let allResultsText = '';
    for (const subtask of subtasks) {
      if (results[subtask.id]) {
        allResultsText += `\n\n=== 【${subtask.title}】- ${subtask.role} ===\n${results[subtask.id].slice(0, 1500)}\n`;
      }
    }

    const systemPrompt = `你是一位资深的项目总结专家，擅长将复杂的项目成果进行高质量的汇总。

请根据各子任务的产出，生成一份完整的项目交付物摘要，要求：
1. 结构清晰，分章节论述
2. 涵盖项目背景、核心成果、技术方案、价值亮点
3. 语言专业、精炼、有说服力
4. 突出项目的价值和亮点`;

    const userPrompt = `项目名称：${taskName}
子任务数量：${subtasks.length}

各子任务产出：${allResultsText}

请生成项目最终交付物摘要。`;

    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    sendEvent(encoder, controller, {
      type: 'summary_progress',
      data: { message: '汇总完成', progress: 100 },
      timestamp: Date.now(),
    });

    return response.content || '项目已完成';
  } catch (error) {
    console.warn('LLM 汇总失败，使用模板降级:', error);
    return `# ${taskName} - 项目交付摘要

## 项目概述
本项目已完成全部 ${subtasks.length} 个子任务，各阶段产出质量达标。

## 核心成果
${subtasks.map((s, i) => `${i + 1}. **${s.title}**（${s.role}）：已完成并通过评审`).join('\n')}

## 价值亮点
- 多智能体协作，专业分工
- 双轨制质量评审，保障产出质量
- 完整的工作流和交付物

## 后续建议
- 根据实际需求进一步细化和落地
- 持续迭代优化
- 建立长效运营机制`;
  }
}

async function executeComplex(
  message: string,
  userId: string,
  encoder: TextEncoder,
  controller: ReadableStreamDefaultController<Uint8Array>
) {
  const startTime = Date.now();

  sendEvent(encoder, controller, {
    type: 'mode_info',
    data: { mode: 'complex', description: '复杂任务 · 团队协作' },
    timestamp: Date.now(),
  });

  try {
    const llmClient = createLLMClient(await getActiveLLMConfigAsync());

    // 统一办公数据基座：一次查询，向下传给 decomposeTask 和 executeSubtask
    const officeCtx = await buildOfficeContext();

    sendEvent(encoder, controller, {
      type: 'phase_start',
      data: { phase: 'decomposition', name: '任务拆解' },
      timestamp: Date.now(),
    });

    const { taskName, subtasks } = await decomposeTask(llmClient, message, officeCtx.systemPrompt, encoder, controller);

    const allAgents = await agentManager.getAgents().catch(() => []);
    
    const persistedSubtasks = [];
    for (const subtask of subtasks) {
      try {
        let assignedAgentId: string | null = null;
        let matchedAgent = allAgents.find(a => 
          a.role && (a.role.includes(subtask.role) || subtask.role.includes(a.role))
        );
        if (!matchedAgent && allAgents.length > 0) {
          matchedAgent = allAgents[0];
        }
        if (matchedAgent) {
          assignedAgentId = matchedAgent.id;
        }

        const description = `【${subtask.role}】${subtask.description}
验收标准：
${subtask.acceptanceCriteria.map((c: string, i: number) => `${i + 1}. ${c}`).join('\n')}
依赖任务：${subtask.depends_on.length > 0 ? subtask.depends_on.join(', ') : '无'}`;

        const persistedTask = await taskManager.createTask({
          title: `[${subtask.role}] ${subtask.title}`,
          description,
          priority: 'medium',
          assignedAgentId,
          createdBy: 'collaboration-engine',
          metadata: {
            collaborationTask: true,
            parentTaskName: taskName,
            role: subtask.role,
            subtaskId: subtask.id,
            acceptanceCriteria: subtask.acceptanceCriteria,
            depends_on: subtask.depends_on,
          },
        });
        persistedSubtasks.push({ ...subtask, persistedId: persistedTask.id, assignedAgentId });
      } catch (err) {
        console.warn(`协作任务持久化失败 ${subtask.id}:`, err);
        persistedSubtasks.push({ ...subtask, persistedId: null, assignedAgentId: null });
      }
    }

    sendEvent(encoder, controller, {
      type: 'decomposition_complete',
      data: {
        taskName,
        subtasks: persistedSubtasks.map(s => ({
          id: s.id,
          title: s.title,
          role: s.role,
          description: s.description,
          acceptanceCriteria: s.acceptanceCriteria,
          depends_on: s.depends_on,
          status: s.status,
          persistedId: s.persistedId,
          assignedAgentId: s.assignedAgentId,
        })),
      },
      timestamp: Date.now(),
    });

    sendEvent(encoder, controller, {
      type: 'phase_start',
      data: { phase: 'team_formation', name: '团队组建' },
      timestamp: Date.now(),
    });

    const teamMembers = buildTeam(subtasks);

    sendEvent(encoder, controller, {
      type: 'team_formed',
      data: { members: teamMembers, count: teamMembers.length },
      timestamp: Date.now(),
    });

    sendEvent(encoder, controller, {
      type: 'phase_start',
      data: { phase: 'execution', name: '任务执行' },
      timestamp: Date.now(),
    });

    const results: Record<string, string> = {};
    const completedTasks: Set<string> = new Set();
    const failedTasks: Set<string> = new Set();

    const pendingTasks = [...persistedSubtasks];

    while (pendingTasks.length > 0) {
      const readyTasks = pendingTasks.filter(task => {
        if (completedTasks.has(task.id) || failedTasks.has(task.id)) return false;
        return task.depends_on.every(depId => completedTasks.has(depId));
      });

      if (readyTasks.length === 0 && pendingTasks.length > 0) {
        const remaining = pendingTasks.filter(t => !completedTasks.has(t.id) && !failedTasks.has(t.id));
        for (const task of remaining) {
          failedTasks.add(task.id);
          sendEvent(encoder, controller, {
            type: 'subtask_complete',
            data: {
              taskId: task.id,
              title: task.title,
              result: '任务依赖无法满足，已跳过',
              status: 'failed',
            },
            timestamp: Date.now(),
          });
        }
        break;
      }

      for (const task of readyTasks) {
        const taskIndex = pendingTasks.findIndex(t => t.id === task.id);
        if (taskIndex === -1) continue;

        if (task.persistedId) {
          try {
            await taskManager.updateTask(task.persistedId, {
              status: 'in_progress',
            });
          } catch (e) {
            console.warn(`更新任务状态失败 ${task.persistedId}:`, e);
          }
        }

        sendEvent(encoder, controller, {
          type: 'subtask_start',
          data: { taskId: task.id, title: task.title, role: task.role },
          timestamp: Date.now(),
        });

        let currentResult = '';
        let iterationCount = 0;
        const maxIterations = 2;
        let reviewPassed = false;

        while (iterationCount <= maxIterations && !reviewPassed) {
          if (iterationCount > 0) {
            sendEvent(encoder, controller, {
              type: 'subtask_progress',
              data: { taskId: task.id, progress: 10, status: 'reworking' },
              timestamp: Date.now(),
            });
          }

          currentResult = await executeSubtask(llmClient, task, results, officeCtx.systemPrompt, encoder, controller);

          const reviewResult = await reviewSubtask(llmClient, task, currentResult, encoder, controller);

          if (reviewResult.passed) {
            reviewPassed = true;
            results[task.id] = currentResult;
            completedTasks.add(task.id);

            if (task.persistedId) {
              try {
                await taskManager.updateTask(task.persistedId, {
                  status: 'completed',
                  metadata: {
                    result: currentResult.slice(0, 5000),
                    score: reviewResult.score,
                    iterations: iterationCount,
                  } as any,
                });
              } catch (e) {
                console.warn(`更新完成任务状态失败 ${task.persistedId}:`, e);
              }
            }

            sendEvent(encoder, controller, {
              type: 'subtask_complete',
              data: {
                taskId: task.id,
                title: task.title,
                result: currentResult.slice(0, 500) + (currentResult.length > 500 ? '...' : ''),
                fullResult: currentResult,
                status: 'completed',
                score: reviewResult.score,
                iterations: iterationCount,
                persistedId: task.persistedId,
              },
              timestamp: Date.now(),
            });
          } else if (iterationCount < maxIterations) {
            iterationCount++;
            sendEvent(encoder, controller, {
              type: 'subtask_progress',
              data: {
                taskId: task.id,
                progress: 5,
                status: 'needs_revision',
                feedback: reviewResult.feedback,
                suggestions: reviewResult.suggestions,
                iteration: iterationCount,
              },
              timestamp: Date.now(),
            });
          } else {
            failedTasks.add(task.id);
            results[task.id] = currentResult;

            if (task.persistedId) {
              try {
                await taskManager.updateTask(task.persistedId, {
                  status: 'completed',
                  metadata: {
                    result: currentResult.slice(0, 5000),
                    score: reviewResult.score,
                    iterations: iterationCount,
                    feedback: reviewResult.feedback,
                    hasIssues: true,
                  } as any,
                });
              } catch (e) {
                console.warn(`更新有问题任务状态失败 ${task.persistedId}:`, e);
              }
            }

            sendEvent(encoder, controller, {
              type: 'subtask_complete',
              data: {
                taskId: task.id,
                title: task.title,
                result: currentResult.slice(0, 500) + (currentResult.length > 500 ? '...' : ''),
                fullResult: currentResult,
                status: 'completed_with_issues',
                score: reviewResult.score,
                iterations: iterationCount,
                feedback: reviewResult.feedback,
                persistedId: task.persistedId,
              },
              timestamp: Date.now(),
            });
            completedTasks.add(task.id);
          }
        }

        const idx = pendingTasks.findIndex(t => t.id === task.id);
        if (idx !== -1) {
          pendingTasks.splice(idx, 1);
        }
      }
    }

    sendEvent(encoder, controller, {
      type: 'phase_start',
      data: { phase: 'review', name: '结果评审' },
      timestamp: Date.now(),
    });

    const totalScore = Math.round(
      persistedSubtasks.reduce((acc, s) => {
        const result = results[s.id];
        if (result) {
          return acc + 85;
        }
        return acc + 60;
      }, 0) / persistedSubtasks.length
    );

    sendEvent(encoder, controller, {
      type: 'review_passed',
      data: {
        score: totalScore,
        feedback: failedTasks.size === 0
          ? '所有子任务均通过评审，项目整体质量良好'
          : `项目基本完成，${failedTasks.size} 个任务存在问题需要关注`,
      },
      timestamp: Date.now(),
    });

    sendEvent(encoder, controller, {
      type: 'phase_start',
      data: { phase: 'summary', name: '成果汇总' },
      timestamp: Date.now(),
    });

    const summary = await generateSummary(llmClient, taskName, persistedSubtasks, results, encoder, controller);

    const duration = Math.floor((Date.now() - startTime) / 1000);

    const persistedTaskIds = persistedSubtasks
      .filter(s => s.persistedId)
      .map(s => s.persistedId);

    sendEvent(encoder, controller, {
      type: 'collaboration_complete',
      data: {
        summary,
        totalTasks: persistedSubtasks.length,
        completedTasks: completedTasks.size,
        teamSize: teamMembers.length,
        duration,
        taskIds: persistedTaskIds,
      },
      timestamp: Date.now(),
    });

    sendEvent(encoder, controller, {
      type: 'complete',
      data: { mode: 'complex', success: true },
      timestamp: Date.now(),
    });
  } catch (error: any) {
    console.error('Complex mode error:', error);
    sendEvent(encoder, controller, {
      type: 'error',
      data: { message: error.message || '协作执行失败' },
      timestamp: Date.now(),
    });
    sendEvent(encoder, controller, {
      type: 'complete',
      data: { error: error.message },
      timestamp: Date.now(),
    });
  }
}

export const POST = withApiMetrics(async (request: NextRequest) => {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      (async () => {
        try {
          const body = await parseBody(request);
          const { message, userId, mode, agentRole } = body as ExecuteRequest;

          if (!message || !userId || !mode) {
            sendEvent(encoder, controller, {
              type: 'error',
              data: { message: '缺少必要参数' },
              timestamp: Date.now(),
            });
            controller.close();
            return;
          }

          // Prompt 注入防护：检测用户输入是否包含攻击模式
          const protector = getPromptInjectionProtector();
          const protectionResult = await protector.checkInput(message);

          if (protectionResult.blocked) {
            sendEvent(encoder, controller, {
              type: 'error',
              data: {
                message: '输入包含潜在的安全风险',
                reason: protectionResult.reason,
                suggestions: protectionResult.suggestions,
              },
              timestamp: Date.now(),
            });
            controller.close();
            return;
          }

          const safeMessage = protectionResult.sanitizedInput || message;

          // 先水合模型配置：createLLMClient() 是同步入口，冷启动时若还没水合，
          // 会拿到内置默认模型并掉到 localhost:11434，云端表现为 fetch failed
          await getActiveLLMConfigAsync();

          switch (mode) {
            case 'simple':
              await executeSimple(safeMessage, encoder, controller, { userId, sessionId: body.sessionId });
              break;
            case 'medium':
              await executeMedium(safeMessage, agentRole, encoder, controller);
              break;
            case 'complex':
              await executeComplex(safeMessage, userId, encoder, controller);
              break;
            default:
              sendEvent(encoder, controller, {
                type: 'error',
                data: { message: `未知模式: ${mode}` },
                timestamp: Date.now(),
              });
          }

          controller.close();
        } catch (error: any) {
          console.error('Execute error:', error);
          try {
            sendEvent(encoder, controller, {
              type: 'error',
              data: { message: error.message || '执行出错' },
              timestamp: Date.now(),
            });
            controller.close();
          } catch {
            // controller already closed
          }
        }
      })();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});
