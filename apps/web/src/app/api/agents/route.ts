import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { agentManager } from "@/storage/database";
import { withCache, deleteCachePattern } from "@/lib/cache/redis-client";
import { withApiMetrics } from "@/lib/api-metrics";
import { parseBody, createErrorResponse } from "@/lib/api-utils";

/** 创建智能体入参校验 */
const createAgentSchema = z.object({
  name: z.string().trim().min(1, "名称不能为空").max(100),
  role: z.string().trim().min(1, "角色不能为空").max(100),
  department: z.string().trim().min(1, "部门不能为空").max(100),
  parentId: z.string().max(128).nullish(),
  capabilities: z.array(z.string().max(100)).max(50).optional(),
  knowledgeBase: z.string().max(128).optional(),
  knowledgeBaseId: z.string().max(128).nullish(),
  description: z.string().max(2000).optional(),
  systemPrompt: z.string().max(20000).optional(),
  model: z.string().max(100).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().positive().max(1_000_000).optional(),
});

const CACHE_KEY_PREFIX = "agents";
const CACHE_TTL = 300; // 智能体列表缓存5分钟

interface AgentResponse {
  id: string;
  name: string;
  role: string;
  department: string;
  parentId: string | null;
  status: "active" | "inactive";
  capabilities: string[];
  knowledgeBase: string;
  knowledgeBaseId: string | null;
  description?: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  taskCount: number;
  successRate: number;
  createdAt: string;
  updatedAt: string;
}

function formatAgent(agent: any): AgentResponse {
  return {
    id: agent.id,
    name: agent.name,
    role: agent.role,
    department: agent.department || "",
    parentId: agent.parentId || null,
    status: agent.isActive ? "active" : "inactive",
    capabilities: typeof agent.capabilities === 'string' ? JSON.parse(agent.capabilities) : (agent.capabilities || []),
    knowledgeBase: agent.knowledgeBaseId || "",
    knowledgeBaseId: agent.knowledgeBaseId || null,
    description: agent.description || "",
    systemPrompt: agent.systemPrompt || "",
    model: "doubao-pro-32k",
    temperature: 0.7,
    maxTokens: 4096,
    taskCount: 0,
    successRate: 100,
    createdAt: agent.createdAt ? new Date(agent.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: agent.updatedAt ? new Date(agent.updatedAt).toISOString() : new Date().toISOString(),
  };
}

const DEFAULT_AGENTS = [
  {
    id: "agent_1",
    name: "CEO Agent",
    role: "首席执行官",
    department: "管理层",
    parentId: null,
    status: "active",
    capabilities: ["战略决策", "任务分配", "团队协调"],
    knowledgeBase: "企业知识库",
    description: "企业最高决策智能体，负责整体战略规划和任务分配",
    systemPrompt: "你是企业的CEO，负责制定战略决策和协调各部门工作。",
    model: "doubao-pro-32k",
    temperature: 0.7,
    maxTokens: 4096,
    taskCount: 45,
    successRate: 98,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "agent_2",
    name: "CTO Agent",
    role: "技术总监",
    department: "技术部",
    parentId: "agent_1",
    status: "active",
    capabilities: ["技术决策", "代码审查", "架构设计"],
    knowledgeBase: "技术知识库",
    description: "负责技术方向决策和代码质量把控",
    systemPrompt: "你是企业的CTO，负责技术决策和团队管理。",
    model: "doubao-pro-32k",
    temperature: 0.5,
    maxTokens: 4096,
    taskCount: 32,
    successRate: 96,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "agent_3",
    name: "产品经理 Agent",
    role: "产品管理",
    department: "产品部",
    parentId: "agent_1",
    status: "active",
    capabilities: ["需求分析", "产品规划", "竞品分析"],
    knowledgeBase: "产品知识库",
    description: "负责产品规划和需求分析",
    systemPrompt: "你是产品经理，负责产品规划和需求分析。",
    model: "doubao-pro-32k",
    temperature: 0.6,
    maxTokens: 4096,
    taskCount: 28,
    successRate: 94,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "agent_4",
    name: "开发工程师 Agent",
    role: "前端开发",
    department: "技术部",
    parentId: "agent_2",
    status: "active",
    capabilities: ["前端开发", "UI实现", "性能优化"],
    knowledgeBase: "前端知识库",
    description: "负责前端开发和UI实现",
    systemPrompt: "你是前端开发工程师，负责前端开发和UI实现。",
    model: "doubao-pro-32k",
    temperature: 0.5,
    maxTokens: 4096,
    taskCount: 56,
    successRate: 97,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "agent_5",
    name: "销售 Agent",
    role: "销售支持",
    department: "销售部",
    parentId: "agent_1",
    status: "inactive",
    capabilities: ["客户沟通", "报价生成", "合同管理"],
    knowledgeBase: "销售知识库",
    description: "负责销售支持和客户沟通",
    systemPrompt: "你是销售支持智能体，负责客户沟通和报价。",
    model: "doubao-pro-32k",
    temperature: 0.7,
    maxTokens: 4096,
    taskCount: 23,
    successRate: 92,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "agent_6",
    name: "客服 Agent",
    role: "客户服务",
    department: "客服部",
    parentId: "agent_1",
    status: "active",
    capabilities: ["问题解答", "工单处理", "满意度调查"],
    knowledgeBase: "客服知识库",
    description: "负责客户服务和问题解答",
    systemPrompt: "你是客服智能体，负责解答客户问题。",
    model: "doubao-pro-32k",
    temperature: 0.6,
    maxTokens: 4096,
    taskCount: 89,
    successRate: 99,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

async function ensureDefaultAgents() {
  try {
    const existingAgents = await agentManager.getAgents({ limit: 1 });
    if (existingAgents.length === 0) {
      console.log("[Agents] Initializing default agents in database...");
      for (const agent of DEFAULT_AGENTS) {
        await agentManager.createAgent({
          name: agent.name,
          role: agent.role,
          department: agent.department,
          parentId: agent.parentId,
          description: agent.description,
          systemPrompt: agent.systemPrompt,
          capabilities: agent.capabilities,
          isActive: agent.status === "active",
        });
      }
      console.log("[Agents] Default agents initialized successfully");
    }
  } catch (error) {
    console.error("[Agents] Failed to initialize default agents:", error);
  }
}

ensureDefaultAgents();

export const GET = withApiMetrics(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const department = searchParams.get("department");
    const parentId = searchParams.get("parentId");
    const cacheKey = `list:${status || 'all'}:${department || 'all'}:${parentId || 'all'}`;

    const result = await withCache(
      cacheKey,
      async () => {
        let agents = await agentManager.getAgents({ limit: 100 });

        if (status && status !== "all") {
          const isActive = status === "active";
          agents = agents.filter(a => a.isActive === isActive);
        }
        if (department && department !== "all") {
          agents = agents.filter(a => a.department === department);
        }
        if (parentId !== null) {
          if (parentId === "null") {
            agents = agents.filter(a => !a.parentId);
          } else {
            agents = agents.filter(a => a.parentId === parentId);
          }
        }

        const formattedAgents = agents.map(formatAgent);

        return {
          success: true,
          agents: formattedAgents,
          stats: {
            total: formattedAgents.length,
            active: formattedAgents.filter(a => a.status === "active").length,
            inactive: formattedAgents.filter(a => a.status === "inactive").length,
            totalTasks: formattedAgents.reduce((sum, a) => sum + a.taskCount, 0),
            avgSuccessRate: formattedAgents.length > 0
              ? Math.round(formattedAgents.reduce((sum, a) => sum + a.successRate, 0) / formattedAgents.length)
              : 0,
          },
        };
      },
      { keyPrefix: CACHE_KEY_PREFIX, ttl: CACHE_TTL }
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("[Agents] GET error:", error);
    return NextResponse.json({ error: "获取智能体列表失败" }, { status: 500 });
  }
});

export const POST = withApiMetrics(async (request: NextRequest) => {
  try {
    const body = await parseBody(request, createAgentSchema);
    const {
      name,
      role,
      department,
      parentId,
      capabilities,
      knowledgeBase,
      knowledgeBaseId,
      description,
      systemPrompt,
      model,
      temperature,
      maxTokens,
    } = body;

    const newAgent = await agentManager.createAgent({
      name,
      role,
      department,
      parentId: parentId || null,
      description: description || "",
      systemPrompt: systemPrompt || "",
      capabilities: capabilities || [],
      knowledgeBaseId: knowledgeBaseId || knowledgeBase || null,
      isActive: true,
    });

    // 清除智能体缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);
    // 知识库绑定关系变了，同步失效按 agent 查询的缓存
    await deleteCachePattern("knowledge-bases:*");

    return NextResponse.json({
      success: true,
      agent: formatAgent(newAgent),
      message: "智能体创建成功",
    });
  } catch (error) {
    return createErrorResponse(error, "创建智能体失败");
  }
});

export const PUT = withApiMetrics(async (request: NextRequest) => {
  try {
    const body = await parseBody(request);
    const { id: bodyId, ...updates } = body;
    const id = bodyId || new URL(request.url).searchParams.get("id") || undefined;

    if (!id) {
      return NextResponse.json({ error: "缺少智能体ID" }, { status: 400 });
    }

    const updateData: any = {};
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.role !== undefined) updateData.role = updates.role;
    if (updates.department !== undefined) updateData.department = updates.department;
    if (updates.parentId !== undefined) updateData.parentId = updates.parentId;
    if (updates.description !== undefined) updateData.description = updates.description;
    if (updates.systemPrompt !== undefined) updateData.systemPrompt = updates.systemPrompt;
    if (updates.capabilities !== undefined) updateData.capabilities = updates.capabilities;
    if (updates.knowledgeBaseId !== undefined) updateData.knowledgeBaseId = updates.knowledgeBaseId || null;
    if (updates.status !== undefined) updateData.isActive = updates.status === "active";

    const updatedAgent = await agentManager.updateAgent(id, updateData);

    if (!updatedAgent) {
      return NextResponse.json({ error: "智能体不存在" }, { status: 404 });
    }

    // 清除智能体缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);
    // 知识库绑定关系变了，同步失效按 agent 查询的缓存
    await deleteCachePattern("knowledge-bases:*");

    return NextResponse.json({
      success: true,
      agent: formatAgent(updatedAgent),
      message: "智能体更新成功",
    });
  } catch (error) {
    console.error("[Agents] PUT error:", error);
    return NextResponse.json({ error: "更新智能体失败" }, { status: 500 });
  }
});

export const DELETE = withApiMetrics(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "缺少智能体ID" }, { status: 400 });
    }

    const agents = await agentManager.getAgents({ limit: 100 });
    const hasChildren = agents.some(a => a.parentId === id);
    if (hasChildren) {
      return NextResponse.json({
        error: "该智能体存在下级智能体，请先删除或转移下级智能体"
      }, { status: 400 });
    }

    const deleted = await agentManager.deleteAgent(id);

    if (!deleted) {
      return NextResponse.json({ error: "智能体不存在" }, { status: 404 });
    }

    // 清除智能体缓存
    await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);
    // 知识库绑定关系变了，同步失效按 agent 查询的缓存
    await deleteCachePattern("knowledge-bases:*");

    return NextResponse.json({
      success: true,
      message: "智能体已删除",
    });
  } catch (error) {
    console.error("[Agents] DELETE error:", error);
    return NextResponse.json({ error: "删除智能体失败" }, { status: 500 });
  }
});