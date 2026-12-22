/**
 * 多智能体协作系统
 * 
 * 功能：
 * - 任务自动分解
 * - 智能体分配
 * - 协作状态管理
 * - 结果汇总
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { Config, LLMClient } from '@/lib/coze-compat';
import { HierarchicalIntentRouter, type HierarchicalIntentResult, type ComplexityAssessment } from '@/lib/ai/hierarchical-intent-router';

// LLMClient 以 const 形式导出（其值为 CozeLLMClient 类），无法直接作类型使用，
// 这里取其实例类型作为参数标注。
type LLMClientInstance = InstanceType<typeof LLMClient>;

// ==================== 类型定义 ====================

/** 智能体角色 */
export type AgentRole = 
  | 'ceo'        // CEO - 决策层
  | 'coo'        // COO - 运营层
  | 'cto'        // CTO - 技术层
  | 'cfo'        // CFO - 财务层
  | 'product'    // 产品经理
  | 'designer'   // 设计师
  | 'developer'  // 开发者
  | 'tester'     // 测试工程师
  | 'marketer'   // 市场专员
  | 'analyst';   // 数据分析师

/** 任务状态 */
export type TaskStatus = 
  | 'pending'      // 待处理
  | 'analyzing'    // 分析中
  | 'in_progress'  // 进行中
  | 'waiting'      // 等待中
  | 'completed'    // 完成
  | 'failed';      // 失败

/** 任务结构 */
export interface Task {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedTo: AgentRole[];
  status: TaskStatus;
  dependencies: string[];
  result?: any;
  progress: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/** 协作会话 */
export interface CollaborationSession {
  id: string;
  userId: string;
  userMessage: string;
  tasks: Task[];
  status: 'initialized' | 'analyzing' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/** 智能体能力 */
export interface AgentCapability {
  role: AgentRole;
  name: string;
  description: string;
  skills: string[];
  maxConcurrentTasks: number;
}

/** 智能分流返回的推荐智能体 */
interface RecommendedAgent {
  role: AgentRole;
  name: string;
  description: string;
}

/** 任务大纲子任务 */
interface TaskOutlineSubtask {
  id: string;
  title: string;
  role: AgentRole;
  depends_on: string[];
}

/** 任务大纲 */
interface TaskOutline {
  title: string;
  subtasks: TaskOutlineSubtask[];
}

/** 智能分流响应数据 */
interface RouteResponseData {
  mode: 'simple' | 'medium' | 'complex';
  intent: {
    intent: string;
    confidence: number;
    category: string;
    matchedLayer: string;
  };
  complexity: {
    level: string;
    reasons: string[];
    suggestedApproach: string;
    estimatedSteps: number;
  };
  recommendedAgent?: RecommendedAgent;
  taskOutline?: TaskOutline;
}

// ==================== 智能体配置 ====================

const AGENTS: AgentCapability[] = [
  {
    role: 'ceo',
    name: 'CEO智能体',
    description: '全局决策、任务分配、结果审核',
    skills: ['任务分解', '资源调配', '决策制定'],
    maxConcurrentTasks: 5,
  },
  {
    role: 'coo',
    name: 'COO智能体',
    description: '运营协调、流程优化',
    skills: ['流程管理', '协调调度', '进度跟踪'],
    maxConcurrentTasks: 10,
  },
  {
    role: 'cto',
    name: 'CTO智能体',
    description: '技术方案评审、架构设计',
    skills: ['架构设计', '技术选型', '代码审查'],
    maxConcurrentTasks: 5,
  },
  {
    role: 'cfo',
    name: 'CFO智能体',
    description: '成本分析、预算规划',
    skills: ['成本分析', '预算规划', 'ROI计算'],
    maxConcurrentTasks: 3,
  },
  {
    role: 'product',
    name: '产品经理智能体',
    description: '需求分析、产品设计',
    skills: ['需求分析', 'PRD编写', '原型设计'],
    maxConcurrentTasks: 5,
  },
  {
    role: 'developer',
    name: '开发者智能体',
    description: '代码开发、功能实现',
    skills: ['前端开发', '后端开发', 'API设计'],
    maxConcurrentTasks: 8,
  },
  {
    role: 'tester',
    name: '测试工程师智能体',
    description: '测试用例、缺陷管理',
    skills: ['用例设计', '自动化测试', '缺陷跟踪'],
    maxConcurrentTasks: 5,
  },
  {
    role: 'marketer',
    name: '市场专员智能体',
    description: '市场分析、营销策略',
    skills: ['市场调研', '内容营销', '推广策略'],
    maxConcurrentTasks: 5,
  },
  {
    role: 'analyst',
    name: '数据分析师智能体',
    description: '数据分析、报告生成',
    skills: ['数据分析', '可视化', '报告生成'],
    maxConcurrentTasks: 5,
  },
];

// ==================== 任务分解策略 ====================

const TASK_TEMPLATES: Record<string, { roles: AgentRole[]; phases: string[] }> = {
  '技术开发': {
    roles: ['cto', 'product', 'developer', 'tester'],
    phases: ['需求分析', '架构设计', '编码实现', '测试验证'],
  },
  '产品设计': {
    roles: ['product', 'designer', 'analyst'],
    phases: ['市场调研', '需求分析', '原型设计', '评审确认'],
  },
  '运营策划': {
    roles: ['coo', 'marketer', 'analyst'],
    phases: ['数据分析', '策略制定', '执行计划', '效果跟踪'],
  },
  '财务分析': {
    roles: ['cfo', 'analyst'],
    phases: ['数据收集', '成本核算', '分析建模', '报告生成'],
  },
  '通用任务': {
    roles: ['ceo', 'coo'],
    phases: ['分析理解', '方案制定', '执行落地', '总结反馈'],
  },
};

// ==================== 内存存储 ====================

const sessions = new Map<string, CollaborationSession>();
const activeTasks = new Map<string, Task>();
/** 会话执行控制：paused 为真时，执行器在阶段边界停止推进 */
const sessionControl = new Map<string, { paused: boolean }>();

// ==================== 工具函数 ====================

function generateId(): string {
  return randomUUID();
}

function getTimestamp(): string {
  return new Date().toISOString();
}

function analyzeTaskType(message: string): keyof typeof TASK_TEMPLATES {
  const lowerMessage = message.toLowerCase();
  
  if (/开发|编程|代码|功能|系统|网站|应用|接口/.test(message)) {
    return '技术开发';
  }
  if (/产品|设计|原型|需求|功能规划/.test(message)) {
    return '产品设计';
  }
  if (/运营|营销|推广|市场|增长/.test(message)) {
    return '运营策划';
  }
  if (/成本|预算|财务|收益|利润|投资/.test(message)) {
    return '财务分析';
  }
  return '通用任务';
}

function decomposeTask(
  sessionId: string,
  userMessage: string
): Task[] {
  const taskType = analyzeTaskType(userMessage);
  const template = TASK_TEMPLATES[taskType];
  const tasks: Task[] = [];
  
  // 创建各阶段任务
  template.phases.forEach((phase, index) => {
    const phaseTask: Task = {
      id: generateId(),
      title: `[${phase}] ${userMessage.slice(0, 30)}...`,
      description: `阶段${index + 1}: ${phase} - ${userMessage}`,
      priority: index === 0 ? 'high' : 'medium',
      assignedTo: template.roles.filter((_, i) => i <= index + 1),
      status: index === 0 ? 'analyzing' : 'pending',
      dependencies: index > 0 ? [tasks[index - 1].id] : [],
      progress: 0,
      createdAt: getTimestamp(),
      updatedAt: getTimestamp(),
    };
    
    tasks.push(phaseTask);
    activeTasks.set(phaseTask.id, phaseTask);
  });
  
  return tasks;
}

/**
 * 调用真实 LLM 执行单个协作阶段任务
 *
 * 用实际的大模型调用替换此前的 setTimeout 模拟执行。LLM 未配置或
 * 调用失败时，任务标记为 failed 并记录错误，不再伪造成功结果。
 */
async function executeTaskWithLLM(
  task: Task,
  session: CollaborationSession,
  llmClient: LLMClientInstance
): Promise<void> {
  const startedAt = Date.now();
  const agent = AGENTS.find(a => a.role === task.assignedTo[0]);

  task.status = 'in_progress';
  task.updatedAt = getTimestamp();

  const systemPrompt =
    `你是${agent?.name || '协作智能体'}，职责：${agent?.description || '完成当前阶段工作'}。` +
    `请围绕所负责的阶段产出专业、可执行的交付物，使用 Markdown 结构化表达。`;

  const userPrompt =
    `## 协作任务\n` +
    `- 总体需求：${session.userMessage}\n` +
    `- 当前阶段：${task.title}\n` +
    `- 阶段说明：${task.description}\n` +
    `- 优先级：${task.priority}\n\n` +
    `请输出该阶段的交付物，包含结论、依据与后续行动建议。`;

  try {
    const response = await llmClient.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    const content = response?.content?.trim() || '';
    if (!content) {
      throw new Error('LLM 返回内容为空');
    }

    task.status = 'completed';
    task.progress = 100;
    task.completedAt = getTimestamp();
    task.result = {
      output: content,
      agent: agent?.name || null,
      role: task.assignedTo[0] || null,
      durationMs: Date.now() - startedAt,
      usage: response.usage || null,
      source: 'llm',
    };
  } catch (error) {
    task.status = 'failed';
    task.result = {
      output: '',
      error: error instanceof Error ? error.message : String(error),
      agent: agent?.name || null,
      role: task.assignedTo[0] || null,
      durationMs: Date.now() - startedAt,
      source: 'llm',
    };
    console.error(`[Collaboration] 任务执行失败 (${task.title}):`, error);
  } finally {
    task.updatedAt = getTimestamp();
  }
}

/**
 * 按依赖顺序推进整个会话
 *
 * 每一轮只执行依赖已满足的任务；某阶段失败时其下游任务会保持
 * pending，会话最终标记为 failed。会话被暂停时在阶段边界停止。
 */
async function runSession(
  session: CollaborationSession,
  llmClient: LLMClientInstance
): Promise<void> {
  session.status = 'processing';
  session.updatedAt = getTimestamp();

  const control = sessionControl.get(session.id);
  let progressed = true;

  while (progressed) {
    if (control?.paused) {
      session.status = 'analyzing';
      session.updatedAt = getTimestamp();
      return;
    }

    progressed = false;

    for (const task of session.tasks) {
      if (task.status === 'completed' || task.status === 'failed') {
        continue;
      }

      const canStart = task.dependencies.every(depId => {
        const depTask = session.tasks.find(t => t.id === depId);
        return depTask?.status === 'completed';
      });

      if (!canStart) {
        continue;
      }

      progressed = true;
      await executeTaskWithLLM(task, session, llmClient);
      session.updatedAt = getTimestamp();
    }
  }

  const allCompleted = session.tasks.every(t => t.status === 'completed');
  session.status = allCompleted ? 'completed' : 'failed';
  session.completedAt = allCompleted ? getTimestamp() : undefined;
  session.updatedAt = getTimestamp();
}

// ==================== API 路由 ====================

/**
 * 为 medium 模式推荐合适的智能体
 */
function recommendAgent(intentResult: HierarchicalIntentResult): RecommendedAgent | undefined {
  const category = intentResult.category;
  let recommendedRole: AgentRole | undefined;

  switch (category) {
    case 'information':
    case 'knowledge':
      recommendedRole = 'analyst';
      break;
    case 'task_management':
    case 'agent_management':
      recommendedRole = 'coo';
      break;
    case 'content_creation':
      recommendedRole = 'product';
      break;
    case 'data_analysis':
      recommendedRole = 'analyst';
      break;
    case 'collaboration':
      recommendedRole = 'ceo';
      break;
    default:
      if (intentResult.intent === 'code_review' || intentResult.intent === 'debug' || 
          intentResult.intent === 'architecture' || intentResult.intent === 'tech_review' ||
          intentResult.intent === 'deployment' || intentResult.intent === 'security' ||
          intentResult.intent === 'performance') {
        recommendedRole = 'developer';
      } else if (intentResult.intent === 'planning') {
        recommendedRole = 'product';
      } else if (intentResult.intent === 'business_review') {
        recommendedRole = 'ceo';
      } else if (intentResult.intent === 'testing') {
        recommendedRole = 'tester';
      }
  }

  if (recommendedRole) {
    const agent = AGENTS.find(a => a.role === recommendedRole);
    if (agent) {
      return {
        role: agent.role,
        name: agent.name,
        description: agent.description,
      };
    }
  }

  return undefined;
}

/**
 * 为 complex 模式生成任务大纲
 */
function generateTaskOutline(
  message: string,
  intentResult: HierarchicalIntentResult
): TaskOutline {
  const taskType = analyzeTaskType(message);
  const template = TASK_TEMPLATES[taskType];
  const subtasks: TaskOutlineSubtask[] = [];

  const phaseRoleMap: Record<string, AgentRole[]> = {
    '需求分析': ['product'],
    '架构设计': ['cto', 'developer'],
    '编码实现': ['developer'],
    '测试验证': ['tester'],
    '市场调研': ['marketer', 'analyst'],
    '原型设计': ['product'],
    '评审确认': ['ceo', 'cto'],
    '数据分析': ['analyst'],
    '策略制定': ['coo', 'marketer'],
    '执行计划': ['coo'],
    '效果跟踪': ['analyst'],
    '数据收集': ['analyst'],
    '成本核算': ['cfo'],
    '分析建模': ['analyst'],
    '报告生成': ['analyst'],
    '分析理解': ['ceo'],
    '方案制定': ['coo'],
    '执行落地': ['coo'],
    '总结反馈': ['analyst'],
  };

  template.phases.forEach((phase, index) => {
    const roles = phaseRoleMap[phase] || template.roles;
    const primaryRole = roles[0];
    const subtaskId = `task_${index + 1}`;

    subtasks.push({
      id: subtaskId,
      title: `${phase}`,
      role: primaryRole,
      depends_on: index > 0 ? [`task_${index}`] : [],
    });
  });

  return {
    title: message.slice(0, 50),
    subtasks,
  };
}

/**
 * POST /api/collaboration
 * 创建协作会话 / 智能分流
 * 
 * - ?action=route: 智能分流，分析意图并返回处理模式
 * - 默认: 创建协作会话
 */
export async function POST(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const action = searchParams.get('action');

    if (action === 'route') {
      const body = await parseBody(request);
      const { message, userId } = body;

      if (!message || !userId) {
        return NextResponse.json(
          { success: false, error: 'Missing message or userId' },
          { status: 400 }
        );
      }

      const router = new HierarchicalIntentRouter();
      const intentResult = await router.detectIntent(message);
      const complexityResult = router.classifyComplexity(message, intentResult);

      const responseData: RouteResponseData = {
        mode: complexityResult.level,
        intent: {
          intent: intentResult.intent,
          confidence: intentResult.confidence,
          category: intentResult.category,
          matchedLayer: intentResult.matchedLayer,
        },
        complexity: {
          level: complexityResult.level,
          reasons: complexityResult.reasons,
          suggestedApproach: complexityResult.suggestedApproach,
          estimatedSteps: complexityResult.estimatedSteps,
        },
      };

      if (complexityResult.level === 'medium') {
        const recommendedAgent = recommendAgent(intentResult);
        if (recommendedAgent) {
          responseData.recommendedAgent = recommendedAgent;
        }
      }

      if (complexityResult.level === 'complex') {
        responseData.taskOutline = generateTaskOutline(message, intentResult);
      }

      return NextResponse.json({
        success: true,
        data: responseData,
      });
    }

    const body = await parseBody(request);
    const { userId, message } = body;

    if (!userId || !message) {
      return NextResponse.json(
        { success: false, error: 'Missing userId or message' },
        { status: 400 }
      );
    }

    const sessionId = generateId();
    const tasks = decomposeTask(sessionId, message);

    const session: CollaborationSession = {
      id: sessionId,
      userId,
      userMessage: message,
      tasks,
      status: 'initialized',
      createdAt: getTimestamp(),
      updatedAt: getTimestamp(),
    };

    sessions.set(sessionId, session);

    return NextResponse.json({
      success: true,
      data: {
        session,
        agents: AGENTS,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to process request' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/collaboration
 * 获取协作会话
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const sessionId = searchParams.get('sessionId');
    const userId = searchParams.get('userId');

    if (sessionId) {
      const session = sessions.get(sessionId);
      if (!session) {
        return NextResponse.json(
          { success: false, error: 'Session not found' },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, data: session });
    }

    if (userId) {
      const userSessions = Array.from(sessions.values())
        .filter(s => s.userId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return NextResponse.json({ success: true, data: userSessions });
    }

    // 返回最近的会话
    const recentSessions = Array.from(sessions.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20);

    return NextResponse.json({
      success: true,
      data: {
        sessions: recentSessions,
        agents: AGENTS,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to fetch collaboration sessions' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/collaboration
 * 更新协作会话（执行任务）
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { sessionId, action } = body;

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: 'Missing sessionId' },
        { status: 400 }
      );
    }

    const session = sessions.get(sessionId);
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    switch (action) {
      case 'start': {
        // 重置控制状态，异步按依赖顺序推进会话（真实 LLM 调用）
        sessionControl.set(session.id, { paused: false });

        const llmClient = new LLMClient(new Config());
        void runSession(session, llmClient).catch(error => {
          console.error('[Collaboration] 会话执行异常:', error);
          session.status = 'failed';
          session.updatedAt = getTimestamp();
        });
        break;
      }

      case 'pause':
        // 在阶段边界停止推进，已完成的阶段结果保留
        sessionControl.set(session.id, { paused: true });
        session.status = 'analyzing';
        break;

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        );
    }

    session.updatedAt = getTimestamp();
    sessions.set(sessionId, session);

    return NextResponse.json({
      success: true,
      data: session,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to update collaboration session' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/collaboration
 * 删除协作会话
 */
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const sessionId = searchParams.get('sessionId');

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: 'Missing sessionId' },
        { status: 400 }
      );
    }

    const session = sessions.get(sessionId);
    if (!session) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    // 清理相关任务
    session.tasks.forEach(task => activeTasks.delete(task.id));
    sessions.delete(sessionId);
    sessionControl.delete(sessionId);

    return NextResponse.json({
      success: true,
      message: 'Session deleted',
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to delete session' },
      { status: 500 }
    );
  }
}
