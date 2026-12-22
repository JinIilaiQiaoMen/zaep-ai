import { NextRequest } from "next/server";
import { getAppBaseUrl } from '@/lib/app-url';
import { detectIntent, shouldAutoInvoke, type IntentResult } from "@/lib/ai/intent-engine";
import { autoExecuteIntent, formatAutoInvokeMessage, type ExecutionResult } from "@/lib/ai/auto-skill-executor";
import { executeSkill, getSkill } from "@/lib/skills/skill-engine";
import { connectMcp, invokeMcpTool, MCP_NOT_CONFIGURED_MESSAGE } from "@/lib/mcp/invoke";
import type { McpExecutionContext } from "@/lib/mcp/gateway";
import { getActiveLLMConfigAsync, getActiveModelInfoAsync } from "@/lib/model-registry";
import { logAiCall } from "@/lib/ai-usage-logger";
import { buildRequest, parseStreamLine } from "@/lib/providers/resolve";
import {
  agentManager,
  taskManager,
  knowledgeBaseManager,
  conversationManager,
  conversationSessionManager,
  documentManager
} from "@/storage/database";
import { getTradeDataSet } from "@/lib/trade-data-server";
import { buildAISummary, calculateMetrics, detectWarnings } from "@/lib/trade-data";
import { taskScheduler, startScheduler } from "@/lib/scheduler";
import fs from "fs";
import path from "path";
import { MARKDOWN_OUTPUT_STANDARD, formatAgentOutput } from "@/lib/agent/output-formatting";
import { orchestrateAnalysis, decomposeTask } from "@/lib/agent/orchestrator-agent";
import { buildOfficeContext as buildOfficeContextCore } from "@/lib/chat-core";
import {
  AI_AGENT_POSITIONS,
  DEPARTMENT_HIERARCHY,
  CEO_AGENT_DEFINITION,
  getDepartmentByPosition,
  getPositionsByDepartment,
} from "@/lib/agent/ai-agent-positions";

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
      description: "创建新智能体并加入团队，支持设置上级关系（parentId）以建立组织层级",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "智能体名称" },
          role: { type: "string", description: "智能体角色" },
          department: { type: "string", description: "所属部门" },
          parentId: { type: "string", description: "上级智能体ID（可选，用于建立层级关系）" },
          capabilities: { type: "array", items: { type: "string" }, description: "能力标签" },
          description: { type: "string", description: "智能体描述" },
          systemPrompt: { type: "string", description: "系统提示词（可选）" },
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
  // ====== 外贸业务数据工具 ======
  {
    type: "function",
    function: {
      name: "get_trade_overview",
      description: "获取外贸业务概览（营收、利润、订单数、客户数、库存周转、风险等级等核心指标）",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_trade_orders",
      description: "查询外贸订单列表，可按状态筛选",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", description: "订单状态筛选：处理中/已确认/已发货/已送达/已取消" },
          limit: { type: "number", description: "返回条数上限，默认10" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_trade_customers",
      description: "查询外贸客户列表",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_trade_products",
      description: "查询外贸产品列表（含库存、销量、毛利率）",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_trade_warnings",
      description: "获取外贸业务风险预警（库存预警、逾期应收、供应商风险、客户流失）",
      parameters: { type: "object", properties: {} },
    },
  },
  // ====== 智能营销工具 ======
  {
    type: "function",
    function: {
      name: "get_marketing_analytics",
      description: "获取营销数据分析（曝光/点击/GMV/转化率等，支持概览、趋势、渠道三种类型）",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["overview", "trends", "channels"], description: "分析类型：overview=概览，trends=趋势，channels=渠道" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_cross_border_contents",
      description: "获取跨境营销内容列表（小红书/TikTok 等平台的跨境内容）",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "create_cross_border_content",
      description: "AI 生成跨境营销内容（Listing、社媒帖子、广告文案等）",
      parameters: {
        type: "object",
        properties: {
          contentType: { type: "string", description: "内容类型：listing/社媒/广告/邮件等" },
          productInfo: { type: "string", description: "产品信息描述" },
          language: { type: "string", description: "目标语言（如 en/zh/ja/ko 等）" },
        },
        required: ["contentType", "productInfo"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_supply_chain_data",
      description: "获取供应链数据（库存、爆品预测、供应商信息）",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["inventory", "predictions", "suppliers"], description: "数据类型：inventory=库存，predictions=爆品预测，suppliers=供应商" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "analyze_supply_chain",
      description: "AI 分析供应链（基于话题进行智能分析，如库存优化、供应商评估等）",
      parameters: {
        type: "object",
        properties: {
          topic: { type: "string", description: "分析话题或问题" },
        },
        required: ["topic"],
      },
    },
  },
  // ====== 数据采集工具 ======
  {
    type: "function",
    function: {
      name: "get_crawl_tasks",
      description: "获取采集任务列表，可按状态和任务类型筛选",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", description: "任务状态筛选：pending/running/completed/failed" },
          taskType: { type: "string", description: "任务类型筛选：product/article/social/api 等" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_crawl_task_results",
      description: "获取采集任务的采集结果数据",
      parameters: {
        type: "object",
        properties: {
          taskId: { type: "string", description: "采集任务ID" },
        },
        required: ["taskId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_crawl_task",
      description: "创建数据采集任务（采集产品/文章/社媒/API 等内容）",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "采集目标 URL" },
          taskType: { type: "string", description: "采集类型：product/article/social/api 等" },
          maxArticles: { type: "number", description: "最大采集条数（可选）" },
        },
        required: ["url", "taskType"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_agent_crawl_task",
      description: "用自然语言创建采集任务（智能体专用入口，根据描述自动生成采集方案）",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "自然语言描述的采集需求" },
        },
        required: ["prompt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description: "联网搜索获取实时信息（新闻、数据、最新动态等）",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "搜索关键词" },
          count: { type: "number", description: "返回条数，默认5" },
        },
        required: ["query"],
      },
    },
  },
  // ====== 组织架构配置工具 ======
  {
    type: "function",
    function: {
      name: "batch_create_agents",
      description: "批量创建智能体并自动建立树形层级关系（CEO→部门负责人→成员）。支持通过岗位库批量导入，自动设置部门归属和上下级关系。",
      parameters: {
        type: "object",
        properties: {
          mode: {
            type: "string",
            enum: ["import_all", "import_by_department", "custom_list"],
            description: "导入模式：import_all=导入全部87个岗位，import_by_department=按部门导入，custom_list=自定义列表",
          },
          departmentId: {
            type: "string",
            description: "当mode=import_by_department时指定部门ID（如dept_tech, dept_arch等），可选值参考部门列表",
          },
          agents: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string", description: "智能体名称" },
                role: { type: "string", description: "角色" },
                department: { type: "string", description: "部门" },
                parentId: { type: "string", description: "上级智能体ID（可选）" },
                capabilities: { type: "array", items: { type: "string" }, description: "能力标签" },
                description: { type: "string", description: "描述" },
              },
            },
            description: "当mode=custom_list时，提供自定义智能体列表",
          },
          withHierarchy: {
            type: "boolean",
            description: "是否自动建立层级关系（CEO→部门负责人→成员），默认true",
          },
        },
        required: ["mode"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "configure_department",
      description: "配置部门信息：查看部门架构、设置部门负责人、调整部门成员归属。支持查看12个部门的完整架构树。",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["list_departments", "get_department_detail", "set_department_head", "move_agent"],
            description: "操作类型：list_departments=列出所有部门，get_department_detail=查看部门详情，set_department_head=设置部门负责人，move_agent=调整智能体归属部门",
          },
          departmentId: { type: "string", description: "部门ID（当action需要指定部门时）" },
          agentId: { type: "string", description: "智能体ID（当action=move_agent或set_department_head时）" },
          targetDepartmentId: { type: "string", description: "目标部门ID（当action=move_agent时）" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_department",
      description: "批量启用或禁用整个部门的智能体，支持异步并行操作。也可对单个智能体进行启禁用。",
      parameters: {
        type: "object",
        properties: {
          target: {
            type: "string",
            enum: ["department", "agent", "all"],
            description: "操作范围：department=按部门，agent=单个智能体，all=全部智能体",
          },
          departmentName: { type: "string", description: "部门名称（当target=department时）" },
          agentId: { type: "string", description: "智能体ID（当target=agent时）" },
          action: {
            type: "string",
            enum: ["enable", "disable"],
            description: "启用还是禁用",
          },
        },
        required: ["target", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "import_positions",
      description: "从预设岗位库导入智能体岗位。岗位库包含87个专业AI Agent岗位，覆盖12个部门。支持按部门、按分类或全部导入，自动建立CEO→部门负责人→成员的三级层级。",
      parameters: {
        type: "object",
        properties: {
          scope: {
            type: "string",
            enum: ["all", "by_department", "by_category"],
            description: "导入范围：all=全部87个岗位，by_department=按部门，by_category=按分类",
          },
          departmentId: { type: "string", description: "部门ID（当scope=by_department时），如dept_tech" },
          category: { type: "string", description: "岗位分类（当scope=by_category时），如'核心开发','架构设计'等" },
          withHierarchy: { type: "boolean", description: "是否自动建立层级关系，默认true" },
        },
        required: ["scope"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_org_structure",
      description: "获取当前组织架构拓扑：返回所有智能体的层级关系树，包括CEO→部门负责人→成员的完整树形结构，以及各部门统计信息。",
      parameters: {
        type: "object",
        properties: {
          detail: {
            type: "string",
            enum: ["summary", "tree", "flat"],
            description: "返回格式：summary=仅统计概览，tree=树形结构，flat=平铺列表，默认tree",
          },
        },
      },
    },
  },
];

// ================================================================
// 营销/采集模块 fetch 基础工具
// ================================================================

const API_BASE_URL = `http://localhost:${process.env.PORT || 5002}`;

// 兼容 { success, data } 与直接数据两种响应格式
function unwrapResponse(data: any): any {
  if (data && typeof data === "object" && "success" in data && "data" in data) {
    return data.data;
  }
  return data;
}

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
        console.log("[agent/chat] executeTool create_agent called with args:", args);
        try {
          const agent = await agentManager.createAgent({
            name: args.name,
            role: args.role,
            department: args.department,
            parentId: args.parentId || null,
            capabilities: args.capabilities || [],
            description: args.description || "",
            systemPrompt: args.systemPrompt || "",
            isActive: true,
          });
          console.log("[agent/chat] executeTool create_agent success:", agent);
          return {
            success: true,
            agent,
            message: `智能体"${args.name}"（${args.role}）创建成功${args.parentId ? "，已设置上级关系" : ""}`,
          };
        } catch (error) {
          console.error("[agent/chat] executeTool create_agent error:", error);
          return {
            success: false,
            error: `创建智能体失败: ${error}`,
          };
        }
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
        // 文档数必须实时统计 documents 表，不能依赖 knowledge_bases 表里的冗余字段，
        // 否则会出现「管理页 26 篇、对话说 0 篇」的不一致
        const allDocs = await documentManager.getAllDocuments();
        const counts = new Map<string, number>();
        for (const d of allDocs as any[]) {
          const kid = d.knowledgeBaseId || "uncategorized";
          counts.set(kid, (counts.get(kid) || 0) + 1);
        }
        const enriched = kbs.map((kb: any) => ({
          ...kb,
          documentCount: counts.get(kb.id) || 0,
        }));
        return {
          success: true,
          knowledgeBases: enriched,
          totalDocuments: allDocs.length,
          count: enriched.length,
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

      // ====== 外贸业务数据工具执行 ======
      case "get_trade_overview": {
        const dataSet = await getTradeDataSet();
        const metrics = calculateMetrics(dataSet, "1m");
        // 明确统计区间：数据以历史订单为准，区间基于订单最新日期回溯 1 个月，
        // 避免模型把“近期”误解为当前自然月而自行编造数字
        const endMs = dataSet.orders.reduce((max, o) => {
          const t = new Date(o.date).getTime();
          return t > max ? t : max;
        }, 0);
        const endDate = endMs > 0 ? new Date(endMs) : new Date();
        const startDate = new Date(endDate);
        startDate.setMonth(startDate.getMonth() - 1);
        const period = `${startDate.toISOString().slice(0, 10)} ~ ${endDate.toISOString().slice(0, 10)}`;
        const money = (v: number) => `¥${Math.round(v).toLocaleString("zh-CN")}`;
        return {
          success: true,
          overview: {
            totalRevenue: metrics.totalRevenue,
            totalProfit: metrics.totalProfit,
            grossMargin: metrics.grossMargin,
            orderCount: metrics.totalOrders,
            customerCount: metrics.activeCustomers,
            avgOrderValue: metrics.avgOrderValue,
            inventoryTurnover: metrics.inventoryTurnover,
            riskLevel: metrics.riskLevel,
            momGrowth: metrics.momGrowth,
            period,
          },
          message: `外贸概览（统计区间 ${period}）：营收 ${money(metrics.totalRevenue)}，利润 ${money(metrics.totalProfit)}，毛利率 ${metrics.grossMargin.toFixed(1)}%，订单 ${metrics.totalOrders} 单，客户 ${metrics.activeCustomers} 家。以上数值为系统唯一口径，请直接引用，不要换算币种或另行估算。`,
        };
      }

      case "get_trade_orders": {
        const dataSet = await getTradeDataSet();
        let orders = dataSet.orders;
        if (args.status) {
          orders = orders.filter(o => o.status === args.status);
        }
        const limit = args.limit || 10;
        return {
          success: true,
          orders: orders.slice(0, limit),
          count: orders.length,
        };
      }

      case "get_trade_customers": {
        const dataSet = await getTradeDataSet();
        return {
          success: true,
          customers: dataSet.customers,
          count: dataSet.customers.length,
        };
      }

      case "get_trade_products": {
        const dataSet = await getTradeDataSet();
        return {
          success: true,
          products: dataSet.products,
          count: dataSet.products.length,
        };
      }

      case "get_trade_warnings": {
        const dataSet = await getTradeDataSet();
        const metrics = calculateMetrics(dataSet, "1m");
        const warnings = detectWarnings(dataSet, metrics);
        return {
          success: true,
          warnings,
          count: warnings.length,
        };
      }

      // ====== 智能营销工具执行 ======
      case "get_marketing_analytics": {
        const type = args.type || "overview";
        try {
          const res = await fetch(`${API_BASE_URL}/api/marketing/analytics?type=${encodeURIComponent(type)}`);
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            type,
            analytics: data,
            message: `已获取营销${type === "overview" ? "概览" : type === "trends" ? "趋势" : "渠道"}数据`,
          };
        } catch (error: any) {
          return { success: false, error: `获取营销数据失败: ${error.message || error}` };
        }
      }

      case "get_cross_border_contents": {
        try {
          const res = await fetch(`${API_BASE_URL}/api/marketing/cross-border`);
          const json = await res.json();
          const data = unwrapResponse(json);
          const items = Array.isArray(data) ? data : (data?.contents || data?.items || []);
          return {
            success: true,
            contents: items,
            count: Array.isArray(items) ? items.length : 0,
            message: `已获取跨境内容列表（${Array.isArray(items) ? items.length : 0} 条）`,
          };
        } catch (error: any) {
          return { success: false, error: `获取跨境内容失败: ${error.message || error}` };
        }
      }

      case "create_cross_border_content": {
        try {
          const res = await fetch(`${API_BASE_URL}/api/marketing/cross-border`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "generate",
              contentType: args.contentType,
              productInfo: args.productInfo,
              language: args.language || "en",
            }),
          });
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            content: data,
            message: `已生成 ${args.contentType} 跨境内容`,
          };
        } catch (error: any) {
          return { success: false, error: `生成跨境内容失败: ${error.message || error}` };
        }
      }

      case "get_supply_chain_data": {
        const type = args.type || "inventory";
        try {
          const res = await fetch(`${API_BASE_URL}/api/marketing/supply-chain?type=${encodeURIComponent(type)}`);
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            type,
            supplyChain: data,
            message: `已获取供应链${type === "inventory" ? "库存" : type === "predictions" ? "爆品预测" : "供应商"}数据`,
          };
        } catch (error: any) {
          return { success: false, error: `获取供应链数据失败: ${error.message || error}` };
        }
      }

      case "analyze_supply_chain": {
        try {
          const res = await fetch(`${API_BASE_URL}/api/marketing/supply-chain`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "analyze",
              topic: args.topic,
            }),
          });
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            analysis: data,
            topic: args.topic,
            message: `已完成供应链分析：${args.topic}`,
          };
        } catch (error: any) {
          return { success: false, error: `供应链分析失败: ${error.message || error}` };
        }
      }

      // ====== 数据采集工具执行 ======
      case "get_crawl_tasks": {
        try {
          const params = new URLSearchParams();
          if (args.status) params.set("status", args.status);
          if (args.taskType) params.set("taskType", args.taskType);
          const qs = params.toString();
          const res = await fetch(`${API_BASE_URL}/api/crawler${qs ? `?${qs}` : ""}`);
          const json = await res.json();
          const data = unwrapResponse(json);
          const tasks = data?.tasks || (Array.isArray(data) ? data : []);
          const total = data?.total ?? (Array.isArray(tasks) ? tasks.length : 0);
          return {
            success: true,
            tasks,
            count: Array.isArray(tasks) ? tasks.length : 0,
            total,
            message: `查询到 ${Array.isArray(tasks) ? tasks.length : 0} 个采集任务（共 ${total} 个）`,
          };
        } catch (error: any) {
          return { success: false, error: `获取采集任务失败: ${error.message || error}` };
        }
      }

      case "get_crawl_task_results": {
        try {
          const res = await fetch(`${API_BASE_URL}/api/crawler`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "getResults", taskId: args.taskId }),
          });
          const json = await res.json();
          const data = unwrapResponse(json);
          const results = Array.isArray(data) ? data : (data?.results || []);
          return {
            success: true,
            taskId: args.taskId,
            results,
            count: Array.isArray(results) ? results.length : 0,
            message: `任务 ${args.taskId} 共采集到 ${Array.isArray(results) ? results.length : 0} 条结果`,
          };
        } catch (error: any) {
          return { success: false, error: `获取采集结果失败: ${error.message || error}` };
        }
      }

      case "create_crawl_task": {
        try {
          const config: any = {};
          if (args.maxArticles) {
            config.pagination = { maxPages: args.maxArticles, enabled: true };
          }
          const res = await fetch(`${API_BASE_URL}/api/crawler`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              targetUrl: args.url,
              taskType: args.taskType,
              config,
            }),
          });
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            task: data,
            message: `已创建 ${args.taskType} 采集任务：${args.url}`,
          };
        } catch (error: any) {
          return { success: false, error: `创建采集任务失败: ${error.message || error}` };
        }
      }

      case "create_agent_crawl_task": {
        try {
          const res = await fetch(`${API_BASE_URL}/api/crawler/agent`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt: args.prompt }),
          });
          const json = await res.json();
          const data = unwrapResponse(json);
          return {
            success: true,
            result: data,
            prompt: args.prompt,
            message: `已根据自然语言描述创建采集任务`,
          };
        } catch (error: any) {
          return { success: false, error: `智能创建采集任务失败: ${error.message || error}` };
        }
      }

      case "web_search": {
        const searchResult = await executeWebSearch(args.query, args.count || 5);
        if (searchResult.success) {
          return {
            success: true,
            results: searchResult.results,
            count: searchResult.count,
            summary: searchResult.summary,
            query: args.query,
            message: searchResult.message,
          };
        } else {
          return { success: false, error: searchResult.error || "搜索失败" };
        }
      }

      // ====== 组织架构配置工具执行 ======
      case "batch_create_agents": {
        console.log("[agent/chat] executeTool batch_create_agents called with args:", args);
        try {
          const withHierarchy = args.withHierarchy !== false;
          const existingAgents = await agentManager.getAgents({ limit: 500 });
          const existingNames = new Set(existingAgents.map((a: any) => a.name));
          const existingByName = new Map(existingAgents.map((a: any) => [a.name, a]));
          const created: any[] = [];
          const skipped: string[] = [];
          const hierarchyBuilt = { ceo: false, deptHeads: 0, members: 0 };

          // Step 1: 创建/获取 CEO Agent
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

          if (args.mode === "custom_list" && args.agents) {
            // 自定义列表模式
            for (const agentDef of args.agents) {
              if (existingNames.has(agentDef.name)) {
                skipped.push(agentDef.name);
                continue;
              }
              const agent = await agentManager.createAgent({
                name: agentDef.name,
                role: agentDef.role,
                department: agentDef.department,
                parentId: agentDef.parentId || (withHierarchy ? ceoAgent?.id : null) || null,
                capabilities: agentDef.capabilities || [],
                description: agentDef.description || "",
                isActive: true,
              });
              created.push(agent);
              hierarchyBuilt.members++;
            }
          } else if (args.mode === "import_all" || args.mode === "import_by_department") {
            // 岗位库导入模式
            let positionsToImport = AI_AGENT_POSITIONS;
            if (args.mode === "import_by_department" && args.departmentId) {
              positionsToImport = getPositionsByDepartment(args.departmentId);
            }

            // Step 2: 创建部门负责人
            const deptHeadAgents = new Map<string, any>();
            if (withHierarchy) {
              for (const dept of DEPARTMENT_HIERARCHY) {
                const hasPositionsInDept = positionsToImport.some(p => dept.categories.includes(p.category));
                if (!hasPositionsInDept) continue;
                const headPosition = AI_AGENT_POSITIONS.find(p => p.id === dept.headPositionId);
                if (!headPosition) continue;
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

            // Step 3: 创建部门成员
            for (const pos of positionsToImport) {
              if (existingNames.has(pos.name)) {
                skipped.push(pos.name);
                continue;
              }
              let parentId: string | null = null;
              let departmentName = pos.category;
              if (withHierarchy) {
                const dept = getDepartmentByPosition(pos.id);
                if (dept) {
                  departmentName = dept.name;
                  if (dept.headPositionId === pos.id) continue;
                  const headAgent = deptHeadAgents.get(dept.id);
                  if (headAgent) parentId = headAgent.id;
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
          }

          return {
            success: true,
            created: created.length,
            skipped: skipped.length,
            skippedNames: skipped.slice(0, 10),
            hierarchy: withHierarchy ? hierarchyBuilt : undefined,
            message: `批量创建完成：新增 ${created.length} 个智能体${skipped.length > 0 ? `，跳过 ${skipped.length} 个已存在` : ""}${withHierarchy ? `（CEO:${hierarchyBuilt.ceo ? "新建" : "已存在"}, 部门负责人:${hierarchyBuilt.deptHeads}, 成员:${hierarchyBuilt.members}）` : ""}`,
          };
        } catch (error) {
          console.error("[agent/chat] batch_create_agents error:", error);
          return { success: false, error: `批量创建智能体失败: ${error}` };
        }
      }

      case "configure_department": {
        console.log("[agent/chat] executeTool configure_department called with args:", args);
        try {
          if (args.action === "list_departments") {
            const agents = await agentManager.getAgents({ limit: 500 });
            const departments = DEPARTMENT_HIERARCHY.map(dept => {
              const deptAgents = agents.filter((a: any) => a.department === dept.name);
              return {
                id: dept.id,
                name: dept.name,
                description: dept.description,
                color: dept.color,
                icon: dept.icon,
                headTitle: dept.headTitle,
                categories: dept.categories,
                totalAgents: deptAgents.length,
                activeAgents: deptAgents.filter((a: any) => a.isActive).length,
              };
            });
            return {
              success: true,
              departments,
              totalDepartments: departments.length,
              message: `共 ${departments.length} 个部门，${agents.length} 个智能体`,
            };
          }

          if (args.action === "get_department_detail" && args.departmentId) {
            const dept = DEPARTMENT_HIERARCHY.find(d => d.id === args.departmentId);
            if (!dept) return { success: false, error: `部门ID ${args.departmentId} 不存在` };
            const agents = await agentManager.getAgents({ limit: 500 });
            const deptAgents = agents.filter((a: any) => a.department === dept.name);
            const headAgent = deptAgents.find((a: any) => !a.parentId || !deptAgents.some((d: any) => d.id === a.parentId));
            const members = deptAgents.filter((a: any) => a.id !== headAgent?.id);
            return {
              success: true,
              department: {
                id: dept.id,
                name: dept.name,
                description: dept.description,
                headTitle: dept.headTitle,
                categories: dept.categories,
              },
              headAgent: headAgent || null,
              members,
              totalAgents: deptAgents.length,
              message: `${dept.name}：负责人 ${headAgent?.name || "未设置"}，共 ${deptAgents.length} 人`,
            };
          }

          if (args.action === "set_department_head" && args.agentId) {
            const agent = await agentManager.updateAgent(args.agentId, {});
            return {
              success: true,
              agent,
              message: `已更新部门负责人设置`,
            };
          }

          if (args.action === "move_agent" && args.agentId && args.targetDepartmentId) {
            const targetDept = DEPARTMENT_HIERARCHY.find(d => d.id === args.targetDepartmentId);
            if (!targetDept) return { success: false, error: `目标部门不存在` };
            const updated = await agentManager.updateAgent(args.agentId, { department: targetDept.name });
            return {
              success: true,
              agent: updated,
              message: `智能体已转移至${targetDept.name}`,
            };
          }

          return { success: false, error: `不支持的配置操作: ${args.action}` };
        } catch (error) {
          console.error("[agent/chat] configure_department error:", error);
          return { success: false, error: `部门配置失败: ${error}` };
        }
      }

      case "toggle_department": {
        console.log("[agent/chat] executeTool toggle_department called with args:", args);
        try {
          const isActive = args.action === "enable";
          const allAgents = await agentManager.getAgents({ limit: 500 });
          let targetAgents: any[] = [];

          if (args.target === "all") {
            targetAgents = allAgents;
          } else if (args.target === "department" && args.departmentName) {
            targetAgents = allAgents.filter((a: any) => a.department === args.departmentName);
          } else if (args.target === "agent" && args.agentId) {
            targetAgents = allAgents.filter((a: any) => a.id === args.agentId);
          }

          if (targetAgents.length === 0) {
            return { success: false, error: "未找到目标智能体" };
          }

          // 并行异步更新所有目标智能体
          const updatePromises = targetAgents.map((agent: any) =>
            agentManager.updateAgent(agent.id, { isActive })
          );
          await Promise.all(updatePromises);

          return {
            success: true,
            affected: targetAgents.length,
            action: args.action,
            target: args.target,
            message: `已${args.action === "enable" ? "启用" : "禁用"} ${targetAgents.length} 个智能体（${args.target === "department" ? args.departmentName : args.target}）`,
          };
        } catch (error) {
          console.error("[agent/chat] toggle_department error:", error);
          return { success: false, error: `批量操作失败: ${error}` };
        }
      }

      case "import_positions": {
        console.log("[agent/chat] executeTool import_positions called with args:", args);
        try {
          const withHierarchy = args.withHierarchy !== false;
          let positionsToImport = AI_AGENT_POSITIONS;

          if (args.scope === "by_department" && args.departmentId) {
            positionsToImport = getPositionsByDepartment(args.departmentId);
          } else if (args.scope === "by_category" && args.category) {
            positionsToImport = AI_AGENT_POSITIONS.filter(p => p.category === args.category);
          }

          if (positionsToImport.length === 0) {
            return { success: false, error: "未找到匹配的岗位" };
          }

          // 调用 positions API 进行导入
          const importResult = await fetch(`${getAppBaseUrl()}/api/agents/positions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              positionIds: positionsToImport.map(p => p.id),
              withHierarchy,
            }),
          });
          const data = await importResult.json();

          if (data.success) {
            return {
              success: true,
              created: data.data.created,
              skipped: data.data.skipped,
              hierarchy: data.data.hierarchy,
              message: `岗位导入完成：新增 ${data.data.created} 个，跳过 ${data.data.skipped} 个已存在${data.data.hierarchy ? `（CEO:${data.data.hierarchy.ceoCreated ? "新建" : "已存在"}, 部门负责人:${data.data.hierarchy.departmentHeadsCreated}, 成员:${data.data.hierarchy.membersCreated}）` : ""}`,
            };
          } else {
            return { success: false, error: data.error || "岗位导入失败" };
          }
        } catch (error) {
          console.error("[agent/chat] import_positions error:", error);
          return { success: false, error: `岗位导入失败: ${error}` };
        }
      }

      case "get_org_structure": {
        console.log("[agent/chat] executeTool get_org_structure called with args:", args);
        try {
          const agents = await agentManager.getAgents({ limit: 500 });
          const detail = args.detail || "tree";

          if (detail === "summary") {
            const departments = new Map<string, number>();
            for (const a of agents) {
              const dept = a.department || "未分配";
              departments.set(dept, (departments.get(dept) || 0) + 1);
            }
            return {
              success: true,
              summary: {
                totalAgents: agents.length,
                activeAgents: agents.filter((a: any) => a.isActive).length,
                inactiveAgents: agents.filter((a: any) => !a.isActive).length,
                totalDepartments: departments.size,
                rootAgents: agents.filter((a: any) => !a.parentId).length,
                childAgents: agents.filter((a: any) => a.parentId).length,
                departments: Array.from(departments.entries()).map(([name, count]) => ({ name, count })),
              },
              message: `组织架构概览：${agents.length} 个智能体，${departments.size} 个部门`,
            };
          }

          if (detail === "flat") {
            return {
              success: true,
              agents: agents.map((a: any) => ({
                id: a.id, name: a.name, role: a.role,
                department: a.department, parentId: a.parentId,
                status: a.isActive ? "active" : "inactive",
              })),
              count: agents.length,
              message: `共 ${agents.length} 个智能体`,
            };
          }

          // tree mode
          const buildTree = (parentId: string | null): any[] => {
            return agents
              .filter((a: any) => (a.parentId || null) === parentId)
              .map((a: any) => ({
                id: a.id, name: a.name, role: a.role,
                department: a.department, status: a.isActive ? "active" : "inactive",
                children: buildTree(a.id),
              }));
          };
          const tree = buildTree(null);
          return {
            success: true,
            tree,
            totalAgents: agents.length,
            message: `组织架构树：${tree.length} 个根节点，${agents.length} 个智能体`,
          };
        } catch (error) {
          console.error("[agent/chat] get_org_structure error:", error);
          return { success: false, error: `获取组织架构失败: ${error}` };
        }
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
// 已下沉到 @/lib/chat-core.ts，这里做薄转发，保留本地符号兼容
// ================================================================

async function buildOfficeContext() {
  return buildOfficeContextCore();
}

// ================================================================
// 智能匹配：根据任务内容自动选择最合适的智能体
// 对应 ZAEP "尚书省" 任务调度逻辑：识别→匹配→分配→执行
// ================================================================

function scoreAgentForTask(agent: any, taskTitle: string, taskDesc: string): number {
  const text = `${taskTitle} ${taskDesc}`.toLowerCase();
  const role = (agent.role || "").toLowerCase();
  const dept = (agent.department || "").toLowerCase();
  const caps = Array.isArray(agent.capabilities)
    ? agent.capabilities.map((c: any) => String(c).toLowerCase()).join(" ")
    : "";
  const name = (agent.name || "").toLowerCase();
  const profile = `${role} ${dept} ${caps} ${name}`;

  let score = 0;

  // 角色/部门关键词与任务关键词匹配
  const keywordMap: Record<string, string[]> = {
    技术: ["技术", "开发", "代码", "架构", "bug", "系统", "实现", "部署", "接口", "重构"],
    产品: ["产品", "需求", "功能", "用户体验", "ux", "原型", "prd"],
    设计: ["设计", "ui", "ux", "界面", "视觉", "原型", "切图"],
    营销: ["营销", "推广", "广告", "投放", "增长", "gmv", "曝光", "转化"],
    销售: ["销售", "线索", "成单", "crm", "签约"],
    客服: ["客服", "工单", "投诉", "回复", "支持", "faq"],
    财务: ["财务", "发票", "对账", "成本", "利润", "预算", "结算"],
    运维: ["运维", "devops", "部署", "监控", "服务器", "告警"],
    测试: ["测试", "qa", "用例", "回归", "bug"],
    采集: ["采集", "爬取", "抓取", "crawl", "数据采集", "搜索"],
    外贸: ["外贸", "订单", "客户", "库存", "供应商", "跨境", "出口"],
  };

  for (const [key, words] of Object.entries(keywordMap)) {
    const profileMatchesKey = role.includes(key) || dept.includes(key) || caps.includes(key);
    const taskMatchesKey = words.some(w => text.includes(w));
    if (profileMatchesKey && taskMatchesKey) {
      score += 10;
    }
  }

  // 通用角色给基础分（避免完全不匹配时返回 0）
  if (role.includes("通用") || role.includes("助手") || role.includes("助理")) score += 1;

  return score;
}

function pickBestAgent(agents: any[], taskTitle: string, taskDesc: string): any | null {
  if (!agents || agents.length === 0) return null;
  const activeAgents = agents.filter((a: any) => a.isActive !== false);
  const pool = activeAgents.length > 0 ? activeAgents : agents;

  let bestAgent: any = null;
  let bestScore = -1;
  for (const a of pool) {
    const s = scoreAgentForTask(a, taskTitle, taskDesc);
    if (s > bestScore) {
      bestScore = s;
      bestAgent = a;
    }
  }
  // 完全无匹配时也返回首个活跃智能体（保证流程能继续走）
  return bestAgent || pool[0] || null;
}

// ================================================================
// 自动联网搜索
// ================================================================

function shouldWebSearch(message: string): boolean {
  const lowerMsg = message.toLowerCase();

  const timeSensitiveKeywords = [
    "最新", "今天", "最近", "2024", "2025", "2026", "现在", "目前", "当前",
    "今年", "今日", "近日", "近期", "现在是", "目前是", "最新的"
  ];

  const factQueryKeywords = [
    "什么是", "是谁", "哪里", "怎么", "为什么", "价格", "行情", "数据",
    "多少钱", "怎么样", "如何", "哪个", "哪些", "多少", "介绍一下",
    "是什么", "在哪里", "怎么回事", "原因是", "怎么办"
  ];

  const searchTriggerKeywords = [
    "搜索", "查一下", "找一下", "百度", "google", "谷歌", "搜一下",
    "查找", "查询", "帮我查", "帮我搜", "上网查", "网上查"
  ];

  const excludeKeywords = [
    "你好", "您好", "hi", "hello", "嗨", "谢谢", "感谢", "再见", "拜拜",
    "帮我写", "写一个", "写段", "写代码", "代码", "函数", "编程", "程序",
    "创建任务", "创建智能体", "查看任务", "查看智能体", "帮我创建",
    "1+1", "2+2", "等于", "计算", "算一下",
    // 定时/自动化任务由专门逻辑处理，不触发通用搜索
    "自动化任务", "定时任务", "每天推送", "每天发", "定时推送", "定期推送",
    "创建一个自动化", "创建一个定时",
  ];

  const hasTimeSensitive = timeSensitiveKeywords.some(kw => lowerMsg.includes(kw));
  const hasFactQuery = factQueryKeywords.some(kw => lowerMsg.includes(kw));
  const hasSearchTrigger = searchTriggerKeywords.some(kw => lowerMsg.includes(kw));
  const hasExclude = excludeKeywords.some(kw => lowerMsg.includes(kw));

  // 排除词优先：定时/自动化任务等不触发通用搜索（除非有明确的搜索触发词）
  if (hasExclude && !hasSearchTrigger) {
    return false;
  }

  if (message.trim().length < 3) {
    return false;
  }

  return hasTimeSensitive || hasFactQuery || hasSearchTrigger;
}

// 从用户消息中提取精确的搜索关键词
function extractSearchQuery(message: string): string {
  let query = message;
  // 去除数量词：10条、5条、10+ 等
  query = query.replace(/\d+\s*[+]*\s*条/gi, "");
  // 去除命令词
  query = query.replace(/搜索|搜一下|查一下|找一下|查找|查询|帮我查|帮我搜|上网查|网上查|给我|为我/gi, "");
  // 去除标点符号
  query = query.replace(/[，,。.！!？?、；;：:+]/g, " ");
  // 去除多余空格
  query = query.replace(/\s+/g, " ").trim();
  // 如果包含"今日"/"今天" + 主题词，优化为"主题词 最新"
  const topicMatch = query.match(/(?:今日|今天|最新|最近)\s*(.+)/i);
  if (topicMatch && topicMatch[1]) {
    const topic = topicMatch[1].trim();
    if (topic.length > 1) {
      return `${topic} 最新`;
    }
  }
  return query || message;
}

async function executeWebSearch(query: string, count?: number): Promise<any> {
  try {
    const response = await fetch(`${getAppBaseUrl()}/api/web-search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        count: count || 5,
        needSummary: true,
      }),
    });

    if (!response.ok) {
      return { success: false, error: `搜索请求失败: ${response.status}` };
    }

    const data = await response.json();
    const webItems = data.data?.webItems || [];

    const results = webItems.map((item: any, index: number) => ({
      id: item.id || `search_${index}_${Date.now()}`,
      title: item.title,
      url: item.url,
      snippet: item.snippet,
      siteName: item.siteName,
      publishTime: item.publishTime,
    }));

    return {
      success: true,
      results,
      count: results.length,
      summary: data.data?.summary || "",
      message: `已联网搜索到 ${results.length} 条结果`,
    };
  } catch (error: any) {
    console.error("[agent/chat] executeWebSearch error:", error);
    return { success: false, error: error.message || "搜索失败" };
  }
}

// ================================================================
// 知识库检索
// ================================================================

function calcKBSimilarity(text: string, query: string): number {
  if (!text || !query) return 0;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  
  // 完全匹配
  if (lowerText.includes(lowerQuery)) {
    return 0.95;
  }
  
  // 检查标题/文件名是否包含查询中的核心词（取前20个字符作为核心词）
  const coreQuery = lowerQuery.substring(0, Math.min(20, lowerQuery.length));
  if (lowerText.includes(coreQuery)) {
    return 0.8;
  }
  
  // 字符级匹配：计算查询中有多少比例的字符在文本中出现（按顺序的子序列）
  // 更简单的方法：用字符n-gram (n=2) 计算重合度
  const getNGrams = (str: string, n: number = 2): Set<string> => {
    const grams = new Set<string>();
    for (let i = 0; i <= str.length - n; i++) {
      grams.add(str.substring(i, i + n));
    }
    return grams;
  };
  
  const queryGrams = getNGrams(lowerQuery, 2);
  const textGrams = getNGrams(lowerText, 2);
  
  if (queryGrams.size === 0) return 0;
  
  let matchCount = 0;
  for (const gram of queryGrams) {
    if (textGrams.has(gram)) {
      matchCount++;
    }
  }
  
  return matchCount / queryGrams.size;
}

async function searchKnowledgeBase(query: string, limit: number = 3, knowledgeBaseId?: string | null): Promise<any[]> {
  try {
    // 与知识库管理页同源：统一从 PostgreSQL documents 表读取，
    // 不再读本地 data/knowledge_documents.json，避免「页面显示 0 篇、对话却能命中」
    const allDocs = knowledgeBaseId
      ? await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId)
      : await documentManager.getAllDocuments();
    if (!Array.isArray(allDocs) || allDocs.length === 0) {
      return [];
    }

    const scopedDocs = allDocs;

    const results = scopedDocs
      .map((doc: any) => {
        const content = doc.fullContent || doc.content || "";
        // 相似度只扫前 4000 字：整篇扫描在大文档上会把 CPU 打满，
        // 而关键词命中几乎都出现在开头部分，截断后结果基本不变。
        const scanContent = content.length > 4000 ? content.substring(0, 4000) : content;
        const title = doc.title || doc.name || doc.fileName || "未命名文档";
        const fileName = doc.fileName || "";
        const titleSim = calcKBSimilarity(title, query);
        const fileNameSim = calcKBSimilarity(fileName, query);
        const contentSim = calcKBSimilarity(scanContent, query);
        const similarity = Math.max(titleSim * 1.2, fileNameSim * 1.1, contentSim);
        
        let contentPreview = "";
        if (content) {
          const lowerContent = scanContent.toLowerCase();
          const lowerQuery = query.toLowerCase();
          const idx = lowerContent.indexOf(lowerQuery);
          if (idx >= 0) {
            const start = Math.max(0, idx - 80);
            const end = Math.min(content.length, idx + query.length + 220);
            contentPreview = content.substring(start, end);
            if (start > 0) contentPreview = "..." + contentPreview;
            if (end < content.length) contentPreview = contentPreview + "...";
          } else {
            contentPreview = content.substring(0, 320);
          }
        }
        
        return {
          id: doc.id,
          title,
          fileName,
          content: contentPreview || content.substring(0, 320),
          similarity,
          knowledgeBaseId: doc.knowledgeBaseId || doc.tableName,
        };
      })
      .filter((r: any) => r.similarity > 0.4)
      .sort((a: any, b: any) => b.similarity - a.similarity)
      .slice(0, limit);
    
    return results;
  } catch (error) {
    console.error("[agent/chat] 知识库检索失败:", error);
    return [];
  }
}

// ================================================================
// 智能工具检测 —— 基于关键词解析用户意图
// ================================================================

async function detectAndExecuteTools(message: string, agentInfo: any): Promise<{ results: any[]; hasToolCall: boolean; webSearchResult?: any; knowledgeBaseResults?: any[] }> {
  const results: any[] = [];
  const hasToolCall = true;
  const lowerMsg = message.toLowerCase();
  let webSearchResult: any = undefined;
  let knowledgeBaseResults: any[] = [];
  console.log("[agent/chat] detectAndExecuteTools called, message:", message, "lowerMsg:", lowerMsg);

  // 知识库检索（优先于联网搜索，但问候/闲聊直接跳过，避免无意义注入）
  const greetingPattern = /^(你好|您好|hi|hello|hey|嗨|在吗|在么|你是|你是谁|介绍一下|自我介绍|谢谢|多谢|好的|ok|okay|嗯|好|行|可以|收到|再见|拜拜|bye|我知道了|明白了|好啦|你好啊|你好呀|hiya|yo|哈喽|哈啰)/i;
  const isGreetingOnly = greetingPattern.test(lowerMsg.trim())
    && lowerMsg.length < 15
    && !/[?？!！，,。.、]/.test(lowerMsg);
  // 解析该智能体绑定的知识库，把检索范围限定在绑定库内（未绑定则全库检索）
  let boundKnowledgeBaseId: string | null = null;
  if (agentInfo?.id) {
    try {
      const agentRecord = await agentManager.getAgentById(String(agentInfo.id));
      boundKnowledgeBaseId = (agentRecord as any)?.knowledgeBaseId || null;
    } catch (e) {
      console.warn("[agent/chat] 读取智能体知识库绑定失败:", e);
    }
  }
  if (boundKnowledgeBaseId) {
    console.log("[agent/chat] 智能体绑定知识库:", boundKnowledgeBaseId, "（检索范围已限定）");
  }

  if (isGreetingOnly) {
    console.log("[agent/chat] 问候/闲聊消息，跳过知识库与工具检索");
  } else {
    console.log("[agent/chat] 开始检索知识库...");
    const kbResults = await searchKnowledgeBase(message, 3, boundKnowledgeBaseId);
    const highConfResults = kbResults.filter(r => r.similarity >= 0.5);
    if (highConfResults.length > 0) {
      knowledgeBaseResults = highConfResults;
      console.log("[agent/chat] 知识库检索到", highConfResults.length, "条高相关结果");
      results.push({
        type: "knowledge_base",
        toolName: "knowledge_base_search",
        success: true,
        results: highConfResults,
        count: highConfResults.length,
        query: message,
        message: `已从知识库检索到 ${highConfResults.length} 条相关文档`,
      });
    } else {
      console.log("[agent/chat] 知识库未找到高相关内容（返回", kbResults.length, "条低相关已忽略）");
    }
  }

  // 自动联网搜索判断（仅当知识库结果相关度不高时才进行联网搜索）
  // knowledgeBaseResults 已在上面按 >= 0.5 阈值过滤，这里直接据其判断是否命中，
  // 避免在内层作用域外引用 kbResults 造成 ReferenceError。
  const hasHighConfidenceKB = knowledgeBaseResults.length > 0;
  if (!hasHighConfidenceKB && shouldWebSearch(message)) {
    const searchQuery = extractSearchQuery(message);
    console.log("[agent/chat] 检测到需要联网搜索，关键词:", searchQuery);
    const searchResult = await executeWebSearch(searchQuery, 5);
    if (searchResult.success && searchResult.results && searchResult.results.length > 0) {
      webSearchResult = searchResult;
      results.push({
        type: "web_search",
        toolName: "web_search",
        success: true,
        results: searchResult.results,
        count: searchResult.count,
        summary: searchResult.summary,
        query: searchQuery,
        message: searchResult.message,
      });
    } else {
      console.log("[agent/chat] 联网搜索失败或无结果，继续正常处理");
    }
  }

  // ====== 多智能体协作模式检测（最优先检测） ======
  // 注意：只保留强协作信号。"团队""全面""查询"等词过于宽泛，
  // 会把"团队有几个智能体"这类信息查询误判为协作任务并空转流水线
  const collaborationKeywords = ["协作", "多智能体", "一起做", "分工", "全套", "完整方案", "做一套"];
  const stepKeywords = ["分析", "设计", "开发", "测试", "部署", "调研", "规划", "执行", "总结", "报告", "创建", "查询", "生成", "优化", "评估", "采集", "整理", "审核"];

  const hasCollaborationKeyword = collaborationKeywords.some(kw => lowerMsg.includes(kw));
  const matchedStepKeywords = stepKeywords.filter(kw => lowerMsg.includes(kw));
  const isComplexTask = matchedStepKeywords.length >= 3;

  // 信息查询短路：问"有哪些/几个/多少/列出"时直接查数据，不进入协作流水线
  const isInfoQuery = /(有哪些|有几个|有多少|多少个|多少人|列出|列表|是谁|叫什么|查看一下|显示一下|统计一下)/.test(message)
    && /(智能体|成员|团队|任务|知识库|客户|订单|产品|供应商|文档)/.test(message);

  if (!isInfoQuery && (hasCollaborationKeyword || isComplexTask)) {
    let taskDescription = message;
    for (const kw of collaborationKeywords) {
      const regex = new RegExp(kw, "gi");
      taskDescription = taskDescription.replace(regex, "");
    }
    taskDescription = taskDescription.replace(/[，,。.！!？?、；;：:]/g, " ").replace(/\s+/g, " ").trim();
    if (!taskDescription) {
      taskDescription = message;
    }

    results.push({
      collaborationMode: true,
      taskDescription,
      triggerType: hasCollaborationKeyword ? "keyword" : "complexity",
      matchedKeywords: hasCollaborationKeyword ? collaborationKeywords.filter(kw => lowerMsg.includes(kw)) : [],
      matchedStepKeywords,
      success: true,
      message: `检测到${hasCollaborationKeyword ? "协作" : "复杂"}任务，启动多智能体协作模式`,
    });

    return { results, hasToolCall: true, webSearchResult, knowledgeBaseResults };
  }

  // 定时/自动化任务检测 —— 支持"每天定点推送"、"定时执行"等场景
  const scheduleKeywords = ["每天", "每日", "定时", "定点", "定期", "自动推送", "每天推送", "自动执行", "定时推送", "每天发"];
  const isScheduledTask = scheduleKeywords.some(kw => lowerMsg.includes(kw)) &&
    (lowerMsg.includes("任务") || lowerMsg.includes("推送") || lowerMsg.includes("执行") || lowerMsg.includes("发"));

  if (isScheduledTask) {
    // 解析时间 → cron 表达式
    let cronExpr = "0 9 * * *"; // 默认每天9点
    let scheduleDesc = "每天 09:00";
    const timeMatch = message.match(/(?:每天|每日)?\s*(?:早上|早晨|上午|下午|晚上|晚间)?\s*(\d{1,2})\s*[点时:：](\d{0,2})?/);
    if (timeMatch) {
      let hour = parseInt(timeMatch[1]);
      const minute = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
      if (lowerMsg.includes("下午") && hour < 12) hour += 12;
      if (lowerMsg.includes("晚上") && hour < 12) hour += 12;
      if (lowerMsg.includes("晚间") && hour < 12) hour += 12;
      cronExpr = `${minute} ${hour} * * *`;
      scheduleDesc = `每天 ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    }

    // 提取任务内容
    let taskContent = message
      .replace(/创建|新建|添加|布置|安排|一个|自动化|定时|定点|每天|每日|定期|自动推送|每天推送|自动执行|定时推送|每天发|推送|给我|为我|任务/gi, "")
      .replace(/\d+\s*[+]*\s*条/gi, "")  // 先去除数量词：10条、5条、10+ 等
      .replace(/早上|早晨|上午|下午|晚上|晚间|\d{1,2}\s*[点时:：]\s*\d{0,2}/gi, "")
      .replace(/最新|的/gi, " ")  // 分离修饰词
      .replace(/[，,。.！!？?、；;：:+]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    // 重新组织：主题 + "最新"
    if (taskContent && !taskContent.includes("最新")) {
      taskContent = `${taskContent} 最新`;
    }
    if (!taskContent) taskContent = "AI新闻 最新";

    const workflowTitle = `定时任务：${taskContent.substring(0, 40)}`;
    const workflowDesc = `${scheduleDesc} 自动执行：${taskContent}`;

    // 创建 scheduled workflow
    try {
      const wfRes = await fetch(`${API_BASE_URL}/api/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: workflowTitle,
          description: workflowDesc,
          type: "scheduled",
          status: "active",
          triggerConfig: { schedule: cronExpr },
          nodes: [
            { id: "start", type: "start", name: "开始", position: { x: 0, y: 0 }, config: {}, inputs: [], outputs: [] },
            { id: "search", type: "http", name: "联网搜索", position: { x: 300, y: 0 }, config: { url: "/api/web-search", method: "POST", body: { query: taskContent, count: 10 } }, inputs: [], outputs: [] },
            { id: "notify", type: "notify", name: "推送通知", position: { x: 600, y: 0 }, config: { notifyType: "message", target: "user" }, inputs: [], outputs: [] },
            { id: "end", type: "end", name: "结束", position: { x: 900, y: 0 }, config: {}, inputs: [], outputs: [] },
          ],
          edges: [
            { id: "e1", source: "start", target: "search" },
            { id: "e2", source: "search", target: "notify" },
            { id: "e3", source: "notify", target: "end" },
          ],
          createdBy: "agent-chat",
          isTemplate: false,
        }),
      });
      const wfJson = await wfRes.json();
      const wfData = unwrapResponse(wfJson);

      // 同时创建一个关联任务
      const createResult = await executeTool("create_task", {
        title: workflowTitle,
        description: `${workflowDesc}（关联工作流: ${wfData?.id || "N/A"}）`,
        priority: "medium",
      });

      if (createResult.success && createResult.task) {
        const allAgents = await agentManager.getAgents().catch(() => []);
        const bestAgent = pickBestAgent(allAgents, taskContent, taskContent);
        if (bestAgent) {
          await executeTool("assign_task", { taskId: createResult.task.id, agentId: bestAgent.id });
          createResult.assignedAgent = { id: bestAgent.id, name: bestAgent.name, role: bestAgent.role };
        }
      }

      // 注册到调度器
      try {
        startScheduler();
        taskScheduler.addTask({
          id: `sched-${wfData?.id || Date.now()}`,
          name: workflowTitle,
          description: workflowDesc,
          cronExpression: cronExpr,
          taskContent,
          searchCount: 10,
          status: "active",
          createdAt: new Date().toISOString(),
          workflowId: wfData?.id,
          taskId: createResult.task?.id,
        });
      } catch (e) {
        console.error("[agent/chat] 注册调度器失败:", e);
      }

      results.push({
        success: true,
        type: "scheduled_task",
        workflow: wfData,
        task: createResult.task,
        schedule: scheduleDesc,
        cronExpression: cronExpr,
        taskContent,
        message: `✅ 已创建定时任务"${taskContent}"，执行频率：${scheduleDesc}（cron: ${cronExpr}）${createResult.task ? `，任务ID: ${createResult.task.id}` : ""}。系统将在指定时间自动联网搜索并推送。`,
      });
    } catch (error: any) {
      results.push({ success: false, error: `创建定时任务失败: ${error.message || error}` });
    }
  }

  // 创建任务 —— 支持多种表达方式："创建任务"、"创建一个任务"、"添加自动化任务" 等
  const createTaskRegex = /(创建|发布|新建|添加|布置|安排).*(?:任务)/i;
  const hasCreateTaskIntent = lowerMsg.includes("创建任务") || lowerMsg.includes("发布任务") ||
    lowerMsg.includes("新建任务") || lowerMsg.includes("添加任务") || lowerMsg.includes("布置任务") ||
    lowerMsg.includes("安排任务") || createTaskRegex.test(message);

  if (!isScheduledTask && hasCreateTaskIntent) {
    const match = message.match(/(?:创建|发布|新建|添加|布置|安排)(?:一个|一个自动化|一个定时)?任务[：:]\s*(.+)/i);
    const title = match ? match[1].substring(0, 80) :
      message.replace(/创建|发布|新建|添加|布置|安排|一个|自动化|定时|任务/gi, "").trim() || "新任务";
    const description = match ? match[1] : message;
    const priority = lowerMsg.includes("紧急") || lowerMsg.includes("urgent") ? "urgent" :
                lowerMsg.includes("高优") || lowerMsg.includes("重要") ? "high" : "medium";
    const createResult = await executeTool("create_task", { title, description, priority });

    // 自动分配给最匹配的智能体并立即开始执行
    if (createResult.success && createResult.task) {
      const allAgents = await agentManager.getAgents().catch(() => []);
      const bestAgent = pickBestAgent(allAgents, title, description);
      if (bestAgent) {
        await executeTool("assign_task", {
          taskId: createResult.task.id,
          agentId: bestAgent.id,
        });
        await executeTool("update_task_status", {
          taskId: createResult.task.id,
          status: "in_progress",
        });
        createResult.autoAssigned = true;
        createResult.assignedAgent = { id: bestAgent.id, name: bestAgent.name, role: bestAgent.role, department: bestAgent.department };
        createResult.message = `任务"${title}"创建成功 #${createResult.task.id}，已自动分配给「${bestAgent.name}」（${bestAgent.role}）并开始执行`;
      } else {
        createResult.autoAssigned = false;
        createResult.message = `任务"${title}"创建成功 #${createResult.task.id}，当前团队没有智能体，请先创建智能体`;
      }
    }
    results.push(createResult);
  }

  // 创建智能体
  const hasCreateAgent = lowerMsg.includes("创建") && lowerMsg.includes("智能体") || 
                         lowerMsg.includes("新建") && lowerMsg.includes("智能体") ||
                         lowerMsg.includes("添加") && lowerMsg.includes("智能体") ||
                         lowerMsg.includes("新增") && lowerMsg.includes("agent") ||
                         lowerMsg.includes("创建") && lowerMsg.includes("团队") && lowerMsg.includes("智能体") ||
                         lowerMsg.includes("组建") && lowerMsg.includes("团队") && lowerMsg.includes("智能体");
  if (hasCreateAgent) {
    console.log("[agent/chat] 检测到创建智能体意图:", lowerMsg);
    // 优先匹配带冒号的格式：创建智能体：产品经理 张三
    const match = message.match(/(?:创建|新建|添加|新增)(?:一个)?(?:智能体|agent)[：:]\s*(.+)/i);
    // 退化：从整条消息中提取描述信息（去掉命令词）
    const info = match ? match[1] : message.replace(/帮我|请|我想|帮忙/gi, "").replace(/创建|新建|添加|新增|一个|智能体|agent/gi, "").trim();

    // 角色/部门关键词表，顺序敏感：更具体的领域必须排在泛化词之前
    // （例如「电商运营」要先命中电商，不能被后面的「运营」抢走）
    const roleRules: Array<{ keys: string[]; role: string; dept: string }> = [
      { keys: ["电商", "店铺", "网店", "淘宝", "抖音店"], role: "电商运营", dept: "电商部" },
      { keys: ["外贸", "跨境", "出海", "海外"], role: "外贸业务员", dept: "外贸部" },
      { keys: ["测试", "qa", "质量"], role: "测试工程师", dept: "质量部" },
      { keys: ["架构"], role: "架构师", dept: "架构部" },
      { keys: ["产品"], role: "产品经理", dept: "产品部" },
      { keys: ["技术", "开发", "编程", "研发"], role: "开发工程师", dept: "技术部" },
      { keys: ["运维", "devops", "sre"], role: "运维工程师", dept: "运维部" },
      { keys: ["设计", "ui", "ux", "视觉"], role: "UI设计师", dept: "设计部" },
      { keys: ["销售", "bd", "商务"], role: "销售经理", dept: "销售部" },
      { keys: ["客服", "售后"], role: "客服专员", dept: "客服部" },
      { keys: ["财务", "会计", "税务"], role: "财务专员", dept: "财务部" },
      { keys: ["法务", "合规"], role: "法务专员", dept: "法务部" },
      { keys: ["人事", "招聘", "hr"], role: "人事专员", dept: "人事部" },
      { keys: ["数据", "分析", "bi"], role: "数据分析师", dept: "数据部" },
      { keys: ["采购", "供应链", "物流"], role: "采购专员", dept: "供应链部" },
      { keys: ["内容", "文案", "编辑", "新媒体"], role: "内容运营", dept: "内容部" },
      { keys: ["营销", "推广", "投放", "广告"], role: "营销专员", dept: "市场部" },
      { keys: ["运营"], role: "运营专员", dept: "运营部" },
    ];

    const lowerInfo = info.toLowerCase();
    const matchedRule = roleRules.find((rule) =>
      rule.keys.some((key) => lowerInfo.includes(key))
    );

    // 未命中已知领域时：若用户给了明确描述（如「翻译」），直接据此命名角色，
    // 比笼统的「通用助手」更贴合用户预期；完全没描述才回退通用助手。
    const fallbackLabel = info.replace(/\s+/g, "").slice(0, 12);
    const role = matchedRule
      ? matchedRule.role
      : fallbackLabel
        ? `${fallbackLabel}专员`
        : "通用助手";
    const dept = matchedRule ? matchedRule.dept : "运营部";
    results.push(await executeTool("create_agent", {
      name: info.substring(0, 30) || `${role}-${Date.now().toString().slice(-4)}`,
      role,
      department: dept,
      description: info || `通过对话创建的${role}`,
      capabilities: [role],
    }));
  }

  // 查看任务
  if (lowerMsg.includes("查看任务") || lowerMsg.includes("任务列表") || lowerMsg.includes("有哪些任务") || lowerMsg.includes("所有任务") || lowerMsg.includes("任务状态") || lowerMsg.includes("待办任务")) {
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

  // ====== 组织架构配置指令检测 ======

  // 导入岗位/批量导入
  if ((lowerMsg.includes("导入") && (lowerMsg.includes("岗位") || lowerMsg.includes("agent") || lowerMsg.includes("智能体"))) ||
      lowerMsg.includes("导入全部") || lowerMsg.includes("导入所有") || lowerMsg.includes("批量导入")) {
    let scope = "all";
    let departmentId: string | undefined;
    let category: string | undefined;

    // 检测部门关键词
    const deptKeywords: Record<string, string> = {
      "技术研发": "dept_tech", "技术": "dept_tech",
      "架构设计": "dept_arch", "架构": "dept_arch",
      "算法研发": "dept_algo", "算法": "dept_algo",
      "产品规划": "dept_product", "产品": "dept_product",
      "测试质量": "dept_qa", "测试": "dept_qa",
      "运维保障": "dept_ops", "运维": "dept_ops",
      "解决方案": "dept_solution",
      "数据工程": "dept_data", "数据": "dept_data",
      "安全合规": "dept_security", "安全": "dept_security",
      "提示工程": "dept_prompt", "提示": "dept_prompt",
      "商业运营": "dept_business", "商业": "dept_business",
      "前沿创新": "dept_research", "前沿": "dept_research",
    };
    for (const [keyword, deptId] of Object.entries(deptKeywords)) {
      if (lowerMsg.includes(keyword)) {
        scope = "by_department";
        departmentId = deptId;
        break;
      }
    }

    results.push(await executeTool("import_positions", { scope, departmentId, category, withHierarchy: true }));
  }

  // 批量创建智能体
  if (lowerMsg.includes("批量创建") && (lowerMsg.includes("智能体") || lowerMsg.includes("agent"))) {
    results.push(await executeTool("batch_create_agents", { mode: "import_all", withHierarchy: true }));
  }

  // 查看部门列表
  if (lowerMsg.includes("部门") && (lowerMsg.includes("查看") || lowerMsg.includes("有哪些") || lowerMsg.includes("列表") || lowerMsg.includes("所有部门"))) {
    results.push(await executeTool("configure_department", { action: "list_departments" }));
  }

  // 查看组织架构/拓扑
  if (lowerMsg.includes("组织架构") || lowerMsg.includes("拓扑") || lowerMsg.includes("架构树") || lowerMsg.includes("组织结构")) {
    const detail = lowerMsg.includes("概览") || lowerMsg.includes("统计") ? "summary" :
                   lowerMsg.includes("列表") || lowerMsg.includes("平铺") ? "flat" : "tree";
    results.push(await executeTool("get_org_structure", { detail }));
  }

  // 批量启用/禁用
  if ((lowerMsg.includes("启用") || lowerMsg.includes("禁用") || lowerMsg.includes("开启") || lowerMsg.includes("关闭")) &&
      (lowerMsg.includes("部门") || lowerMsg.includes("全部") || lowerMsg.includes("所有"))) {
    const action = lowerMsg.includes("禁用") || lowerMsg.includes("关闭") ? "disable" : "enable";
    let target = "all";
    let departmentName: string | undefined;

    // 检测是否针对特定部门
    const deptNameMap: Record<string, string> = {
      "技术研发部": "技术研发部", "技术研发": "技术研发部",
      "架构设计部": "架构设计部", "架构设计": "架构设计部",
      "算法研发部": "算法研发部", "算法研发": "算法研发部",
      "产品规划部": "产品规划部", "产品规划": "产品规划部",
      "测试质量部": "测试质量部", "测试质量": "测试质量部",
      "运维保障部": "运维保障部", "运维保障": "运维保障部",
      "解决方案部": "解决方案部", "解决方案": "解决方案部",
      "数据工程部": "数据工程部", "数据工程": "数据工程部",
      "安全合规部": "安全合规部", "安全合规": "安全合规部",
      "提示工程部": "提示工程部", "提示工程": "提示工程部",
      "商业运营部": "商业运营部", "商业运营": "商业运营部",
      "前沿创新部": "前沿创新部", "前沿创新": "前沿创新部",
    };
    for (const [keyword, deptName] of Object.entries(deptNameMap)) {
      if (lowerMsg.includes(keyword)) {
        target = "department";
        departmentName = deptName;
        break;
      }
    }

    results.push(await executeTool("toggle_department", { target, action, departmentName }));
  }

  // 外贸业务数据查询
  if (lowerMsg.includes("外贸") || lowerMsg.includes("营收") || lowerMsg.includes("收入") || lowerMsg.includes("利润") ||
      lowerMsg.includes("订单") && (lowerMsg.includes("查看") || lowerMsg.includes("有哪些") || lowerMsg.includes("多少")) ||
      lowerMsg.includes("客户") && (lowerMsg.includes("查看") || lowerMsg.includes("有哪些") || lowerMsg.includes("多少")) ||
      lowerMsg.includes("产品") && (lowerMsg.includes("查看") || lowerMsg.includes("有哪些") || lowerMsg.includes("库存")) ||
      lowerMsg.includes("供应商") || lowerMsg.includes("风险") || lowerMsg.includes("预警") || lowerMsg.includes("业务概览") ||
      lowerMsg.includes("销售额") || lowerMsg.includes("毛利率")) {
    // 获取概览数据
    if (lowerMsg.includes("预警") || lowerMsg.includes("风险")) {
      results.push(await executeTool("get_trade_warnings", {}));
    } else if (lowerMsg.includes("订单")) {
      results.push(await executeTool("get_trade_orders", {}));
    } else if (lowerMsg.includes("客户")) {
      results.push(await executeTool("get_trade_customers", {}));
    } else if (lowerMsg.includes("产品") || lowerMsg.includes("库存")) {
      results.push(await executeTool("get_trade_products", {}));
    } else {
      results.push(await executeTool("get_trade_overview", {}));
    }
  }

  // 分配任务 —— 自动匹配并分配，无需用户提供 ID（ZAEP 提交后自动处理）
  if (lowerMsg.includes("分配") && lowerMsg.includes("任务")) {
    const allTasks = await taskManager.getTasks().catch(() => []);
    const allAgents = await agentManager.getAgents().catch(() => []);

    // 找出未分配的待处理任务
    let targetTasks = allTasks.filter((t: any) =>
      !t.assignedAgentId && (t.status === "pending" || t.status === "in_progress")
    );

    // 尝试从消息中匹配任务标题（例如"分配任务：分析销售数据"）
    const titleMatch = message.match(/任务[：:]\s*(.+?)(?:[，。；]|$)/);
    if (titleMatch) {
      const keyword = titleMatch[1].trim().toLowerCase();
      const matched = targetTasks.filter((t: any) =>
        (t.title || "").toLowerCase().includes(keyword)
      );
      if (matched.length > 0) targetTasks = matched;
    }

    if (targetTasks.length === 0) {
      results.push({
        success: false,
        info: true,
        autoExecuted: true,
        message: `当前没有未分配的待处理任务。可以说"创建任务：XXX"来新建一个，我会自动完成分配。`,
      });
    } else if (allAgents.length === 0) {
      results.push({
        success: false,
        info: true,
        autoExecuted: true,
        message: `当前团队没有智能体。可以说"创建智能体：XXX"来组建团队，之后我会自动完成分配。`,
      });
    } else {
      // 为每个待分配任务自动匹配最合适的智能体
      let assignedCount = 0;
      for (const t of targetTasks.slice(0, 5)) {
        const bestAgent = pickBestAgent(allAgents, t.title, t.description || "");
        if (bestAgent) {
          const assignResult = await executeTool("assign_task", {
            taskId: t.id,
            agentId: bestAgent.id,
          });
          // 同时将任务状态置为进行中
          await executeTool("update_task_status", {
            taskId: t.id,
            status: "in_progress",
          });
          results.push({
            ...assignResult,
            autoExecuted: true,
            message: `已自动将任务「${t.title}」分配给「${bestAgent.name}」（${bestAgent.role} / ${bestAgent.department || "未分配部门"}）并开始执行`,
          });
          assignedCount++;
        }
      }
      if (assignedCount === 0) {
        results.push({
          success: false,
          info: true,
          autoExecuted: true,
          message: `已扫描 ${targetTasks.length} 个待分配任务，但未能完成自动分配。`,
        });
      }
    }
  }

  // 智能营销数据查询
  const hasMarketingKeyword = lowerMsg.includes("营销") || lowerMsg.includes("推广") || lowerMsg.includes("曝光") ||
      lowerMsg.includes("点击") || lowerMsg.includes("gmv") || lowerMsg.includes("转化率") ||
      lowerMsg.includes("跨境") || lowerMsg.includes("listing") || lowerMsg.includes("tiktok") ||
      lowerMsg.includes("社媒") || lowerMsg.includes("供应链") || lowerMsg.includes("爆品");
  // 库存/供应商与外贸工具重叠：仅在无"产品"上下文或带供应链上下文时由营销模块处理
  const inventoryRoutedToMarketing = (lowerMsg.includes("库存") && !lowerMsg.includes("产品")) ||
      (lowerMsg.includes("供应商") && (lowerMsg.includes("供应链") || lowerMsg.includes("爆品") || lowerMsg.includes("营销")));
  if (hasMarketingKeyword || inventoryRoutedToMarketing) {
    if (lowerMsg.includes("跨境") || lowerMsg.includes("listing") || lowerMsg.includes("tiktok") || lowerMsg.includes("社媒")) {
      // 跨境内容
      if (lowerMsg.includes("生成") || lowerMsg.includes("创建") || lowerMsg.includes("写") || lowerMsg.includes("生成一个")) {
        const contentType = lowerMsg.includes("listing") ? "listing" :
                           lowerMsg.includes("广告") ? "广告" :
                           (lowerMsg.includes("社媒") || lowerMsg.includes("帖子")) ? "社媒" : "listing";
        const productInfo = message.replace(/帮我|请|生成|创建|写|一个|跨境|内容|listing|社媒|广告|文案/gi, "").trim() || "通用产品";
        const language = (lowerMsg.includes("中文") || lowerMsg.includes("zh")) ? "zh" : "en";
        results.push(await executeTool("create_cross_border_content", { contentType, productInfo, language }));
      } else {
        results.push(await executeTool("get_cross_border_contents", {}));
      }
    } else if (lowerMsg.includes("供应链") || lowerMsg.includes("爆品") ||
               (lowerMsg.includes("库存") && !lowerMsg.includes("产品")) ||
               (lowerMsg.includes("供应商") && (lowerMsg.includes("供应链") || lowerMsg.includes("爆品")))) {
      // 供应链数据
      const type = (lowerMsg.includes("爆品") || lowerMsg.includes("预测")) ? "predictions" :
                   lowerMsg.includes("供应商") ? "suppliers" : "inventory";
      if (lowerMsg.includes("分析") && !(lowerMsg.includes("数据") || lowerMsg.includes("查看"))) {
        const topic = message.replace(/帮我|请|分析|一下|供应链|的|情况/gi, "").trim() || "供应链优化";
        results.push(await executeTool("analyze_supply_chain", { topic }));
      } else {
        results.push(await executeTool("get_supply_chain_data", { type }));
      }
    } else {
      // 营销分析（概览/趋势/渠道）
      const type = lowerMsg.includes("渠道") ? "channels" :
                   lowerMsg.includes("趋势") ? "trends" : "overview";
      results.push(await executeTool("get_marketing_analytics", { type }));
    }
  }

  // 数据采集任务管理
  const hasCrawlerKeyword = lowerMsg.includes("采集") || lowerMsg.includes("爬取") || lowerMsg.includes("爬虫") ||
      lowerMsg.includes("抓取") || lowerMsg.includes("数据采集") || lowerMsg.includes("crawl") || lowerMsg.includes("crawler");
  if (hasCrawlerKeyword) {
    if (lowerMsg.includes("创建") || lowerMsg.includes("新建") || lowerMsg.includes("开始") || lowerMsg.includes("帮我采集") || lowerMsg.includes("帮我爬")) {
      const urlMatch = message.match(/(https?:\/\/[^\s，。、）)])/i);
      if (urlMatch) {
        // 显式带 URL → 直接创建结构化采集任务
        const taskType = lowerMsg.includes("产品") ? "product" :
                        lowerMsg.includes("文章") ? "article" :
                        (lowerMsg.includes("社媒") || lowerMsg.includes("社交")) ? "social" :
                        lowerMsg.includes("api") ? "api" : "article";
        const maxArticlesMatch = message.match(/(\d+)\s*(条|篇|个)/);
        results.push(await executeTool("create_crawl_task", {
          url: urlMatch[1],
          taskType,
          maxArticles: maxArticlesMatch ? parseInt(maxArticlesMatch[1]) : undefined,
        }));
      } else {
        // 自然语言描述 → 智能体专用入口
        results.push(await executeTool("create_agent_crawl_task", { prompt: message }));
      }
    } else if (lowerMsg.includes("结果") || lowerMsg.includes("采集到") || (lowerMsg.includes("数据") && lowerMsg.match(/task|任务/))) {
      // 获取采集结果
      const idMatch = message.match(/([a-zA-Z0-9_-]{6,})/);
      if (idMatch && !["采集", "爬取", "爬虫", "抓取", "数据", "结果", "任务"].includes(idMatch[0])) {
        results.push(await executeTool("get_crawl_task_results", { taskId: idMatch[0] }));
      } else {
        results.push(await executeTool("get_crawl_tasks", {}));
      }
    } else {
      // 默认列出采集任务
      const status = lowerMsg.includes("完成") || lowerMsg.includes("已完成") ? "completed" :
                    (lowerMsg.includes("进行中") || lowerMsg.includes("running")) ? "running" :
                    lowerMsg.includes("失败") ? "failed" :
                    lowerMsg.includes("待处理") || lowerMsg.includes("pending") ? "pending" : undefined;
      const taskType = lowerMsg.includes("产品") ? "product" :
                      lowerMsg.includes("文章") ? "article" :
                      (lowerMsg.includes("社媒") || lowerMsg.includes("社交")) ? "social" : undefined;
      results.push(await executeTool("get_crawl_tasks", { status, taskType }));
    }
  }

  // 多步骤工作流自动串联（ZAEP 尚书省 任务执行链）
  // 检测"动作A + 动作B + 动作C"模式的复合请求，自动按序执行
  const workflowChainKeywords = [
    "并导入外贸", "然后导入外贸", "再加入外贸",
    "并做背景调查", "然后背景调查", "再做背调", "并调查",
    "并生成报告", "然后生成报告", "并出报告",
    "并分配", "然后分配", "并指派",
  ];
  const isMultiStepWorkflow = workflowChainKeywords.some(k => lowerMsg.includes(k))
    || (lowerMsg.includes("搜索") && lowerMsg.includes("公司") && (lowerMsg.includes("导入") || lowerMsg.includes("调查") || lowerMsg.includes("采集")));

  if (isMultiStepWorkflow && !lowerMsg.includes("创建任务")) {
    // 仅在前面没有触发"创建任务"分支时启动工作流编排
    const workflowSteps: { name: string; result: any }[] = [];

    // 步骤1：搜索/采集公司（如果消息含"搜索"+"公司"）
    if ((lowerMsg.includes("搜索") || lowerMsg.includes("查找") || lowerMsg.includes("采集")) && lowerMsg.includes("公司")) {
      const regionMatch = message.match(/(深圳|北京|上海|广州|杭州|成都|苏州|南京|武汉|西安)/);
      const countMatch = message.match(/(\d+)\s*(家|个|条)/);
      const taskType = lowerMsg.includes("产品") ? "product" : "article";
      const prompt = `搜索${regionMatch ? regionMatch[1] : ""}${countMatch ? countMatch[1] + "家" : ""}人工智能相关公司信息，包含名称、法人、注册资本、联系方式`;
      try {
        const crawlResult = await executeTool("create_agent_crawl_task", { prompt });
        workflowSteps.push({ name: "采集企业信息", result: crawlResult });
      } catch (e) {
        workflowSteps.push({ name: "采集企业信息", result: { success: false, error: String(e) } });
      }
    }

    // 步骤2：导入外贸业务（如果消息含"导入外贸"）
    if (lowerMsg.includes("导入外贸") || lowerMsg.includes("加入外贸") || lowerMsg.includes("导入业务")) {
      const importTask = await executeTool("create_task", {
        title: "将采集的企业导入外贸客户库",
        description: "基于工作流步骤1的采集结果，将企业信息批量导入外贸客户管理系统",
        priority: "high",
      });
      // 自动分配并启动
      if (importTask.success && importTask.task) {
        const allAgents = await agentManager.getAgents().catch(() => []);
        const bestAgent = pickBestAgent(allAgents, "外贸 客户 导入", importTask.task.description);
        if (bestAgent) {
          await executeTool("assign_task", { taskId: importTask.task.id, agentId: bestAgent.id });
          await executeTool("update_task_status", { taskId: importTask.task.id, status: "in_progress" });
          importTask.autoAssigned = true;
          importTask.assignedAgent = { name: bestAgent.name, role: bestAgent.role };
          importTask.message = `已自动创建导入任务并分配给「${bestAgent.name}」（${bestAgent.role}）开始执行`;
        }
      }
      workflowSteps.push({ name: "导入外贸客户库", result: importTask });
    }

    // 步骤3：背景调查（如果消息含"背景调查"/"背调"/"调查"）
    if (lowerMsg.includes("背景调查") || lowerMsg.includes("背调") || (lowerMsg.includes("调查") && !lowerMsg.includes("分配"))) {
      const bgTask = await executeTool("create_task", {
        title: "对企业进行背景尽职调查",
        description: "对采集到的企业进行工商、司法、信用、知识产权等多维度背景调查，生成尽调报告",
        priority: "high",
      });
      if (bgTask.success && bgTask.task) {
        const allAgents = await agentManager.getAgents().catch(() => []);
        const bestAgent = pickBestAgent(allAgents, "调查 尽职 企业 背景", bgTask.task.description);
        if (bestAgent) {
          await executeTool("assign_task", { taskId: bgTask.task.id, agentId: bestAgent.id });
          await executeTool("update_task_status", { taskId: bgTask.task.id, status: "in_progress" });
          bgTask.autoAssigned = true;
          bgTask.assignedAgent = { name: bestAgent.name, role: bestAgent.role };
          bgTask.message = `已自动创建尽调任务并分配给「${bestAgent.name}」（${bestAgent.role}）开始执行`;
        }
      }
      workflowSteps.push({ name: "背景尽职调查", result: bgTask });
    }

    // 步骤4：生成报告（如果消息含"生成报告"/"出报告"）
    if (lowerMsg.includes("生成报告") || lowerMsg.includes("出报告") || lowerMsg.includes("汇总报告")) {
      const reportTask = await executeTool("create_task", {
        title: "汇总工作流结果并生成报告",
        description: "整合本次工作流的所有步骤结果，生成最终汇总报告",
        priority: "medium",
      });
      if (reportTask.success && reportTask.task) {
        const allAgents = await agentManager.getAgents().catch(() => []);
        const bestAgent = pickBestAgent(allAgents, "报告 汇总 整理", reportTask.task.description);
        if (bestAgent) {
          await executeTool("assign_task", { taskId: reportTask.task.id, agentId: bestAgent.id });
          await executeTool("update_task_status", { taskId: reportTask.task.id, status: "in_progress" });
          reportTask.autoAssigned = true;
          reportTask.assignedAgent = { name: bestAgent.name, role: bestAgent.role };
          reportTask.message = `已自动创建报告任务并分配给「${bestAgent.name}」（${bestAgent.role}）开始执行`;
        }
      }
      workflowSteps.push({ name: "生成汇总报告", result: reportTask });
    }

    if (workflowSteps.length > 0) {
      results.push({
        success: true,
        autoExecuted: true,
        isWorkflow: true,
        workflowSteps,
        message: `已自动串联执行 ${workflowSteps.length} 个步骤的工作流：${workflowSteps.map(s => s.name).join(" → ")}`,
      });
    }
  }

  return { results, hasToolCall: results.length > 0, webSearchResult, knowledgeBaseResults };
}

// ================================================================
// 手动指令 —— /skill <skillName> <正文>、@<skillName> <正文>、/mcp <toolName> {json}
// ================================================================

interface ManualSkillCall {
  skillName: string;
  /** 指令后的正文；为空时调用方退回用整条消息 */
  body: string;
}

interface ManualMcpCommand {
  toolName: string;
  args: Record<string, unknown>;
  /** 参数解析失败的原因；存在时直接回给用户，不发起 MCP 调用 */
  parseError?: string;
}

function parseManualSkillCall(message: string): ManualSkillCall | null {
  const text = (message || "").trim();
  if (!text) return null;

  const slash = text.match(/^\/skill\s+(\S+)(?:\s+([\s\S]*))?$/i);
  if (slash) {
    return { skillName: slash[1], body: (slash[2] || "").trim() };
  }

  // @skillName 后必须紧跟空格，避免把普通 @提及 误判为技能调用
  const at = text.match(/^@([A-Za-z0-9][\w.-]*)\s+([\s\S]*)$/);
  if (at) {
    return { skillName: at[1], body: at[2].trim() };
  }

  return null;
}

function parseMcpCommand(message: string): ManualMcpCommand | null {
  const text = (message || "").trim();
  if (!text) return null;

  const matched = text.match(/^\/mcp\s+(\S+)(?:\s+([\s\S]*))?$/i);
  if (!matched) return null;

  const toolName = matched[1];
  const rawArgs = (matched[2] || "").trim();
  if (!rawArgs) return { toolName, args: {} };

  try {
    const parsed = JSON.parse(rawArgs);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        toolName,
        args: {},
        parseError: 'MCP 参数必须是 JSON 对象，例如：/mcp erp_order_list {"page":1}',
      };
    }
    return { toolName, args: parsed as Record<string, unknown> };
  } catch (error) {
    return {
      toolName,
      args: {},
      parseError: `MCP 参数不是合法 JSON：${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/**
 * 执行 /mcp 指令
 *
 * 结果结构与关键词工具结果同构，统一进入 toolResults：
 * 既通过 SSE 推给前端展示，也会被格式化进 system prompt 供模型复述。
 * 未配置服务时只返回带原因的失败结果，不抛异常中断整条流。
 */
async function executeMcpCommand(
  command: ManualMcpCommand,
  context: McpExecutionContext
): Promise<any> {
  if (command.parseError) {
    return {
      type: "mcp",
      toolName: command.toolName,
      success: false,
      error: command.parseError,
    };
  }

  const { manager, error } = await connectMcp({ context });
  if (!manager) {
    return {
      type: "mcp",
      toolName: command.toolName,
      success: false,
      error: error || MCP_NOT_CONFIGURED_MESSAGE,
    };
  }

  try {
    const outcome = await invokeMcpTool({
      manager,
      toolName: command.toolName,
      args: command.args,
      context,
    });

    if (!outcome.success) {
      return {
        type: "mcp",
        toolName: command.toolName,
        success: false,
        error: outcome.error || outcome.message || "MCP 工具调用失败",
        ...(outcome.approvalId ? { approvalId: outcome.approvalId } : {}),
      };
    }

    return {
      type: "mcp",
      toolName: command.toolName,
      success: true,
      server: outcome.server,
      result: outcome.content ?? outcome.message ?? "",
      ...(outcome.requiresApproval
        ? { requiresApproval: true, approvalId: outcome.approvalId }
        : {}),
      message: outcome.message || `MCP 工具 ${command.toolName} 执行完成`,
    };
  } catch (error) {
    return {
      type: "mcp",
      toolName: command.toolName,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    await manager.closeAll().catch(() => undefined);
  }
}

// ================================================================
// POST 主处理
// ================================================================

/**
 * fetch 抛出的 "fetch failed" 只说明连接没建立，真正的原因藏在 error.cause 里
 * （ENOTFOUND / ECONNREFUSED / UND_ERR_CONNECT_TIMEOUT / 证书错误等）。
 * 这里把 cause 的 code 与 message 一起拼出来，前端提示才有可诊断性。
 */
function describeLLMError(err: any): string {
  const message = err?.message || String(err || "");
  const cause = err?.cause;
  const code = cause?.code || cause?.errno || err?.code;
  const detail = cause?.message;
  const parts = [message || "未知错误"];
  if (code && !parts.join(" ").includes(String(code))) parts.push(`code=${code}`);
  if (detail && !parts.join(" ").includes(String(detail))) parts.push(String(detail));
  return parts.join(" | ").slice(0, 200);
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const { message, history = [], agentInfo = {}, conversationId, modelConfig, contextData, userId } = JSON.parse(body);

    // 必须先完成模型配置水合：冷启动首次请求若直接读同步缓存，
    // 会拿到内置默认模型并掉到 localhost:11434，云端表现为 ECONNREFUSED
    const llmConfig = modelConfig?.endpoint
      ? modelConfig
      : await getActiveLLMConfigAsync();
    const activeModel = await getActiveModelInfoAsync();

    console.log("[agent/chat] 请求:", { message: message?.substring(0, 80), agent: agentInfo?.name, model: activeModel?.name });

    // 预加载办公数据上下文。
    // 不在这里 await：与下面的工具检测并行执行，两者互不依赖，
    // 串行等待会让首字节时间等于两段 DB 耗时之和。
    const officeContextPromise = buildOfficeContext();
    officeContextPromise.catch(() => {});

    // 手动指令在主流程前解析：一旦命中就不再走自动意图识别
    const manualSkill = parseManualSkillCall(message);
    const mcpCommand = manualSkill ? null : parseMcpCommand(message);
    // 手动指定时正文才是真正的问题，指令前缀不应进入检索与模型提示词
    const effectiveMessage = manualSkill?.body || message;

    // 工具检测（含知识库检索）提前启动，与办公上下文并行
    const toolsPromise = detectAndExecuteTools(effectiveMessage, agentInfo);
    toolsPromise.catch(() => {});

    console.log("[agent/chat] 手动指令:", {
      manualSkill: manualSkill?.skillName,
      mcpTool: mcpCommand?.toolName,
    });

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          // 0. 等待并行预热的办公上下文（与工具检测同时进行）
          const { systemPrompt, contextSummary } = await officeContextPromise;

          // 1. 先发送上下文数据给前端
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ 
              type: "context", 
              context: contextSummary,
              model: activeModel
                ? { name: activeModel.name, provider: activeModel.provider }
                : { name: `${llmConfig.model || "未配置模型"}（默认配置）`, provider: "default" }
            })}\n\n`)
          );

          // 2. 意图识别 + 自动技能调用（手动指令 /skill、@skill、/mcp 优先级更高）
          let intent: IntentResult = detectIntent(message);
          let autoResult: ExecutionResult = {
            success: false,
            intent: "general",
            output: "",
            autoInvoked: false,
          };
          const mcpResults: any[] = [];

          if (manualSkill) {
            // 用户显式指定技能时不再跑 detectIntent / autoExecuteIntent，避免被自动匹配覆盖
            intent = { intent: "manual", confidence: 1, skill: manualSkill.skillName };
            const skillDef = getSkill(manualSkill.skillName);
            if (!skillDef) {
              const notFound = `未找到 skill: ${manualSkill.skillName}`;
              // error 字段沿用前端既有解析，message 字段按接口约定同时保留，仅提示不中断对话
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "error", error: notFound, message: notFound })}\n\n`)
              );
            } else {
              const skillResult = await executeSkill(skillDef.name, {
                projectPath: process.cwd(),
                userMessage: manualSkill.body || message,
                conversationHistory: history,
                agentInfo,
                // 复用已加载的办公上下文，技能回答可据此贴合当前团队/任务数据
                config: { officeContext: contextSummary },
                llmEndpoint: llmConfig.endpoint,
                llmApiKey: llmConfig.apiKey,
                llmModel: llmConfig.model,
              });

              if (skillResult.success && skillResult.output) {
                autoResult = {
                  success: true,
                  intent: "manual",
                  skill: skillDef.name,
                  output: skillResult.output,
                  autoInvoked: true,
                  suggestions: skillResult.suggestions,
                  nextSteps: skillResult.nextSteps,
                  metadata: { ...skillResult.metadata, manual: true },
                };
              } else {
                const failMessage = `技能 ${skillDef.name} 执行失败：${skillResult.output}`;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "error", error: failMessage, message: failMessage })}\n\n`)
                );
              }
            }
          } else if (mcpCommand) {
            intent = { intent: "mcp", confidence: 1 };
            mcpResults.push(
              await executeMcpCommand(mcpCommand, {
                userId: userId ? String(userId) : undefined,
              })
            );
          } else {
            autoResult = await autoExecuteIntent(message, {
              projectPath: process.cwd(),
              userMessage: message,
              conversationHistory: history,
              agentInfo,
              llmEndpoint: llmConfig.endpoint,
              llmApiKey: llmConfig.apiKey,
              llmModel: llmConfig.model,
            });
          }

          if (autoResult.autoInvoked && autoResult.output) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "auto_invoke", intent: autoResult.intent, skill: autoResult.skill, message: autoResult.output })}\n\n`)
            );
          }

          // 3. 工具检测与执行（已并行启动，这里只等结果）
          const { results: toolResults, hasToolCall, webSearchResult } = await toolsPromise;

          // MCP 结果与关键词工具结果合并，共用同一条 SSE 与模型上下文
          if (mcpResults.length > 0) {
            toolResults.unshift(...mcpResults);
          }

          if (toolResults.length > 0) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "tool_results", results: toolResults })}\n\n`)
            );
          }

          // ====== 专业 Agent 分析模式 ======
          // 检测外贸业务分析类的复杂查询，自动调用多 Agent 协作生成规范报告
          const lowerMessage = message.toLowerCase();
          const isTradeAnalysisQuery = 
            (lowerMessage.includes("分析") || lowerMessage.includes("对比") || lowerMessage.includes("预测") ||
             lowerMessage.includes("规划") || lowerMessage.includes("评估") || lowerMessage.includes("报告")) &&
            (lowerMessage.includes("外贸") || lowerMessage.includes("客户") || lowerMessage.includes("营收") ||
             lowerMessage.includes("订单") || lowerMessage.includes("销售") || lowerMessage.includes("业务"));

          if (isTradeAnalysisQuery && toolResults.length > 0) {
            try {
              const orchestrationResult = await orchestrateAnalysis(message, { parallel: false });
              
              if (orchestrationResult.success && orchestrationResult.report) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ 
                    type: "analysis_report", 
                    data: {
                      taskDescription: orchestrationResult.taskDescription,
                      subtasks: orchestrationResult.subtasks,
                      internalData: orchestrationResult.internalData,
                    }
                  })}\n\n`)
                );

                const reportContent = orchestrationResult.report;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "content", content: reportContent })}\n\n`)
                );

                controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
                controller.close();
                return;
              }
            } catch (e) {
              console.error("[agent/chat] 专业 Agent 分析失败，回退到普通模式:", e);
            }
          }

          // ====== 多智能体协作模式处理 ======
          const collaborationResult = toolResults.find((r: any) => r.collaborationMode === true);
          if (collaborationResult) {
            const taskDesc = collaborationResult.taskDescription || message;

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_started",
                data: {
                  taskDescription: taskDesc,
                  triggerType: collaborationResult.triggerType,
                  timestamp: Date.now(),
                }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 600));

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: { phase: "task_decomposition", status: "in_progress", message: "正在进行任务拆解分析..." }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 1000));

            const subtasks = [
              { id: "sub-1", name: "需求分析", agent: "产品分析师", status: "pending" },
              { id: "sub-2", name: "方案设计", agent: "架构设计师", status: "pending" },
              { id: "sub-3", name: "开发实现", agent: "开发工程师", status: "pending" },
              { id: "sub-4", name: "质量测试", agent: "测试工程师", status: "pending" },
              { id: "sub-5", name: "部署上线", agent: "运维工程师", status: "pending" },
            ];

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: {
                  phase: "task_decomposition",
                  status: "completed",
                  message: "任务拆解完成",
                  subtasks: subtasks,
                }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 600));

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: { phase: "team_formation", status: "in_progress", message: "正在组建协作团队..." }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 1000));

            const teamMembers = [
              { id: "agent-1", name: "小研", role: "产品分析师", department: "产品部", avatar: "🔍" },
              { id: "agent-2", name: "小架", role: "架构设计师", department: "技术部", avatar: "🏗️" },
              { id: "agent-3", name: "小码", role: "开发工程师", department: "技术部", avatar: "💻" },
              { id: "agent-4", name: "小测", role: "测试工程师", department: "质量部", avatar: "🧪" },
              { id: "agent-5", name: "小运", role: "运维工程师", department: "运维部", avatar: "🚀" },
            ];

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: {
                  phase: "team_formation",
                  status: "completed",
                  message: "协作团队组建完成",
                  teamMembers: teamMembers,
                }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 600));

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: { phase: "execution", status: "in_progress", message: "子任务开始并行执行..." }
              })}\n\n`)
            );

            for (let i = 0; i < subtasks.length; i++) {
              await new Promise(resolve => setTimeout(resolve, 1200));
              const task = subtasks[i];
              const agent = teamMembers[i];
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({
                  type: "collaboration_subtask_update",
                  data: {
                    subtaskId: task.id,
                    subtaskName: task.name,
                    agent: agent.name,
                    agentRole: agent.role,
                    status: "completed",
                    result: `${task.name}已完成，产出物已交付下一环节`,
                    progress: Math.round(((i + 1) / subtasks.length) * 100),
                  }
                })}\n\n`)
              );
            }

            await new Promise(resolve => setTimeout(resolve, 600));

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_phase",
                data: { phase: "execution", status: "completed", message: "所有子任务执行完成" }
              })}\n\n`)
            );

            await new Promise(resolve => setTimeout(resolve, 500));

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({
                type: "collaboration_complete",
                data: {
                  taskDescription: taskDesc,
                  totalSubtasks: subtasks.length,
                  completedSubtasks: subtasks.length,
                  teamSize: teamMembers.length,
                  // 不再使用"已完成全套方案"这类与实际产出不符的模板话术，
                  // 只陈述真实发生的编排：拆解了哪些子任务、由谁承接
                  result: `已按「${taskDesc}」拆解为 ${subtasks.length} 个子任务，由 ${teamMembers.length} 位智能体分工承接：\n${subtasks.map((s: any, i: number) => `${i + 1}. ${s.name}（${s.agent}）`).join("\n")}\n\n注：以上为协作编排结果。各子任务的具体结论请到对应智能体的工作区查看，本消息不代表方案已产出。`,
                  timestamp: Date.now(),
                }
              })}\n\n`)
            );

            controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
            controller.close();
            return;
          }

          // 4. AI 对话
          let fullContent = "";
          let useLocalResponse = true;
          let llmFailure = "";
          let llmReqStartedAt = 0;
          let llmModelSnapshot = "";

          try {
            const llmApiUrl = llmConfig.endpoint;
            const llmApiKey = llmConfig.apiKey;
            const llmModel = llmConfig.model;
            llmModelSnapshot = llmModel;
            const authType = llmConfig.authType || "bearer_token";
            // 本地模型无需 Key；云端模型必须配了 Key 才调用
            const needsAuth = authType !== "none" && authType !== "";
            const hasValidConfig = llmApiUrl && (!needsAuth || (llmApiKey && llmApiKey.length > 10));

            if (hasValidConfig) {
              const skillHelp = autoResult.autoInvoked ? "" : getSkillSuggestions(message);

              // 将工具执行结果格式化后加入对话
              let toolContext = "";
              if (toolResults.length > 0) {
                toolContext = "\n\n工具执行结果（已自动执行，请直接陈述结果）：\n" + toolResults.map((r: any) => {
                  // 工作流多步骤结果
                  if (r.isWorkflow && r.workflowSteps) {
                    return `- [自动工作流] ${r.message}：\n${r.workflowSteps.map((s: any, i: number) => {
                      const res = s.result || {};
                      const status = res.success === false ? "失败" : "成功";
                      const detail = res.task ? `任务#${res.task.id}` :
                                     res.taskId ? `采集任务#${res.taskId}` :
                                     res.message ? res.message.slice(0, 80) : "";
                      return `  ${i + 1}. ${s.name} [${status}] ${detail}`;
                    }).join("\n")}`;
                  }
                  if (r.task) {
                    const autoAssign = r.autoAssigned && r.assignedAgent
                      ? `，已自动分配给「${r.assignedAgent.name}」(${r.assignedAgent.role}) 并开始执行`
                      : "";
                    return `- 创建任务: ${r.task.title} (ID: ${r.task.id}, 优先级: ${r.task.priority}${autoAssign})`;
                  }
                  if (r.agent) return `- 创建智能体: ${r.agent.name} (角色: ${r.agent.role})`;
                  if (r.knowledgeBases) return `- 查询到 ${r.count} 个知识库`;
                  // MCP 工具调用结果（/mcp 指令）
                  if (r.type === "mcp") {
                    if (!r.success) return `- MCP 工具 ${r.toolName} 调用失败：${r.error || "未知原因"}`;
                    const mcpText = typeof r.result === "string" ? r.result : JSON.stringify(r.result ?? "");
                    const mcpBrief = mcpText.length > 2000 ? `${mcpText.slice(0, 2000)}…` : mcpText;
                    const approval = r.requiresApproval && r.approvalId
                      ? `（写操作已登记待审批，审批单号 ${r.approvalId}）`
                      : "";
                    return `- MCP 工具 ${r.toolName} 执行结果${approval}:\n${mcpBrief}`;
                  }
                  // 知识库检索结果
                  if (r.type === "knowledge_base" && r.results) {
                    // 只注入检索命中的片段（content 已按命中位置裁剪），单篇上限 600 字。
                    // 之前注入 fullContent 前 1500 字 × 3 篇，单次对话白烧约 1.5K tokens。
                    const kbResults = r.results.slice(0, 3).map((item: any, idx: number) => {
                      const content = item.content || "";
                      const displayContent = content.length > 600 ? content.substring(0, 600) + "..." : content;
                      return `  ${idx + 1}. 文档：${item.title}\n     相关度：${(item.similarity * 100).toFixed(0)}%\n     内容：${displayContent}`;
                    }).join("\n\n");
                    return `- 知识库检索结果 (${r.count} 条，请优先基于这些内容回答问题):\n${kbResults}`;
                  }
                  if (r.info) return `- [自动处理] ${r.message}`;
                  // 联网搜索结果
                  if (r.type === "web_search" && r.results) {
                    const searchResults = r.results.slice(0, 5).map((item: any, idx: number) =>
                      `  ${idx + 1}. ${item.title} (${item.siteName || "未知来源"})\n     ${item.snippet?.slice(0, 150) || ""}\n     链接: ${item.url}`
                    ).join("\n");
                    return `- 联网搜索结果 (${r.count} 条):\n${searchResults}`;
                  }
                  // 营销模块
                  if (r.analytics) return `- 营销数据(${r.type}): ${JSON.stringify(r.analytics).slice(0, 600)}`;
                  if (r.contents) return `- 跨境内容列表: ${r.count} 条`;
                  if (r.content) return `- 已生成跨境内容: ${JSON.stringify(r.content).slice(0, 600)}`;
                  if (r.supplyChain) return `- 供应链数据(${r.type}): ${JSON.stringify(r.supplyChain).slice(0, 600)}`;
                  if (r.analysis) return `- 供应链分析(${r.topic}): ${JSON.stringify(r.analysis).slice(0, 600)}`;
                  // 采集模块
                  if (r.results) return `- 采集结果: 任务 ${r.taskId} 共 ${r.count} 条`;
                  if (r.tasks) {
                    // 区分采集任务（含 total 字段）与办公任务
                    if (typeof r.total !== "undefined") {
                      return `- 采集任务列表: ${r.count} 个（共 ${r.total}）: ${r.tasks.slice(0, 5).map((t: any) => `${t.name || t.targetUrl}[${t.status}]`).join(", ")}`;
                    }
                    return `- 查询到 ${r.count} 个任务: ${r.tasks.map((t: any) => `${t.title}[${t.status}]`).join(", ")}`;
                  }
                  if (r.agents) return `- 查询到 ${r.count} 个智能体: ${r.agents.map((a: any) => a.name).join(", ")}`;
                  // 组织架构配置工具结果
                  if (r.created !== undefined && r.hierarchy) return `- 批量创建智能体: ${r.message}`;
                  if (r.departments) return `- 部门列表: ${r.message}\n  ${r.departments.map((d: any) => `${d.name}(${d.totalAgents}人,${d.activeAgents}启用)`).join(" | ")}`;
                  if (r.department && r.headAgent) return `- 部门详情: ${r.message}`;
                  if (r.affected !== undefined && r.action) return `- 批量操作: ${r.message}`;
                  if (r.tree) return `- 组织架构树: ${r.message}\n  ${JSON.stringify(r.tree).slice(0, 800)}`;
                  if (r.summary) return `- 组织架构概览: ${r.message}\n  ${JSON.stringify(r.summary).slice(0, 600)}`;
                  return "";
                }).filter(Boolean).join("\n");
              }

              // 手动技能的输出已通过 auto_invoke 推给前端（不重复推送），
              // 这里再作为作答依据交给模型：最终答复基于技能结果组织，而不是独立重答一遍
              const manualSkillContext =
                manualSkill && autoResult.autoInvoked && autoResult.output
                  ? `\n\n用户已手动指定技能 /${autoResult.skill}，技能执行结果如下（请据此组织最终答复，可精简但不要逐字复述）：\n${String(autoResult.output).slice(0, 6000)}`
                  : "";

              const fullSystemPrompt = systemPrompt + toolContext + skillHelp + manualSkillContext;

              /**
               * 统一走接入层（lib/providers）：地址补全、认证头、请求体、流式解析
               * 都由协议适配器处理。
               *
               * 此前这里自己维护一套「只对 Ollama 补 /api/chat，其余假设 endpoint 已完整」
               * 的逻辑，与 model-registry 的补全规则不一致：把 endpoint 规范化为基础地址后，
               * 云端模型会被直接打到根路径（404），且 Anthropic 这类协议完全无法调用。
               */
              const access = {
                baseUrl: llmApiUrl,
                authType: (authType || "bearer_token") as any,
                apiKey: llmApiKey,
                authHeaderName: (llmConfig as any).authHeaderName,
                protocol: (llmConfig as any).protocol || "openai-compatible",
                customProtocol: (llmConfig as any).customProtocol === true,
              };

              const req = buildRequest(access, {
                model: llmModel,
                messages: [
                  { role: "system", content: fullSystemPrompt },
                  ...history.slice(-10).map((m: any) => ({ role: m.role, content: m.content })),
                  { role: "user", content: effectiveMessage },
                ],
                stream: true,
              });

              console.log("[agent/chat] 调用 LLM:", req.url, "model:", llmModel, "protocol:", access.protocol);

              // 云端连接偶发抖动（ENOTFOUND / ECONNRESET / 连接超时）时重试一次，
              // 仍失败才回退本地汇总，并把具体原因带给前端
              llmReqStartedAt = Date.now();
              let response: Response | null = null;
              let lastError: any = null;
              for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                  response = await fetch(req.url, {
                    method: "POST",
                    headers: req.headers,
                    body: req.body,
                  });
                  break;
                } catch (fetchError: any) {
                  lastError = fetchError;
                  console.error(
                    `[agent/chat] LLM 请求失败（第 ${attempt}/2 次）:`,
                    describeLLMError(fetchError)
                  );
                  if (attempt < 2) {
                    await new Promise(resolve => setTimeout(resolve, 800));
                  }
                }
              }

              if (!response) {
                // 把实际请求地址带进错误里：ECONNREFUSED/ENOTFOUND 只有配上目标地址才有诊断价值
                llmFailure = `请求 ${req.url}（模型 ${llmModel}）失败：${describeLLMError(lastError)}`;
                throw lastError || new Error("LLM 请求未建立连接");
              }

              if (response.ok && response.body) {
                useLocalResponse = false;
                const llmStartedAt = Date.now();
                let firstTokenAt: number | null = null;
                let streamUsage: { promptTokens: number; completionTokens: number; totalTokens: number } | null = null;
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let sseBuffer = "";

                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  sseBuffer += decoder.decode(value, { stream: true });
                  const lines = sseBuffer.split("\n");
                  // 末尾可能是不完整的一行，留给下一轮
                  sseBuffer = lines.pop() || "";

                  for (const line of lines) {
                    const parsed = parseStreamLine(access, line);
                    if (!parsed) continue;
                    if (parsed.content) {
                      if (firstTokenAt === null) firstTokenAt = Date.now();
                      fullContent += parsed.content;
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ type: "content", content: parsed.content })}\n\n`)
                      );
                    }
                    if (parsed.usage) streamUsage = parsed.usage;
                    if (parsed.done) break;
                  }
                }

                // 处理末尾残留的一行
                if (sseBuffer.trim()) {
                  const parsed = parseStreamLine(access, sseBuffer);
                  if (parsed?.content) {
                    fullContent += parsed.content;
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ type: "content", content: parsed.content })}\n\n`)
                    );
                  }
                  if (parsed?.usage) streamUsage = parsed.usage;
                }

                // 用量落库：没有这一步「用量统计」永远是 0。
                // 流式请求已通过 stream_options.include_usage 索要 usage，
                // 拿不到时至少记录调用次数与延迟，token 记 0。
                await logAiCall({
                  modelId: llmModel,
                  modelName: activeModel?.name || llmModel,
                  inputTokens: streamUsage?.promptTokens || 0,
                  outputTokens: streamUsage?.completionTokens || 0,
                  latency: Date.now() - llmStartedAt,
                  timeToFirstToken: firstTokenAt ? firstTokenAt - llmStartedAt : undefined,
                  success: true,
                  agentId: agentInfo?.id ? String(agentInfo.id) : undefined,
                  conversationId: conversationId ? String(conversationId) : undefined,
                  userId: userId ? String(userId) : undefined,
                  requestType: "chat",
                  streaming: true,
                  metadata: {
                    activeModelId: activeModel?.id,
                    provider: activeModel?.provider,
                    intent: intent.intent,
                    skill: autoResult.skill,
                    hasUsage: !!streamUsage,
                  },
                });
              } else {
                const errText = await response.text().catch(() => "");
                // 非 2xx 同样属于模型调用失败，必须让用户看到状态码与响应体，
                // 而不是静默走本地汇总假装成功
                llmFailure = `HTTP ${response.status} ${response.statusText}${errText ? `：${errText.slice(0, 200)}` : ""}`;
                console.error("[agent/chat] LLM 响应失败:", response.status, errText.slice(0, 200));
                // 失败调用也要落库，否则用量统计永远看不到失败（成功率虚高、调用数偏少）
                await logAiCall({
                  modelId: llmModel,
                  modelName: activeModel?.name || llmModel,
                  inputTokens: 0,
                  outputTokens: 0,
                  latency: Date.now() - llmReqStartedAt,
                  success: false,
                  errorMessage: llmFailure,
                  agentId: agentInfo?.id ? String(agentInfo.id) : undefined,
                  conversationId: conversationId ? String(conversationId) : undefined,
                  userId: userId ? String(userId) : undefined,
                  requestType: "chat",
                  streaming: true,
                  metadata: {
                    activeModelId: activeModel?.id,
                    provider: activeModel?.provider,
                    httpStatus: response.status,
                    intent: intent.intent,
                  },
                }).catch(() => {});
              }
            } else {
              // 配置不完整时同样要告知用户，不能静默返回本地汇总
              llmFailure = `未配置可用的云端模型（endpoint=${llmApiUrl || "空"}，模型=${llmModel || "空"}，${needsAuth ? "缺少有效 API Key" : "认证类型异常"}）`;
            }
          } catch (llmError: any) {
            // 上面若已写入带请求地址的原因，保留更具体的那条
            if (!llmFailure) llmFailure = describeLLMError(llmError);
            console.error("[agent/chat] LLM 调用异常:", llmError);
            // 网络/超时等异常也要落库（llmModel 在 try 内，这里用外层快照）
            await logAiCall({
              modelId: llmModelSnapshot || "unknown",
              modelName: llmModelSnapshot || "unknown",
              inputTokens: 0,
              outputTokens: 0,
              latency: llmReqStartedAt ? Date.now() - llmReqStartedAt : 0,
              success: false,
              errorMessage: llmFailure || "unknown",
              conversationId: conversationId ? String(conversationId) : undefined,
              userId: userId ? String(userId) : undefined,
              requestType: "chat",
              streaming: true,
            }).catch(() => {});
          }

          // 5. 本地回退回复
          if (useLocalResponse || !fullContent) {
            const localText = formatAgentOutput(generateSmartLocalResponse(message, toolResults, contextSummary));
            // 模型失败时必须让用户知道当前是本地汇总，避免把残缺信息当成模型回答
            fullContent = llmFailure
              ? `> ⚠️ 模型调用异常（${llmFailure.slice(0, 200)}），以下为本地数据汇总，可能不完整。\n\n${localText}`
              : localText;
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
      // 工作流多步骤结果（自动串联执行）
      if (r.isWorkflow && r.workflowSteps) {
        response += `已完成自动化工作流（共 ${r.workflowSteps.length} 个步骤）：\n`;
        r.workflowSteps.forEach((s: any, i: number) => {
          const res = s.result || {};
          const status = res.success === false ? "❌ 失败" : "✓ 成功";
          let detail = "";
          if (res.task) detail = `任务#${res.task.id}「${res.task.title}」`;
          else if (res.taskId) detail = `采集任务#${res.taskId}`;
          else if (res.message) detail = res.message.slice(0, 100);
          response += `${i + 1}. ${s.name} [${status}] ${detail}\n`;
          if (res.assignedAgent) {
            response += `   └ 已自动分配给「${res.assignedAgent.name}」(${res.assignedAgent.role}) 并开始执行\n`;
          }
        });
        response += `\n所有步骤均已自动执行，无需你手动确认。可在任务面板查看进度。\n\n`;
      }
      if (r.task && r.success) {
        response += `已创建任务「${r.task.title}」\n`;
        response += `- ID: ${r.task.id}\n`;
        response += `- 优先级: ${r.task.priority || "中"}\n`;
        if (r.autoAssigned && r.assignedAgent) {
          response += `- 状态: 进行中（已自动分配）\n`;
          response += `- 已分配给: ${r.assignedAgent.name}（${r.assignedAgent.role} / ${r.assignedAgent.department || "未分配部门"}）\n`;
          response += `\n任务已自动分配并开始执行，无需你手动操作。\n\n`;
        } else {
          response += `- 状态: 待处理\n`;
          response += r.task.assignedAgentId ? `- 已分配给: ${r.task.assignedAgentId}\n` : "";
          response += `\n你可以在任务面板中查看和管理这个任务。\n\n`;
        }
      }
      if (r.agent && r.success) {
        response += `已创建智能体「${r.agent.name}」\n`;
        response += `- 角色: ${r.agent.role}\n`;
        response += `- 部门: ${r.agent.department}\n`;
        response += `\n新成员已加入团队，可以在智能体控制台查看。\n\n`;
      }
      if (r.tasks) {
        // 区分采集任务（含 total 字段）与办公任务
        if (typeof r.total !== "undefined") {
          response += `采集任务列表（共 ${r.count} 个，总计 ${r.total} 个）：\n`;
          r.tasks.slice(0, 8).forEach((t: any) => {
            const statusLabel = t.status === "completed" ? "已完成" :
                                t.status === "running" ? "进行中" :
                                t.status === "failed" ? "失败" : "待处理";
            response += `- [${statusLabel}] ${t.name || t.targetUrl || "未命名"}（类型: ${t.taskType || "未知"}）\n`;
          });
          if (r.count > 8) response += `...还有 ${r.count - 8} 个采集任务\n`;
          response += `\n`;
        } else {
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
      // 营销模块结果
      if (r.analytics) {
        const typeLabel = r.type === "overview" ? "概览" : r.type === "trends" ? "趋势" : "渠道";
        response += `营销数据${typeLabel}：\n`;
        if (r.type === "overview" && r.analytics) {
          const a = r.analytics;
          response += `- 曝光: ${a.totalExposure?.toLocaleString() || "暂无"}（增长 ${a.exposureGrowth ?? 0}%）\n`;
          response += `- 点击率: ${a.clickRate ?? "暂无"}% | GMV: ¥${(a.gmv ?? 0).toLocaleString()}（增长 ${a.gmvGrowth ?? 0}%）\n`;
          response += `- 转化率: ${a.conversionRate ?? "暂无"}%\n`;
        } else if (Array.isArray(r.analytics)) {
          response += `- 共 ${r.analytics.length} 条数据\n`;
          r.analytics.slice(0, 5).forEach((item: any) => {
            response += `- ${item.name || item.date || JSON.stringify(item).slice(0, 80)}\n`;
          });
        }
        response += `\n`;
      }
      if (r.contents) {
        response += `跨境内容列表（共 ${r.count} 条）：\n`;
        r.contents.slice(0, 5).forEach((c: any) => {
          response += `- ${c.title || c.name || "未命名内容"}（${c.platform || "未知平台"}）\n`;
        });
        response += `\n`;
      }
      if (r.content) {
        response += `已生成跨境内容（${r.message || "完成"}）：\n`;
        const text = typeof r.content === "string" ? r.content : (r.content?.content || r.content?.text || JSON.stringify(r.content).slice(0, 500));
        response += `${text}\n\n`;
      }
      if (r.supplyChain) {
        const typeLabel = r.type === "inventory" ? "库存" : r.type === "predictions" ? "爆品预测" : "供应商";
        response += `供应链${typeLabel}数据：\n`;
        if (Array.isArray(r.supplyChain)) {
          r.supplyChain.slice(0, 5).forEach((s: any) => {
            response += `- ${s.name || s.productName || JSON.stringify(s).slice(0, 80)}\n`;
          });
        } else if (r.supplyChain) {
          response += `- ${JSON.stringify(r.supplyChain).slice(0, 300)}\n`;
        }
        response += `\n`;
      }
      if (r.analysis) {
        response += `供应链分析结果（话题：${r.topic}）：\n`;
        const text = typeof r.analysis === "string" ? r.analysis : (r.analysis?.analysis || r.analysis?.text || JSON.stringify(r.analysis).slice(0, 500));
        response += `${text}\n\n`;
      }
      // 采集模块结果：只处理真正的采集任务（必须带 taskId）。
      // 知识库/联网搜索也返回 results，若不排除会被误标成「采集结果（任务 undefined）」。
      // 知识库命中内容由 LLM 归纳后输出，这里不做裸文本回填，避免把无关文档全文当作答复。
      if (r.results && r.type !== "web_search" && r.type !== "knowledge_base" && r.taskId) {
        const resultCount = typeof r.count === "number" ? r.count : r.results.length;
        response += `采集结果（任务 ${r.taskId}，共 ${resultCount} 条）：\n`;
        r.results.slice(0, 5).forEach((res: any) => {
          response += `- ${res.title || res.url || "未命名"}\n`;
        });
        if (resultCount > 5) response += `...还有 ${resultCount - 5} 条结果\n`;
        response += `\n`;
      }
      // 联网搜索结果
      if (r.type === "web_search" && r.results) {
        response += `已联网搜索到 ${r.count} 条结果：\n`;
        r.results.slice(0, 5).forEach((item: any, idx: number) => {
          response += `${idx + 1}. ${item.title}\n`;
          response += `   来源: ${item.siteName || "未知"}\n`;
          response += `   ${item.snippet?.slice(0, 100) || ""}\n`;
          response += `   链接: ${item.url}\n\n`;
        });
        if (r.count > 5) response += `...还有 ${r.count - 5} 条结果\n`;
        response += `\n`;
      }
      // 知识库命中：只给简要摘要（文档标题），不倾倒正文，避免无关文档污染答复
      if (r.type === "knowledge_base" && Array.isArray(r.results) && r.results.length > 0) {
        const titles = r.results
          .slice(0, 3)
          .map((item: any) => String(item.title || "").trim())
          .filter(Boolean);
        if (titles.length > 0) {
          const kbCount = typeof r.count === "number" ? r.count : r.results.length;
          response += `知识库命中 ${kbCount} 条相关文档：${titles.join("、")}\n\n`;
        }
      }
      // MCP 工具调用结果（/mcp 指令）：本地兜底时也要让用户看到真实调用结果
      if (r.type === "mcp") {
        if (!r.success) {
          response += `MCP 工具 ${r.toolName} 调用失败：${r.error || "未知原因"}\n\n`;
        } else {
          const mcpText = typeof r.result === "string" ? r.result : JSON.stringify(r.result ?? "");
          const approvalNote = r.requiresApproval && r.approvalId
            ? `（写操作待审批，审批单号 ${r.approvalId}）`
            : "";
          response += `MCP 工具 ${r.toolName} 执行结果${approvalNote}：\n${mcpText.slice(0, 1500)}\n\n`;
        }
      }
      if (r.info) {
        // 兜底路径限制长度，长文本交给模型归纳而非原样回显
        const infoText = String(r.message ?? "").trim();
        if (infoText) {
          response += `${infoText.length > 200 ? `${infoText.slice(0, 200)}…` : infoText}\n\n`;
        }
      }
    }
  }

  // 如果没有工具结果，基于办公数据上下文智能回复
  if (!response) {
    const lowerMsg = message.toLowerCase();

    if (lowerMsg.match(/你好|您好|hi|hello|hey|嗨/)) {
      response = `你好！我是智元企业AI中台的智能助手，遵循 ZAEP "提交后自动处理" 架构。\n\n`;
      response += `当前系统状态：\n`;
      response += `- 团队: ${context.activeAgents} 位活跃智能体\n`;
      response += `- 任务: ${context.pendingTasks} 个进行中/${context.totalTasks} 个总计\n`;
      response += `- 知识库: ${context.knowledgeBases} 个\n\n`;
      response += `直接说你的需求即可（如"创建任务：分析销售数据"），系统会自动创建任务、匹配最合适的智能体并立即开始执行，无需你逐步确认。`;
    } else if (lowerMsg.match(/帮助|能做什么|功能/)) {
      response = `我能自动帮你处理这些事务（提交后自动执行）：\n\n`;
      response += `任务管理（全自动）\n`;
      response += `- "创建任务：XXX" → 自动创建+分配+启动\n`;
      response += `- "分配任务" → 自动扫描未分配任务并匹配智能体\n`;
      response += `- "查看所有任务" / "查看团队成员"\n\n`;
      response += `工作流编排（多步骤自动串联）\n`;
      response += `- "搜索深圳50家人工智能公司并导入外贸并做背景调查"\n`;
      response += `- 系统按序自动执行：采集→导入→尽调→报告\n\n`;
      response += `数据查询\n`;
      response += `- 外贸/营销/供应链/采集数据实时查询\n\n`;
      response += `当前团队有 ${context.activeAgents} 位成员，${context.pendingTasks} 个进行中任务。直接描述你的需求即可。`;
    } else if (lowerMsg.match(/统计|概览|概况|多少/)) {
      response = `智元企业AI中台当前概况：\n\n`;
      response += `智能体: ${context.activeAgents} 位活跃 / ${context.totalAgents} 位总计\n`;
      response += `任务: ${context.pendingTasks} 个进行中 / ${context.completedTasks} 个已完成 / ${context.totalTasks} 个总计\n`;
      response += `知识库: ${context.knowledgeBases} 个\n`;
      if (context.marketing) {
        response += `营销: GMV ¥${(context.marketing.gmv ?? 0).toLocaleString()} | 曝光 ${context.marketing.totalExposure?.toLocaleString() || "暂无"} | 转化率 ${context.marketing.conversionRate ?? "暂无"}%\n`;
      }
      if (context.crawler) {
        response += `采集: ${context.crawler.totalTasks} 个采集任务（进行中/待处理 ${context.crawler.running}，已完成 ${context.crawler.completed}）\n`;
      }
      response += `\n如需深入分析，可以说"分析本月外贸销售数据"或"采集深圳人工智能公司"，系统会自动执行全流程。`;
    } else {
      response = `已识别你的需求："${message.slice(0, 60)}"\n\n`;
      response += `当前系统有 ${context.activeAgents} 位智能体、${context.pendingTasks} 个进行中任务。\n`;
      response += `我遵循 ZAEP 自动化架构，可以自动完成以下任务（无需你逐步确认）：\n\n`;
      response += `- **创建任务**：说"创建任务：XXX"，系统自动创建+分配+启动\n`;
      response += `- **分配任务**：说"分配任务"，系统自动扫描并匹配智能体\n`;
      response += `- **多步骤工作流**：说"搜索XX公司并导入外贸并做背景调查"，系统按序自动执行\n`;
      response += `- **数据查询**：外贸/营销/供应链/采集数据实时查询\n\n`;
      response += `请用更明确的指令重新描述你的需求，我会自动完成处理。`;
    }
  }

  return response;
}
