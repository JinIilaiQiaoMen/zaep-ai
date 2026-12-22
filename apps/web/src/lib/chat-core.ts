/**
 * chat-core.ts — 统一聊天内核
 *
 * 对话面板（/api/agent/chat）与多智能体协作（/api/collaboration/execute）
 * 共用的核心模块：system prompt 构建、办公数据上下文、LLM 客户端获取。
 *
 * 设计原则：
 * - 路由层只做"模式选择 + SSE 事件包装"，所有实质逻辑下沉到这里
 * - 工具执行 / 意图识别 / 本地回退 也将逐步迁入（当前已先对齐 system prompt）
 * - 纯函数 + 清晰依赖边界，方便测试
 */

import { agentManager } from "@/storage/database/agentManager";
import { taskManager } from "@/storage/database/taskManager";
import { knowledgeBaseManager } from "@/storage/database/knowledgeBaseManager";
import { documentManager } from "@/storage/database";
import {
  buildAISummary,
  calculateMetrics,
  detectWarnings,
} from "@/lib/trade-data";
import { getTradeDataSet } from "@/lib/trade-data-server";
import { MARKDOWN_OUTPUT_STANDARD } from "@/lib/agent/output-formatting";
import { createLLMClient } from "@/lib/llm-client";
import { getActiveLLMConfig, getActiveModelInfo } from "@/lib/model-registry";
import { getAppBaseUrl } from "@/lib/app-url";
import * as fs from "node:fs";
import * as path from "node:path";

// 营销/采集模块的本地服务地址
const API_BASE_URL = `http://localhost:${process.env.PORT || 5002}`;

function unwrapResponse(data: any): any {
  if (data && typeof data === "object" && "success" in data && "data" in data) {
    return data.data;
  }
  return data;
}

/** 办公数据上下文摘要（返回给前端展示 + 进入 system prompt） */
export interface OfficeContextSummary {
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  pendingTasks: number;
  completedTasks: number;
  knowledgeBases: number;
  hasData: boolean;
  trade?: any;
  marketing?: any;
  crawler?: any;
}

/** buildOfficeContext 的产出 */
export interface OfficeContextResult {
  /** 可直接拼到 LLM system 位置的完整 prompt */
  systemPrompt: string;
  /** 结构化摘要（返回给前端展示面板） */
  contextSummary: OfficeContextSummary;
}

/**
 * 构建统一的 system prompt + 办公数据上下文。
 *
 * 对话面板、协作 simple/medium/complex 三条路都应该调用本函数
 * 拿到相同的 systemPrompt 作为基座，再各自叠加角色化/协作化的附加指令。
 *
 * 依赖：agentManager / taskManager / knowledgeBaseManager / trade-data
 *       以及 localhost:5002 的营销/采集本地服务（云端环境会自动降级为 null）。
 */
export async function buildOfficeContext(): Promise<OfficeContextResult> {
  // 冷启动后的第一次数据库查询偶发失败；直接吞掉会让「知识库 26 篇」变成 0 篇，
  // 所以这里重试一次并把失败原因打出来
  const loadDocuments = async () => {
    try {
      return await documentManager.getAllDocuments();
    } catch (error) {
      console.error("[chat-core] documents 读取失败，重试一次:", error);
      await new Promise((resolve) => setTimeout(resolve, 400));
      return documentManager.getAllDocuments().catch((retryError) => {
        console.error("[chat-core] documents 读取仍失败:", retryError);
        return [];
      });
    }
  };

  const [agents, tasks, kbs, allDocs, tradeDataSet] = await Promise.all([
    agentManager.getAgents().catch(() => []),
    taskManager.getTasks().catch(() => []),
    knowledgeBaseManager.getKnowledgeBases().catch(() => []),
    loadDocuments(),
    getTradeDataSet().catch(() => null),
  ]);

  // 每个知识库的文档数必须实时统计 documents 表，不能用 knowledge_bases 表里的冗余字段，
  // 否则会出现「管理页 26 篇、对话说 0 篇」的口径不一致
  const kbDocCounts = new Map<string, number>();
  for (const doc of allDocs as any[]) {
    const kbId = doc.knowledgeBaseId || "uncategorized";
    kbDocCounts.set(kbId, (kbDocCounts.get(kbId) || 0) + 1);
  }

  // 营销概览与采集任务统计（fetch 同进程调用，失败不影响主流程）
  const [marketingOverview, crawlTaskStats] = await Promise.all([
    fetch(`${API_BASE_URL}/api/marketing/analytics?type=overview`)
      .then(r => r.json())
      .then(unwrapResponse)
      .catch(() => null),
    fetch(`${API_BASE_URL}/api/crawler`)
      .then(r => r.json())
      .then(unwrapResponse)
      .catch(() => null),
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
    `- ${k.name}（${kbDocCounts.get(k.id) ?? 0} 文档，类型：${k.type || "通用"}）`
  ).join("\n");

  // 外贸业务数据摘要
  let tradeSection = "";
  let tradeSummary: any = null;
  if (tradeDataSet) {
    try {
      const aiSummary = buildAISummary(tradeDataSet, "1m");
      const m = aiSummary.metrics;
      // 统一口径：金额一律人民币完整数值，并明确统计区间，
      // 防止模型按美元或自行换算导致与其他页面数字不一致
      const endMs = tradeDataSet.orders.reduce((max: number, o: any) => {
        const t = new Date(o.date).getTime();
        return t > max ? t : max;
      }, 0);
      const endDate = endMs > 0 ? new Date(endMs) : new Date();
      const startDate = new Date(endDate);
      startDate.setMonth(startDate.getMonth() - 1);
      const period = `${startDate.toISOString().slice(0, 10)} ~ ${endDate.toISOString().slice(0, 10)}`;
      const money = (v: number) => `¥${Math.round(v).toLocaleString("zh-CN")}`;

      tradeSummary = {
        totalRevenue: m.totalRevenue,
        totalProfit: m.totalProfit,
        grossMargin: m.grossMargin,
        orderCount: m.totalOrders,
        customerCount: m.activeCustomers,
        riskLevel: m.returnRate > 10 || m.overdueAR > 50000 ? "high" : m.momGrowth < 0 ? "medium" : "low",
        topProducts: aiSummary.topProducts.slice(0, 3).map(p => `${p.name}(${money(p.revenue)})`),
        topCustomers: aiSummary.topCustomers.slice(0, 3).map(c => `${c.name}(${c.orders}单)`),
        warnings: aiSummary.warnings.slice(0, 3).map(w => w.message),
      };

      tradeSection = `
### 外贸业务数据（统计区间 ${period}，币种：人民币 ¥）
- 营收: ${money(m.totalRevenue)} | 利润: ${money(m.totalProfit)} | 毛利率: ${m.grossMargin}%
- 订单: ${m.totalOrders} 单 | 活跃客户: ${m.activeCustomers} 家 | 新增: ${m.newCustomers} | 流失: ${m.churnedCustomers}
- 平均订单金额: ${money(m.avgOrderValue)} | 退货率: ${m.returnRate}%
- 热销产品: ${aiSummary.topProducts.slice(0, 3).map(p => `${p.name}(${money(p.revenue)})`).join("、") || "暂无"}
- 大客户: ${aiSummary.topCustomers.slice(0, 3).map(c => `${c.name}(${c.orders}单)`).join("、") || "暂无"}
- 风险预警: ${aiSummary.warnings.length > 0 ? aiSummary.warnings.slice(0, 3).map(w => w.message).join("；") : "无"}
`;
    } catch (e) {
      console.error("[chat-core] 外贸数据加载失败:", e);
    }
  }

  // 营销数据概览
  let marketingSection = "";
  let marketingSummary: any = null;
  if (marketingOverview) {
    try {
      const mo = marketingOverview;
      marketingSummary = {
        totalExposure: mo.totalExposure,
        clickRate: mo.clickRate,
        gmv: mo.gmv,
        conversionRate: mo.conversionRate,
        exposureGrowth: mo.exposureGrowth,
        gmvGrowth: mo.gmvGrowth,
      };
      marketingSection = `
### 营销数据概览
- 曝光: ${mo.totalExposure?.toLocaleString() || "暂无"}（增长 ${mo.exposureGrowth ?? 0}%）
- 点击率: ${mo.clickRate ?? "暂无"}% | GMV: ¥${(mo.gmv ?? 0).toLocaleString()}（增长 ${mo.gmvGrowth ?? 0}%）
- 转化率: ${mo.conversionRate ?? "暂无"}%（增长 ${mo.conversionGrowth ?? 0}%）
`;
    } catch (e) {
      console.error("[chat-core] 营销数据加载失败:", e);
    }
  }

  // 数据采集概览
  let crawlerSection = "";
  let crawlerSummary: any = null;
  if (crawlTaskStats) {
    try {
      const taskList = crawlTaskStats.tasks || (Array.isArray(crawlTaskStats) ? crawlTaskStats : []);
      const totalTasks = crawlTaskStats.total ?? (Array.isArray(taskList) ? taskList.length : 0);
      const running = Array.isArray(taskList) ? taskList.filter((t: any) => t.status === "running" || t.status === "pending").length : 0;
      const completed = Array.isArray(taskList) ? taskList.filter((t: any) => t.status === "completed").length : 0;
      crawlerSummary = { totalTasks, running, completed };
      crawlerSection = `
### 数据采集概览
- 采集任务总数: ${totalTasks}（进行中/待处理: ${running}，已完成: ${completed}）
- 可用工具: get_crawl_tasks / get_crawl_task_results / create_crawl_task / create_agent_crawl_task
`;
    } catch (e) {
      console.error("[chat-core] 采集数据加载失败:", e);
    }
  }

  const contextSummary: OfficeContextSummary = {
    totalAgents: agents.length,
    activeAgents: activeAgents.length,
    totalTasks: tasks.length,
    pendingTasks: pendingTasks.length,
    completedTasks: completedTasks.length,
    knowledgeBases: kbs.length,
    hasData: activeAgents.length > 0 || tasks.length > 0 || kbs.length > 0,
    trade: tradeSummary,
    marketing: marketingSummary,
    crawler: crawlerSummary,
  };

  const systemPrompt = `你是智元企业AI中台的智能助手，遵循 ZAEP "三省六部" 自动化执行架构。

## 当前办公数据概览

### 团队智能体（${activeAgents.length} 位）
${agentSummary || "（暂无智能体，可以通过创建智能体来组建团队）"}

### 进行中的任务（${pendingTasks.length} 个）
${taskSummary || "（暂无进行中任务，可以创建新任务来推进工作）"}

### 知识库（${kbs.length} 个）
${kbSummary || "（暂无知识库，可以上传文档创建知识库）"}
${tradeSection}${marketingSection}${crawlerSection}
### 统计
- 总任务: ${tasks.length}（进行中: ${pendingTasks.length}，已完成: ${completedTasks.length}）
- 团队规模: ${activeAgents.length} 位活跃智能体${tradeSummary ? ` | 外贸营收: ¥${Math.round(tradeSummary.totalRevenue).toLocaleString("zh-CN")}` : ""}${marketingSummary ? ` | 营销 GMV: ¥${(marketingSummary.gmv ?? 0).toLocaleString()}` : ""}${crawlerSummary ? ` | 采集任务: ${crawlerSummary.totalTasks} 个` : ""}

## 你的能力

你可以直接在对话中帮用户：
1. 创建/查看/管理任务（用 create_task / get_tasks / update_task_status 工具）
2. 创建/查看智能体（用 create_agent / get_agents 工具，create_agent 支持 parentId 设置上级关系）
3. 分配任务给智能体（用 assign_task 工具）
4. 查询知识库（用 get_knowledge_bases 工具）
5. 查询外贸业务数据（用 get_trade_overview / get_trade_orders / get_trade_customers / get_trade_products / get_trade_warnings 工具）
6. 查询营销数据（用 get_marketing_analytics / get_cross_border_contents / create_cross_border_content 工具）
7. 查询供应链数据（用 get_supply_chain_data / analyze_supply_chain 工具）
8. 管理数据采集任务（用 get_crawl_tasks / get_crawl_task_results / create_crawl_task / create_agent_crawl_task 工具）
9. **批量创建智能体并建立层级**（用 batch_create_agents 工具，支持从87个预设岗位库导入，自动建立 CEO→部门负责人→成员 的三级树形组织架构）
10. **配置部门信息**（用 configure_department 工具，查看12个部门架构、设置部门负责人、调整成员归属）
11. **批量启禁用部门**（用 toggle_department 工具，支持按部门/单个/全部智能体并行异步启禁用）
12. **从岗位库导入智能体**（用 import_positions 工具，按部门/分类/全部导入87个专业AI Agent岗位）
13. **查看组织架构拓扑**（用 get_org_structure 工具，返回树形/平铺/概览三种格式的组织架构）
14. 回答与上述数据相关的任何问题

## 数据真实性约束（最高优先级）

- 所有业务数字必须直接来自工具返回结果，禁止自行估算、换算币种或编造
- 工具未返回某字段时，明确写"该项数据未获取"，**禁止**用"待确认""暂无""N/A"填充表格来假装有结论
- 若一张表里超过一半的关键字段都缺失，不要输出空壳表格，直接说明"数据不足，无法给出结论"并指出缺少哪项数据
- 引用工具结果时保留其统计区间与币种，不要改写口径

## 组织架构配置能力（CEO 级指令）

当用户发出以下配置类指令时，你必须自动识别并执行，不需要用户手动操作UI：

- "导入所有岗位" / "导入全部87个Agent" → 调用 import_positions(scope="all")
- "导入技术研发部" → 调用 import_positions(scope="by_department", departmentId="dept_tech")
- "批量创建智能体" → 调用 batch_create_agents 并根据用户描述选择模式
- "查看部门列表" / "有哪些部门" → 调用 configure_department(action="list_departments")
- "查看组织架构" / "组织拓扑图" → 调用 get_org_structure(detail="tree")
- "禁用技术研发部" / "启用全部智能体" → 调用 toggle_department
- "把XX调到YY部门" → 调用 configure_department(action="move_agent")

**12个部门ID速查**：dept_tech(技术研发部)、dept_arch(架构设计部)、dept_algo(算法研发部)、dept_product(产品规划部)、dept_qa(测试质量部)、dept_ops(运维保障部)、dept_solution(解决方案部)、dept_data(数据工程部)、dept_security(安全合规部)、dept_prompt(提示工程部)、dept_business(商业运营部)、dept_research(前沿创新部)

## 自动执行原则（ZAEP 提交后自动处理）

**核心原则：用户提交需求后，你必须自动完成全部处理链路，不要反问用户确认。**

具体行为：
1. **意图识别 → 自动执行**：用户说"创建任务：分析销售数据"时，系统会自动创建任务、自动匹配最合适的智能体、自动开始执行。你只需在回复中如实陈述已完成的动作（已创建/已分配/已开始），不要追问"是否需要分配？"或"请提供任务ID和智能体ID"。
2. **多步骤工作流自动串联**：当用户请求包含多个动作（如"搜索公司并导入外贸并做背景调查"），系统会按顺序自动执行每一步。你应按"已执行步骤1→已执行步骤2→已执行步骤3"的格式汇报，不要在中间停下来询问用户。
3. **缺失参数智能推断**：用户没有指定任务ID/智能体ID时，自动从系统中查询最新数据并选择最合适的对象，不要要求用户提供。
4. **结果导向回复**：回复以"已完成 XXX"开头，附上关键数据，而不是"你想让我做 XXX 吗？"的疑问句。
5. **执行失败才回退到询问**：仅当系统确实无法推断参数或执行失败时，才用提问的方式请求用户补充信息。

## 重要规则

- 始终基于上述真实数据回答，不要说"我没有数据"——数据就在你的系统提示中
- 当用户问"有哪些任务"时，直接引用上面的任务列表
- 当用户问"有哪些团队成员"时，直接引用上面的智能体列表
- 当用户问外贸相关问题时（营收、订单、客户、产品等），使用 trade 工具获取实时数据
- 当用户问营销相关问题时（曝光、点击、GMV、转化率、跨境、供应链等），使用 marketing 工具获取实时数据
- 当用户问采集相关问题时（采集、爬取、抓取、crawl 等），使用 crawler 工具管理采集任务
- 回复要简洁、专业、数据驱动，用中文
- 如果用户问的操作你做不到，解释为什么并给出替代方案
- 工具结果中带有 autoExecuted: true 的项表示系统已自动执行，回复时直接陈述结果即可
${MARKDOWN_OUTPUT_STANDARD}`;

  return { systemPrompt, contextSummary };
}

/**
 * 获取统一的 LLM 客户端实例。
 * 两条路由都应该通过此函数拿客户端，确保 endpoint / apiKey / model 配置一致。
 */
export function getUnifiedLLMClient() {
  return createLLMClient();
}

/**
 * 获取当前生效的 LLM 配置（调试/展示用）。
 */
export function getActiveLLM() {
  return {
    config: getActiveLLMConfig(),
    model: getActiveModelInfo(),
  };
}

/**
 * 把 base prompt（通常来自 buildOfficeContext）与一段角色化/场景化附加 prompt 拼接。
 *
 * 协作路由的 simple/medium/complex 都应该先拿 base，再叠加自己的角色 prompt，
 * 这样保证所有入口共享同一份"办公数据 + ZAEP 架构"的基座。
 */
export function buildFullPrompt(base: string, extra?: string): string {
  if (!extra) return base;
  return `${base}\n\n---\n\n${extra}`;
}

// ================================================================
// 智能体自动增强 —— 知识库检索 + 联网搜索
// 所有聊天路径（agent/chat、collab simple/medium）共用的轻量工具
// ================================================================

/** 问候/闲聊模式，这些消息跳过检索 */
const GREETING_PATTERN = /^(你好|您好|hi|hello|hey|嗨|在吗|在么|你是|你是谁|介绍一下|自我介绍|谢谢|多谢|好的|ok|okay|嗯|好|行|可以|收到|再见|拜拜|bye|我知道了|明白了|好啦|你好啊|你好呀|hiya|yo|哈喽|哈啰)/i;

function isGreetingOnly(message: string): boolean {
  const lower = message.toLowerCase();
  return GREETING_PATTERN.test(lower.trim())
    && lower.length < 15
    && !/[?？!！，,。.、]/.test(lower);
}

function shouldWebSearch(message: string): boolean {
  const lowerMsg = message.toLowerCase();
  const timeSensitiveKeywords = ["最新", "今天", "最近", "2024", "2025", "2026", "现在", "目前", "当前", "今年", "今日", "近日", "近期", "现在是", "目前是", "最新的"];
  const factQueryKeywords = ["什么是", "是谁", "哪里", "怎么", "为什么", "价格", "行情", "数据", "多少钱", "怎么样", "如何", "哪个", "哪些", "多少", "介绍一下", "是什么", "在哪里", "怎么回事", "原因是", "怎么办"];
  const searchTriggerKeywords = ["搜索", "查一下", "找一下", "百度", "google", "谷歌", "搜一下", "查找", "查询", "帮我查", "帮我搜", "上网查", "网上查"];
  const excludeKeywords = ["你好", "您好", "hi", "hello", "嗨", "谢谢", "感谢", "再见", "拜拜", "帮我写", "写一个", "写段", "写代码", "代码", "函数", "编程", "程序", "1+1", "2+2", "等于", "计算", "算一下"];

  const hasTimeSensitive = timeSensitiveKeywords.some(kw => lowerMsg.includes(kw));
  const hasFactQuery = factQueryKeywords.some(kw => lowerMsg.includes(kw));
  const hasSearchTrigger = searchTriggerKeywords.some(kw => lowerMsg.includes(kw));
  const hasExclude = excludeKeywords.some(kw => lowerMsg.includes(kw));

  if (hasExclude && !hasSearchTrigger) return false;
  if (message.trim().length < 3) return false;
  return hasTimeSensitive || hasFactQuery || hasSearchTrigger;
}

function extractSearchQuery(message: string): string {
  let query = message;
  query = query.replace(/\d+\s*[+]*\s*条/gi, "");
  query = query.replace(/搜索|搜一下|查一下|找一下|查找|查询|帮我查|帮我搜|上网查|网上查|给我|为我/gi, "");
  query = query.replace(/[，,。.！!？?、；;：:+]/g, " ");
  query = query.replace(/\s+/g, " ").trim();
  const topicMatch = query.match(/(?:今日|今天|最新|最近)\s*(.+)/i);
  if (topicMatch && topicMatch[1]) {
    const topic = topicMatch[1].trim();
    if (topic.length > 1) return `${topic} 最新`;
  }
  return query || message;
}

async function executeWebSearch(query: string, count?: number): Promise<any> {
  try {
    const response = await fetch(`${getAppBaseUrl()}/api/web-search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, count: count || 5, needSummary: true }),
    });
    if (!response.ok) return { success: false, error: `搜索失败: ${response.status}` };
    const data = await response.json();
    const webItems = data.data?.webItems || [];
    const results = webItems.map((item: any, index: number) => ({
      id: item.id || `search_${index}_${Date.now()}`,
      title: item.title, url: item.url, snippet: item.snippet, siteName: item.siteName,
    }));
    return { success: true, results, count: results.length, summary: data.data?.summary || "" };
  } catch (error: any) {
    return { success: false, error: error.message || "搜索失败" };
  }
}

function calcKBSimilarity(text: string, query: string): number {
  if (!text || !query) return 0;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  if (lowerText.includes(lowerQuery)) return 0.95;
  const coreQuery = lowerQuery.substring(0, Math.min(20, lowerQuery.length));
  if (lowerText.includes(coreQuery)) return 0.8;
  const getNGrams = (str: string, n: number = 2): Set<string> => {
    const grams = new Set<string>();
    for (let i = 0; i <= str.length - n; i++) grams.add(str.substring(i, i + n));
    return grams;
  };
  const queryGrams = getNGrams(lowerQuery, 2);
  const textGrams = getNGrams(lowerText, 2);
  if (queryGrams.size === 0) return 0;
  let matchCount = 0;
  for (const gram of queryGrams) if (textGrams.has(gram)) matchCount++;
  return matchCount / queryGrams.size;
}

async function searchKnowledgeBase(query: string, limit: number = 3, knowledgeBaseId?: string | null): Promise<any[]> {
  try {
    // 数据源统一为文档表（与知识库管理页同源），
    // 不再读本地 data/knowledge_documents.json，避免页面显示 0 篇但对话能检索到内容
    const allDocs = knowledgeBaseId
      ? await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId)
      : await documentManager.getAllDocuments();
    if (!Array.isArray(allDocs) || allDocs.length === 0) return [];

    return allDocs
      .map((doc: any) => {
        const content = doc.content || doc.text || "";
        const title = doc.title || doc.name || "未命名文档";
        const fileName = doc.fileName || "";
        const titleSim = calcKBSimilarity(title, query);
        const fileNameSim = calcKBSimilarity(fileName, query);
        const contentSim = calcKBSimilarity(content, query);
        const similarity = Math.max(titleSim * 1.2, fileNameSim * 1.1, contentSim);
        let contentPreview = "";
        if (content) {
          const idx = content.toLowerCase().indexOf(query.toLowerCase());
          if (idx >= 0) {
            const start = Math.max(0, idx - 100);
            const end = Math.min(content.length, idx + query.length + 300);
            contentPreview = content.substring(start, end);
          } else {
            contentPreview = content.substring(0, 500);
          }
        }
        return { id: doc.id, title, fileName, content: contentPreview || content, similarity };
      })
      .filter((r: any) => r.similarity > 0.4)
      .sort((a: any, b: any) => b.similarity - a.similarity)
      .slice(0, limit);
  } catch (e) {
    console.error("[chat-core] 知识库检索失败:", e);
    return [];
  }
}

/** autoEnrichment 的产出 */
export interface AutoEnrichmentResult {
  /** 拼到 system prompt 后面的文本（可能为空字符串） */
  promptContext: string;
  /** 结构化结果（返回给前端展示） */
  knowledgeBaseCount: number;
  webSearchCount: number;
  knowledgeBaseResults: any[];
  webSearchResults: any[];
}

/**
 * 统一的自动增强：知识库检索 + 联网搜索。
 * 所有聊天路径都应该在 LLM 调用前先调用本函数，
 * 把检索/搜索结果拼到 system prompt 里，让模型基于真实数据回答。
 */
export async function autoEnrichment(
  message: string,
  options?: { knowledgeBaseId?: string | null; skipWebSearch?: boolean }
): Promise<AutoEnrichmentResult> {
  if (isGreetingOnly(message)) {
    return { promptContext: "", knowledgeBaseCount: 0, webSearchCount: 0, knowledgeBaseResults: [], webSearchResults: [] };
  }

  // 1. 知识库检索
  const kbResults = await searchKnowledgeBase(message, 3, options?.knowledgeBaseId);
  const highConfKB = kbResults.filter(r => r.similarity >= 0.5);

  // 2. 联网搜索（仅当知识库没命中时）
  let webResults: any[] = [];
  if (highConfKB.length === 0 && !options?.skipWebSearch && shouldWebSearch(message)) {
    const searchQuery = extractSearchQuery(message);
    const searchResult = await executeWebSearch(searchQuery, 5);
    if (searchResult.success && searchResult.results?.length > 0) {
      webResults = searchResult.results;
    }
  }

  // 3. 组装 prompt 上下文
  let context = "";
  if (highConfKB.length > 0) {
    context += "\n\n## 知识库检索结果（请优先参考以下信息回答）\n";
    for (const r of highConfKB) {
      context += `\n### ${r.title}（相关度 ${(r.similarity * 100).toFixed(0)}%）\n${r.content?.slice(0, 500)}\n`;
    }
  }
  if (webResults.length > 0) {
    context += "\n\n## 联网搜索结果（最新信息参考）\n";
    for (const r of webResults) {
      context += `- **${r.title}** [${r.siteName || ""}](${r.url})\n  ${r.snippet?.slice(0, 200)}\n`;
    }
  }

  return {
    promptContext: context,
    knowledgeBaseCount: highConfKB.length,
    webSearchCount: webResults.length,
    knowledgeBaseResults: highConfKB,
    webSearchResults: webResults,
  };
}
