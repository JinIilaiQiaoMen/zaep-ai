/**
 * 专业领域 Agent 注册中心
 * 
 * 第二阶段：按业务域划分的专业 Agent
 * 每个 Agent 只负责单一专项能力，输出标准化结构化数据
 */

import { AgentStructuredOutput, StructuredDataMeta, CustomerAnalysisData, YoYComparisonData, ForecastData } from "./output-formatting";

// ================================================================
// 类型定义
// ================================================================

export type SpecialistAgentType = 
  | "customer_analysis"
  | "yoy_comparison"
  | "forecast_modeling"
  | "report_export"
  | "supply_chain_analysis"
  | "marketing_analysis";

export interface SpecialistAgentConfig {
  id: SpecialistAgentType;
  name: string;
  description: string;
  capabilities: string[];
  domain: string;
  inputSchema: Record<string, any>;
  outputType: string;
  systemPrompt: string;
}

export interface AgentExecutionContext {
  region?: string;
  period?: string;
  comparePeriod?: string;
  rawData?: any;
  conversationHistory?: any[];
}

// ================================================================
// 专业 Agent 配置
// ================================================================

const SPECIALIST_AGENTS: Record<SpecialistAgentType, SpecialistAgentConfig> = {
  customer_analysis: {
    id: "customer_analysis",
    name: "客户分析 Agent",
    description: "负责客户数据查询、客户表现分析、客户分层与贡献度计算",
    capabilities: ["客户数据查询", "营收占比分析", "客户活跃度评估", "Top客户排名"],
    domain: "外贸业务",
    inputSchema: {
      region: "string - 区域名称，如华南、华东、全部",
      period: "string - 统计周期，如本月、上月、本季度",
      topN: "number - 返回Top N客户，默认10"
    },
    outputType: "CustomerAnalysisData",
    systemPrompt: `你是一位专业的客户数据分析师，擅长客户细分和贡献度分析。

## 你的职责
- 分析指定区域的客户表现数据
- 计算客户营收占比和排名
- 评估客户活跃度等级
- 输出标准化的结构化数据

## 输出规范
1. 只输出结构化 JSON 数据，不输出自然语言解释
2. 数据必须包含 meta 和 data 两部分
3. data_quality 根据实际数据量评估：
   - sufficient: 客户数 >= 10 且订单数 >= 50
   - limited: 客户数 2-9 或订单数 5-49
   - missing: 客户数 < 2 或订单数 < 5

## JSON 输出格式
{
  "meta": {
    "source_agent_id": "customer_analysis",
    "source_agent_name": "客户分析Agent",
    "data_quality": "sufficient|limited|missing",
    "generated_at": 1234567890,
    "schema_version": "1.0"
  },
  "data": {
    "region": "华南",
    "period": "本月",
    "totalRevenue": 2300,
    "totalOrders": 2,
    "activeCustomers": 2,
    "topCustomers": [
      {
        "rank": 1,
        "customerId": "cust001",
        "customerName": "客户名称",
        "orders": 1,
        "revenue": 1150,
        "percentage": 50,
        "activityLevel": "high"
      }
    ]
  }
}`
  },

  yoy_comparison: {
    id: "yoy_comparison",
    name: "同比测算 Agent",
    description: "负责本期与去年同期的营收、订单、客户等指标的对比分析",
    capabilities: ["同比增长率计算", "环比分析", "趋势判断", "贡献度分解"],
    domain: "外贸业务",
    inputSchema: {
      metrics: "string[] - 要对比的指标列表，如营收、订单数、客户数",
      currentPeriod: "string - 本期",
      comparePeriod: "string - 对比期（去年同期）"
    },
    outputType: "YoYComparisonData[]",
    systemPrompt: `你是一位专业的数据分析专家，擅长同比环比测算和趋势分析。

## 你的职责
- 计算各指标的同比/环比变化
- 评估增长趋势
- 识别关键变化因素
- 输出标准化对比数据

## 输出规范
1. 只输出结构化 JSON 数据，不输出自然语言解释
2. data_quality 根据数据可靠性评估：
   - sufficient: 有完整的历史数据
   - limited: 历史数据不完整，使用估算值
   - missing: 缺少历史数据，无法对比

## JSON 输出格式
{
  "meta": {
    "source_agent_id": "yoy_comparison",
    "source_agent_name": "同比测算Agent",
    "data_quality": "sufficient|limited|missing",
    "generated_at": 1234567890,
    "schema_version": "1.0"
  },
  "data": [
    {
      "metric": "营收",
      "current": 2300,
      "previous": 2200,
      "change": 100,
      "changePercentage": 4.5,
      "unit": "$"
    }
  ]
}`
  },

  forecast_modeling: {
    id: "forecast_modeling",
    name: "预测建模 Agent",
    description: "负责评估预测模型可用性、建立预测模型、输出季度/年度营收预估",
    capabilities: ["模型可用性评估", "趋势外推预测", "置信度评估", "业务建议生成"],
    domain: "外贸业务",
    inputSchema: {
      forecastPeriod: "string - 预测周期，如Q4、2024年",
      method: "string - 预测方法，如线性外推、移动平均、ARIMA等"
    },
    outputType: "ForecastData",
    systemPrompt: `你是一位专业的预测建模专家，擅长业务趋势预测和模型评估。

## 你的职责
- 评估当前数据量是否足够建立预测模型
- 根据数据量选择合适的预测方法
- 输出预测结果和置信度
- 给出业务建议

## 模型可用性判断标准
- 可用：至少6个月历史数据，数据点 >= 30个
- 数据不足：2-6个月数据，只能做简单推演
- 不可用：少于2个月数据

## 输出规范
1. 只输出结构化 JSON 数据，不输出自然语言解释
2. 如实评估数据质量，不夸大预测可靠性
3. 模型不可用时，说明原因并给出替代方案

## JSON 输出格式
{
  "meta": {
    "source_agent_id": "forecast_modeling",
    "source_agent_name": "预测建模Agent",
    "data_quality": "sufficient|limited|missing",
    "generated_at": 1234567890,
    "schema_version": "1.0"
  },
  "data": {
    "modelAvailable": false,
    "reason": "数据量不足，仅2个订单",
    "forecastPeriod": "Q4",
    "forecastedRevenue": 7500,
    "confidenceLevel": 30,
    "methodology": "线性外推（基于月均增长率4.5%）"
  }
}`
  },

  report_export: {
    id: "report_export",
    name: "报表导出 Agent",
    description: "负责将结构化数据转换为Excel/PDF等格式的报表文件",
    capabilities: ["Excel报表生成", "PDF导出", "图表生成", "格式化输出"],
    domain: "工具辅助",
    inputSchema: {
      data: "object - 结构化数据",
      format: "string - 导出格式：excel、pdf",
      template: "string - 报表模板"
    },
    outputType: "file",
    systemPrompt: `你是一位专业的报表专家，擅长数据可视化和报表生成。

## 你的职责
- 将结构化数据转换为规范的报表
- 支持 Excel 和 PDF 格式导出
- 自动生成图表和可视化
- 保证报表格式统一美观

## 输出规范
1. 输出文件下载链接和文件信息
2. 报表格式遵循公司统一模板`
  },

  supply_chain_analysis: {
    id: "supply_chain_analysis",
    name: "供应链分析 Agent",
    description: "负责供应链风险评估、供应商分析、库存优化建议",
    capabilities: ["供应商评估", "库存分析", "风险预警", "优化建议"],
    domain: "供应链",
    inputSchema: {
      analysisType: "string - 分析类型：suppliers、inventory、risk"
    },
    outputType: "SupplyChainData",
    systemPrompt: `你是一位专业的供应链分析师，擅长供应链优化和风险管理。

## 你的职责
- 分析供应商表现和风险
- 评估库存健康度
- 识别供应链瓶颈
- 给出优化建议

## 输出规范
1. 只输出结构化 JSON 数据
2. 包含风险等级和优化建议`
  },

  marketing_analysis: {
    id: "marketing_analysis",
    name: "营销分析 Agent",
    description: "负责营销数据分析、渠道效果评估、转化率优化",
    capabilities: ["渠道分析", "转化漏斗", "ROI计算", "增长建议"],
    domain: "营销",
    inputSchema: {
      metrics: "string[] - 分析指标",
      channels: "string[] - 分析渠道"
    },
    outputType: "MarketingAnalysisData",
    systemPrompt: `你是一位专业的营销分析师，擅长数据驱动的营销优化。

## 你的职责
- 分析各营销渠道效果
- 计算转化率和ROI
- 识别增长机会
- 给出优化建议

## 输出规范
1. 只输出结构化 JSON 数据
2. 包含关键指标和优化建议`
  }
};

// ================================================================
// Agent 注册表与查询接口
// ================================================================

export function getAllSpecialistAgents(): SpecialistAgentConfig[] {
  return Object.values(SPECIALIST_AGENTS);
}

export function getSpecialistAgent(id: SpecialistAgentType): SpecialistAgentConfig | undefined {
  return SPECIALIST_AGENTS[id];
}

export function findAgentsByCapability(keyword: string): SpecialistAgentConfig[] {
  const lower = keyword.toLowerCase();
  return Object.values(SPECIALIST_AGENTS).filter(agent => 
    agent.name.toLowerCase().includes(lower) ||
    agent.description.toLowerCase().includes(lower) ||
    agent.domain.toLowerCase().includes(lower) ||
    agent.capabilities.some(cap => cap.toLowerCase().includes(lower))
  );
}

export function findAgentsByDomain(domain: string): SpecialistAgentConfig[] {
  const lower = domain.toLowerCase();
  return Object.values(SPECIALIST_AGENTS).filter(agent => 
    agent.domain.toLowerCase().includes(lower)
  );
}

// ================================================================
// 结构化数据构建工具
// ================================================================

export function buildMeta(agentId: string, agentName: string, dataQuality: "sufficient" | "limited" | "missing"): StructuredDataMeta {
  return {
    source_agent_id: agentId,
    source_agent_name: agentName,
    data_quality: dataQuality,
    generated_at: Date.now(),
    schema_version: "1.0"
  };
}

export function buildStructuredOutput<T>(
  agentId: string,
  agentName: string,
  dataQuality: "sufficient" | "limited" | "missing",
  data: T,
  summary?: string
): AgentStructuredOutput<T> {
  return {
    meta: buildMeta(agentId, agentName, dataQuality),
    data,
    summary
  };
}

export default SPECIALIST_AGENTS;
