/**
 * 顶层调度 Agent（CEO Agent）
 * 
 * 第三阶段：三层内容架构的顶层
 * 负责：接收用户需求、拆解任务、调度专业 Agent、汇总结果、统一输出
 * 
 * 三层架构：
 * 1. 顶层：用户对话层（CEO Agent）—— 面向用户，统一输出
 * 2. 中层：子任务执行层（专业 Agent）—— 处理专项任务，输出结构化数据
 * 3. 底层：工具/存储层（数据工具）—— 数据查询、文件操作等
 */

import {
  SpecialistAgentType,
  findAgentsByCapability,
  getAllSpecialistAgents,
} from "./specialist-agents";
import {
  executeSpecialistAgent,
  executeAgentPipeline,
  AgentExecutionResult,
} from "./specialist-agent-executor";
import {
  renderAnalysisReport,
  AnalysisReport,
  ReportSection,
  formatAgentOutput,
  AgentStructuredOutput,
} from "./output-formatting";

// ================================================================
// 任务拆解器
// ================================================================

export interface SubTask {
  id: string;
  name: string;
  agentId: SpecialistAgentType;
  params: Record<string, any>;
  dependencies: string[];
  status: "pending" | "running" | "completed" | "failed";
  result?: AgentExecutionResult;
}

export interface TaskDecomposition {
  originalQuery: string;
  taskDescription: string;
  subtasks: SubTask[];
  executionOrder: string[][];
}

const KEYWORD_AGENT_MAPPING: Array<{
  keywords: string[];
  agentId: SpecialistAgentType;
  taskName: string;
}> = [
  {
    keywords: ["客户", "营收", "订单", "表现", "top", "排名", "贡献"],
    agentId: "customer_analysis",
    taskName: "客户表现分析",
  },
  {
    keywords: ["同比", "环比", "去年", "同期", "对比", "增长", "变化"],
    agentId: "yoy_comparison",
    taskName: "同期对比分析",
  },
  {
    keywords: ["预测", "规划", "q4", "季度", "明年", "趋势", "预估", "模型"],
    agentId: "forecast_modeling",
    taskName: "趋势预测与规划",
  },
  {
    keywords: ["供应链", "供应商", "库存", "风险", "爆品"],
    agentId: "supply_chain_analysis",
    taskName: "供应链分析",
  },
  {
    keywords: ["营销", "推广", "渠道", "转化", "曝光", "gmv"],
    agentId: "marketing_analysis",
    taskName: "营销数据分析",
  },
  {
    keywords: ["导出", "报表", "excel", "pdf", "下载"],
    agentId: "report_export",
    taskName: "报表导出",
  },
];

export function decomposeTask(query: string, region?: string): TaskDecomposition {
  const lowerQuery = query.toLowerCase();
  const matchedAgents: Array<{ agentId: SpecialistAgentType; taskName: string }> = [];

  for (const mapping of KEYWORD_AGENT_MAPPING) {
    if (mapping.keywords.some(kw => lowerQuery.includes(kw))) {
      matchedAgents.push({ agentId: mapping.agentId, taskName: mapping.taskName });
    }
  }

  if (matchedAgents.length === 0) {
    matchedAgents.push({ agentId: "customer_analysis", taskName: "业务概览分析" });
  }

  const subtasks: SubTask[] = matchedAgents.map((m, idx) => ({
    id: `subtask_${idx + 1}`,
    name: m.taskName,
    agentId: m.agentId,
    params: {
      region: region || detectRegion(query) || "全部",
      period: "本月",
      forecastPeriod: detectForecastPeriod(query),
    },
    dependencies: idx === 0 ? [] : [`subtask_${idx}`],
    status: "pending",
  }));

  const executionOrder: string[][] = [];
  subtasks.forEach((task, idx) => {
    if (idx === 0) {
      executionOrder.push([task.id]);
    } else {
      executionOrder.push([task.id]);
    }
  });

  return {
    originalQuery: query,
    taskDescription: generateTaskDescription(query, matchedAgents.map(m => m.taskName)),
    subtasks,
    executionOrder,
  };
}

function detectRegion(query: string): string | undefined {
  const regions = ["华南", "华东", "华北", "华中", "西南", "西北", "东北"];
  for (const region of regions) {
    if (query.includes(region)) {
      return region;
    }
  }
  return undefined;
}

function detectForecastPeriod(query: string): string {
  if (query.includes("q4") || query.includes("Q4") || query.includes("第四季度")) return "Q4";
  if (query.includes("q3") || query.includes("Q3") || query.includes("第三季度")) return "Q3";
  if (query.includes("明年") || query.includes("2025") || query.includes("全年")) return "2025全年";
  return "Q4";
}

function generateTaskDescription(query: string, tasks: string[]): string {
  if (tasks.length === 1) {
    return tasks[0];
  }
  return tasks.slice(0, -1).join("、") + "与" + tasks[tasks.length - 1];
}

// ================================================================
// 结果汇总器
// ================================================================

function formatCurrency(value: number): string {
  if (value >= 1000000) {
    return `$${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `$${(value / 1000).toFixed(1)}K`;
  }
  return `$${value.toLocaleString()}`;
}

function buildCustomerTable(data: any): string {
  if (!data?.topCustomers || data.topCustomers.length === 0) {
    return "暂无客户数据";
  }

  const rows = data.topCustomers.map((c: any) => {
    const rank = c.rank || "-";
    const id = c.customerId || "-";
    const name = c.customerName ? `（${c.customerName}）` : "";
    const orders = c.orders ?? "-";
    const revenue = formatCurrency(c.revenue);
    const pct = c.percentage != null ? `${c.percentage}%` : "-";
    const activityMap: Record<string, string> = { high: "高", medium: "中", low: "低" };
    const activity = activityMap[c.activityLevel] || c.activityLevel || "-";
    return `| ${rank} | ${id}${name} | ${orders} | ${revenue} | ${pct} | ${activity} |`;
  }).join("\n");

  return `| 排名 | 客户ID | 订单数 | 总金额 | 占比 | 活跃度 |
| :--- | :--- | :---: | ---: | ---: | :---: |
${rows}`;
}

function buildYoYTable(data: any[]): string {
  if (!data || data.length === 0) {
    return "暂无对比数据";
  }

  const rows = data.map((item: any) => {
    const metric = item.metric || "-";
    const current = item.unit === "$" ? formatCurrency(item.current) : item.current.toLocaleString();
    const previous = item.unit === "$" ? formatCurrency(item.previous) : item.previous.toLocaleString();
    const change = item.changePercentage != null
      ? (item.changePercentage >= 0 ? `📈 增长 ${item.changePercentage}%` : `📉 下降 ${Math.abs(item.changePercentage)}%`)
      : "-";
    return `| **${metric}** | ${current} | ${previous} | ${change} |`;
  }).join("\n");

  return `| 指标 | 本期 | 去年同期 | 变化 |
| :--- | ---: | ---: | :---: |
${rows}`;
}

function buildForecastSection(data: any): string {
  if (!data) return "暂无预测数据";

  if (data.modelAvailable === false) {
    const revenue = data.forecastedRevenue ? formatCurrency(data.forecastedRevenue) : "暂无";
    const confidence = data.confidenceLevel != null ? `${data.confidenceLevel}%` : "未知";
    return `**⚠️ ${data.reason || "模型不可用"}**

**预估参考值（仅供参考）：**
- ${data.forecastPeriod || "预测期"}预估营收：${revenue}
- 预测方法：${data.methodology || "未知"}
- 置信度：${confidence}

> 注：由于数据量有限，以上为基于当前趋势的简单推演，仅供参考。建议积累更多数据后建立正式预测模型。`;
  }

  const revenue = data.forecastedRevenue ? formatCurrency(data.forecastedRevenue) : "暂无";
  const confidence = data.confidenceLevel != null ? `${data.confidenceLevel}%` : "未知";
  return `✅ 预测模型已建立

- ${data.forecastPeriod || "预测期"}预估营收：${revenue}
- 预测方法：${data.methodology || "未知"}
- 置信度：${confidence}`;
}

function buildKeyFindings(
  customerData?: any,
  yoyData?: any[],
  forecastData?: any
): string[] {
  const findings: string[] = [];

  if (customerData?.topCustomers && customerData.topCustomers.length > 0) {
    const topCount = customerData.topCustomers.length;
    const totalRevenue = customerData.totalRevenue || 0;
    const topRevenue = customerData.topCustomers.slice(0, 2).reduce((sum: number, c: any) => sum + (c.revenue || 0), 0);
    const topPct = totalRevenue > 0 ? Math.round((topRevenue / totalRevenue) * 100) : 0;
    findings.push(`**Top${Math.min(2, topCount)}客户贡献了约${topPct}%的营收**，客户集中度较高`);
    findings.push(`当前活跃客户${customerData.activeCustomers || 0}家，订单${customerData.totalOrders || 0}单`);
  }

  if (yoyData && yoyData.length > 0) {
    const revenueItem = yoyData.find((d: any) => d.metric === "营收");
    if (revenueItem) {
      const direction = revenueItem.changePercentage >= 0 ? "增长" : "下降";
      findings.push(`营收同比${direction}约${Math.abs(revenueItem.changePercentage)}%，整体趋势向好`);
    }
  }

  if (forecastData?.modelAvailable === false) {
    findings.push(`当前数据量不足以建立正式预测模型，建议启动数据采集任务积累样本`);
  }

  return findings;
}

function buildRecommendations(
  customerData?: any,
  yoyData?: any[],
  forecastData?: any
): string[] {
  const recommendations: string[] = [];

  if (customerData?.activeCustomers && customerData.activeCustomers < 5) {
    recommendations.push("**扩大客户基础**：当前活跃客户较少，建议加大新客户开发力度，降低对少数大客户的依赖");
  }

  if (customerData?.topCustomers && customerData.topCustomers.length > 0) {
    const top = customerData.topCustomers[0];
    const topPct = top?.percentage || 0;
    if (topPct > 40) {
      recommendations.push("**降低客户集中度风险**：Top1客户占比过高，建议拓展更多客户以分散风险");
    }
  }

  if (forecastData?.modelAvailable === false) {
    recommendations.push("**启动数据采集任务**：创建自动化数据采集任务，持续积累历史数据，为建立正式预测模型做准备");
  }

  recommendations.push("**建立常态化分析机制**：每周生成业务简报，持续跟踪关键指标变化");

  return recommendations;
}

export function assembleReport(
  query: string,
  results: AgentExecutionResult[],
  region?: string
): string {
  const customerResult = results.find(r => r.agentId === "customer_analysis");
  const yoyResult = results.find(r => r.agentId === "yoy_comparison");
  const forecastResult = results.find(r => r.agentId === "forecast_modeling");

  const customerData = customerResult?.output?.data;
  const yoyData = yoyResult?.output?.data;
  const forecastData = forecastResult?.output?.data;

  const sections: ReportSection[] = [];

  if (customerData) {
    sections.push({
      title: "客户表现分析",
      emoji: "👥",
      content: buildCustomerTable(customerData),
      keyFindings: buildKeyFindings(customerData, undefined, undefined).slice(0, 2),
    });
  }

  if (yoyData && Array.isArray(yoyData) && yoyData.length > 0) {
    sections.push({
      title: "去年同期对比分析",
      emoji: "📊",
      content: buildYoYTable(yoyData),
      keyFindings: buildKeyFindings(undefined, yoyData, undefined).slice(0, 1),
    });
  }

  if (forecastData) {
    sections.push({
      title: "预测模型与业务规划",
      emoji: "🔮",
      content: buildForecastSection(forecastData),
      keyFindings: buildKeyFindings(undefined, undefined, forecastData).slice(0, 1),
    });
  }

  const regionLabel = region || detectRegion(query) || "全区域";
  const summary = `根据您的需求，我已完成${regionLabel}的业务数据分析。以下是详细分析结果：`;

  const report: AnalysisReport = {
    title: `${regionLabel}业务分析报告`,
    emoji: "✅",
    summary,
    sections,
    recommendations: buildRecommendations(customerData, yoyData, forecastData),
  };

  const dataQualityNotes: string[] = [];
  const limitedData = results.filter(r => r.output?.meta.data_quality === "limited");
  const missingData = results.filter(r => r.output?.meta.data_quality === "missing");

  if (limitedData.length > 0) {
    const agentNames = limitedData.map(r => r.agentName).join("、");
    dataQualityNotes.push(`数据有限（${agentNames}）：分析结果基于现有数据，仅供参考`);
  }
  if (missingData.length > 0) {
    const agentNames = missingData.map(r => r.agentName).join("、");
    dataQualityNotes.push(`数据缺失（${agentNames}）：部分分析无法完成`);
  }

  if (dataQualityNotes.length > 0) {
    report.footerNote = dataQualityNotes.join("；");
  }

  const markdown = renderAnalysisReport(report);
  return formatAgentOutput(markdown);
}

// ================================================================
// 顶层调度 Agent 主入口
// ================================================================

export interface OrchestratorResult {
  success: boolean;
  taskDescription: string;
  subtasks: SubTask[];
  results: AgentExecutionResult[];
  report: string;
  internalData: {
    task_id: string;
    source: string;
    subtasks: SubTask[];
    raw_results: AgentExecutionResult[];
    generated_at: number;
  };
}

export async function orchestrateAnalysis(
  query: string,
  options: { region?: string; parallel?: boolean } = {}
): Promise<OrchestratorResult> {
  const { region, parallel = false } = options;

  const decomposition = decomposeTask(query, region);
  const results: AgentExecutionResult[] = [];

  for (const batch of decomposition.executionOrder) {
    if (parallel && batch.length > 1) {
      const batchResults = await Promise.all(
        batch.map(taskId => {
          const task = decomposition.subtasks.find(t => t.id === taskId);
          if (!task) return null;
          return executeSpecialistAgent(task.agentId, task.params);
        })
      );
      results.push(...batchResults.filter(Boolean) as AgentExecutionResult[]);
    } else {
      for (const taskId of batch) {
        const task = decomposition.subtasks.find(t => t.id === taskId);
        if (!task) continue;
        task.status = "running";
        const result = await executeSpecialistAgent(task.agentId, task.params);
        task.status = result.success ? "completed" : "failed";
        task.result = result;
        results.push(result);
      }
    }
  }

  const report = assembleReport(query, results, region);

  return {
    success: results.every(r => r.success),
    taskDescription: decomposition.taskDescription,
    subtasks: decomposition.subtasks,
    results,
    report,
    internalData: {
      task_id: `task_${Date.now()}`,
      source: "ceo_orchestrator",
      subtasks: decomposition.subtasks,
      raw_results: results,
      generated_at: Date.now(),
    },
  };
}

export default {
  decomposeTask,
  assembleReport,
  orchestrateAnalysis,
};
