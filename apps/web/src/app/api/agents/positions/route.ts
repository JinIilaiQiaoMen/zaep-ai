import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { agentManager } from "@/storage/database";
import { withApiMetrics } from "@/lib/api-metrics";
import { deleteCachePattern } from "@/lib/cache/redis-client";
import {
  AI_AGENT_POSITIONS,
  AI_AGENT_CATEGORIES,
  getPositionsByCategory,
  DEPARTMENT_HIERARCHY,
  CEO_AGENT_DEFINITION,
  getDepartmentByPosition,
  type AIAgentPosition,
} from "@/lib/agent/ai-agent-positions";

const CACHE_KEY_PREFIX = "agents";

// GET /api/agents/positions - 获取所有预设岗位列表（含部门层级信息）
export const GET = withApiMetrics(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const query = searchParams.get("q");
    const withHierarchy = searchParams.get("hierarchy") === "true";

    let positions = AI_AGENT_POSITIONS;

    if (category && category !== "all") {
      positions = positions.filter(p => p.category === category);
    }

    if (query) {
      const q = query.toLowerCase();
      positions = positions.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.capabilities.some(c => c.toLowerCase().includes(q))
      );
    }

    const data: any = {
      positions: positions.map(p => {
        const dept = getDepartmentByPosition(p.id);
        const isHead = dept?.headPositionId === p.id;
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          description: p.description,
          capabilities: p.capabilities,
          promptLength: p.systemPrompt.length,
          department: dept?.name || p.category,
          departmentId: dept?.id || "",
          isDepartmentHead: isHead,
          level: isHead ? 1 : 2,
        };
      }),
      categories: AI_AGENT_CATEGORIES,
      total: positions.length,
    };

    // 如果请求层级信息，返回部门架构
    if (withHierarchy) {
      data.departments = DEPARTMENT_HIERARCHY.map(dept => {
        const deptPositions = positions.filter(p =>
          dept.categories.includes(p.category)
        );
        return {
          id: dept.id,
          name: dept.name,
          description: dept.description,
          color: dept.color,
          icon: dept.icon,
          headTitle: dept.headTitle,
          headPositionId: dept.headPositionId,
          categories: dept.categories,
          positionCount: deptPositions.length,
        };
      });
      data.ceo = CEO_AGENT_DEFINITION;
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[Positions API] GET error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch positions" },
      { status: 500 }
    );
  }
});

// POST /api/agents/positions - 批量导入预设岗位为智能体（自动建立树形层级）
export const POST = withApiMetrics(async (request: NextRequest) => {
  try {
    const body = await parseBody(request);
    const { positionIds, category, withHierarchy = true } = body;

    let positionsToImport: AIAgentPosition[] = [];

    if (positionIds && Array.isArray(positionIds)) {
      positionsToImport = AI_AGENT_POSITIONS.filter(p => positionIds.includes(p.id));
    } else if (category && category !== "all") {
      positionsToImport = getPositionsByCategory(category);
    } else {
      positionsToImport = AI_AGENT_POSITIONS;
    }

    if (positionsToImport.length === 0) {
      return NextResponse.json(
        { success: false, error: "No positions found to import" },
        { status: 400 }
      );
    }

    // 获取现有智能体列表
    const existingAgents = await agentManager.getAgents({ limit: 500 });
    const existingNames = new Set(existingAgents.map(a => a.name));
    const existingByName = new Map(existingAgents.map(a => [a.name, a]));

    const created: any[] = [];
    const skipped: string[] = [];
    const hierarchyBuilt = { ceo: false, deptHeads: 0, members: 0 };

    // ===== Step 1: 创建/获取 CEO Agent（Level 0 根节点）=====
    let ceoAgent = existingByName.get(CEO_AGENT_DEFINITION.name);
    if (!ceoAgent && withHierarchy) {
      ceoAgent = await agentManager.createAgent({
        name: CEO_AGENT_DEFINITION.name,
        role: CEO_AGENT_DEFINITION.role,
        department: CEO_AGENT_DEFINITION.department,
        description: CEO_AGENT_DEFINITION.description,
        systemPrompt: CEO_AGENT_DEFINITION.systemPrompt,
        capabilities: CEO_AGENT_DEFINITION.capabilities,
        isActive: true,
      });
      created.push(ceoAgent);
      hierarchyBuilt.ceo = true;
    }

    // ===== Step 2: 创建部门负责人 Agent（Level 1）=====
    const deptHeadAgents = new Map<string, any>(); // deptId -> agent

    if (withHierarchy) {
      for (const dept of DEPARTMENT_HIERARCHY) {
        // 检查该部门是否有要导入的岗位
        const hasPositionsInDept = positionsToImport.some(
          p => dept.categories.includes(p.category)
        );
        if (!hasPositionsInDept) continue;

        const headPosition = AI_AGENT_POSITIONS.find(p => p.id === dept.headPositionId);
        if (!headPosition) continue;

        // 检查是否已存在同名智能体
        let headAgent = existingByName.get(headPosition.name);
        if (!headAgent) {
          headAgent = await agentManager.createAgent({
            name: headPosition.name,
            role: dept.headTitle,
            department: dept.name,
            description: `[${dept.headTitle}] ${headPosition.description}`,
            systemPrompt: headPosition.systemPrompt,
            capabilities: headPosition.capabilities,
            parentId: ceoAgent?.id || null,
            isActive: true,
          });
          created.push(headAgent);
          hierarchyBuilt.deptHeads++;
        }
        deptHeadAgents.set(dept.id, headAgent);
      }
    }

    // ===== Step 3: 创建部门成员 Agent（Level 2）=====
    for (const pos of positionsToImport) {
      if (existingNames.has(pos.name)) {
        skipped.push(pos.name);
        continue;
      }

      // 确定该岗位所属部门和父级
      let parentId: string | null = null;
      let departmentName = pos.category;

      if (withHierarchy) {
        const dept = getDepartmentByPosition(pos.id);
        if (dept) {
          departmentName = dept.name;
          // 如果是部门负责人本身，跳过（已在Step 2创建）
          if (dept.headPositionId === pos.id) {
            continue;
          }
          // 设置父级为部门负责人
          const headAgent = deptHeadAgents.get(dept.id);
          if (headAgent) {
            parentId = headAgent.id;
          }
        }
      }

      const agent = await agentManager.createAgent({
        name: pos.name,
        role: pos.name,
        department: departmentName,
        description: pos.description,
        systemPrompt: pos.systemPrompt,
        capabilities: pos.capabilities,
        parentId,
        isActive: true,
      });
      created.push(agent);
      hierarchyBuilt.members++;
    }

    // 清除智能体列表缓存
    if (created.length > 0) {
      await deleteCachePattern(`${CACHE_KEY_PREFIX}:*`);
    }

    return NextResponse.json({
      success: true,
      data: {
        created: created.length,
        skipped: skipped.length,
        skippedNames: skipped,
        total: positionsToImport.length,
        hierarchy: withHierarchy ? {
          ceoCreated: hierarchyBuilt.ceo,
          departmentHeadsCreated: hierarchyBuilt.deptHeads,
          membersCreated: hierarchyBuilt.members,
          totalDepartments: DEPARTMENT_HIERARCHY.length,
        } : undefined,
      },
    });
  } catch (error) {
    console.error("[Positions API] POST error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to import positions" },
      { status: 500 }
    );
  }
});
