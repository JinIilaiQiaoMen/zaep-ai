import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import {
  buildAISummary,
  detectWarnings,
  timeRangeLabels,
  type TimeGranularity,
  type TradeSummaryForAI,
} from "@/lib/trade-data";
import { getTradeDataSet } from "@/lib/trade-data-server";

// ============ System Prompt 模板 ============

function buildSystemPrompt(summary: TradeSummaryForAI): string {
  const { timeRangeLabel, metrics, topProducts, topCustomers, regionBreakdown, supplierSummary, warnings } = summary;

  const productTable = topProducts
    .map((p, i) => `${i + 1}. **${p.name}** — 营收 $${(p.revenue / 1000).toFixed(1)}K，毛利率 ${p.margin}%`)
    .join("\n");
  const customerTable = topCustomers
    .map((c, i) => `${i + 1}. **${c.name}** — ${c.orders} 笔订单，总金额 $${(c.revenue / 1000).toFixed(1)}K`)
    .join("\n");
  const regionBreakdownStr = regionBreakdown
    .map((r) => `- ${r.region}：$${(r.revenue / 1000).toFixed(1)}K (${r.percentage}%)`)
    .join("\n");
  const supplierStr = supplierSummary
    .map((s) => `- ${s.name}（${s.rating} 级，履约率 ${s.fulfillment}%）`)
    .join("\n");
  const warningStr =
    warnings.length > 0
      ? warnings.map((w) => `- [${w.level === "danger" ? "⚠️ 严重" : "⚡ 注意"}] ${w.message}${w.detail ? ` — ${w.detail}` : ""}`).join("\n")
      : "未检测到明显预警";

  return `你是一位资深的外贸业务数据分析师，拥有 15 年跨境贸易行业经验。请基于以下 ${timeRangeLabel} 的真实业务数据，做一份专业、有洞察力的业务分析报告。

## 业务数据概览

### 核心指标
- 总营收：$${(metrics.totalRevenue / 1000).toFixed(1)}K
- 总成本：$${(metrics.totalCost / 1000).toFixed(1)}K
- 总利润：$${(metrics.totalProfit / 1000).toFixed(1)}K
- 毛利率：${metrics.grossMargin}%
- 订单量：${metrics.totalOrders} 笔
- 客单价：$${metrics.avgOrderValue}
- 活跃客户：${metrics.activeCustomers} 位（新增 ${metrics.newCustomers}，流失 ${metrics.churnedCustomers}）
- 退换货率：${metrics.returnRate}%
- 逾期应收款：$${(metrics.overdueAR / 1000).toFixed(1)}K
- 供应商履约率：${metrics.supplierFulfillment}%
- 库存周转天数：${metrics.inventoryTurnover} 天
- 环比增长：${metrics.momGrowth}%
- 同比增长：${metrics.yoyGrowth}%

### 产品 TOP5
${productTable}

### 客户 TOP5
${customerTable}

### 区域分布
${regionBreakdownStr}

### 供应商状态
${supplierStr}

### 预警信号
${warningStr}

## 分析要求

请严格按照以下四个维度进行分析，每个维度都需要给出**数据解读 + 业务推断 + 具体建议**：

### 一、营收订单分析
- 营收趋势解读（环比/同比含义，增长驱动因素）
- 订单结构分析（大单/小单分布，客单价变化含义）
- 利润率健康度评估
- 给出 2-3 条可执行的营收增长建议

### 二、客户市场分析
- 客户结构诊断（VIP/Premium/Standard 分布，依赖度风险）
- 区域市场表现对比（哪个区域增长最快，哪个需关注）
- 客户生命周期分析（新增 vs 流失趋势）
- 给出 2-3 条客户拓展/留存策略建议

### 三、产品库存分析
- 产品组合健康度（爆款/热销/滞销结构）
- 库存效率评估（哪些产品库存不足/积压）
- 毛利率贡献分析（哪些产品利润最高/最低）
- 给出 2-3 条产品优化建议

### 四、供应链风险分析
- 供应商依赖度评估（单点风险识别）
- 履约表现分析（谁在拖后腿）
- 逾期应收款风险量化
- 给出 2-3 条供应链优化建议

## 输出格式

请用 Markdown 格式输出，标题使用 ###。在报告末尾，用以下 JSON 格式提供结构化摘要（放在三个反引号的 json 代码块中）：

\`\`\`json
{
  "overallRisk": "low|medium|high",
  "riskSummary": "一句话风险评估",
  "keyInsight": "核心洞察（一句话）",
  "topRecommendations": ["建议1", "建议2", "建议3"],
  "dimensionScores": {
    "revenue": 0-100,
    "customer": 0-100,
    "product": 0-100,
    "supplyChain": 0-100
  }
}
\`\`\`

请确保：
1. 每个推断必须有数据支撑，不要做空洞的泛泛之谈
2. 建议必须具体、可执行，不要写"加强管理"这类空话
3. 对预警信号要重点分析，给出应对时间建议（如"建议在 3 个工作日内处理"）
4. 语言专业但不生硬，像是一位有经验的分析师在向业务负责人汇报`;
}

// ============ 结构化 JSON 解析 ============

interface AnalysisResult {
  overallRisk: "low" | "medium" | "high";
  riskSummary: string;
  keyInsight: string;
  topRecommendations: string[];
  dimensionScores: {
    revenue: number;
    customer: number;
    product: number;
    supplyChain: number;
  };
}

function parseAnalysisResult(content: string): AnalysisResult | null {
  try {
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[1]);
    // 基本校验
    if (
      !parsed.overallRisk ||
      !parsed.topRecommendations ||
      !parsed.dimensionScores
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// ============ API 路由 ============

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const timeRange: TimeGranularity = body.timeRange || "6m";

    // 构建数据摘要
    const dataSet = await getTradeDataSet();
    const summary = buildAISummary(dataSet, timeRange);
    const systemPrompt = buildSystemPrompt(summary);

    // 初始化 LLM 客户端
    const config = new Config();
    const client = new LLMClient(config);

    const encoder = new TextEncoder();
    let isClosed = false;

    const stream = new ReadableStream({
      async start(controller) {
        const safeEnqueue = (data: Uint8Array) => {
          if (!isClosed) {
            try {
              controller.enqueue(data);
            } catch {
              isClosed = true;
            }
          }
        };

        const safeClose = () => {
          if (!isClosed) {
            try {
              controller.close();
              isClosed = true;
            } catch {
              // 忽略关闭错误
            }
          }
        };

        try {
          // 阶段 1：数据汇总
          safeEnqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "progress",
                phase: "data",
                content: `📊 已完成 ${timeRangeLabels[timeRange]} 数据汇总，共 ${summary.metrics.totalOrders} 笔订单、${summary.metrics.activeCustomers} 位活跃客户\n\n`,
              })}\n\n`
            )
          );

          // 阶段 2：预警扫描
          const warnings = detectWarnings(dataSet, summary.metrics);
          if (warnings.length > 0) {
            safeEnqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "progress",
                  phase: "warnings",
                  content: `⚠️ 检出 ${warnings.length} 条预警信号，已纳入分析范围\n\n`,
                  warnings,
                })}\n\n`
              )
            );
          } else {
            safeEnqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "progress",
                  phase: "warnings",
                  content: `✅ 未检测到明显风险信号\n\n`,
                  warnings: [],
                })}\n\n`
              )
            );
          }

          // 阶段 3：AI 分析
          safeEnqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "progress",
                phase: "analyzing",
                content: "🤖 AI 正在分析业务数据，从营收、客户、产品、供应链四个维度进行深度解读...\n\n",
              })}\n\n`
            )
          );

          const messages = [
            { role: "system" as const, content: systemPrompt },
            {
              role: "user" as const,
              content: `请基于以上 ${timeRangeLabels[timeRange]} 的业务数据生成四维度分析报告。注意：每个推断必须有数据支撑，建议必须具体可执行。`,
            },
          ];

          const llmStream = client.stream(messages, {
            model: "doubao-seed-1-8-251228",
            temperature: 0.7,
          });

          let fullContent = "";

          for await (const chunk of llmStream) {
            if (isClosed) break;
            if (chunk.content) {
              const text =
                typeof chunk.content === "string"
                  ? chunk.content
                  : String(chunk.content);
              fullContent += text;
              safeEnqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: "analysis",
                    content: text,
                  })}\n\n`
                )
              );
            }
          }

          if (!isClosed) {
            // 阶段 4：解析结构化结果
            const analysisResult = parseAnalysisResult(fullContent);

            safeEnqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "complete",
                  summary,
                  warnings,
                  analysis: {
                    raw: fullContent,
                    structured: analysisResult || {
                      overallRisk: "medium",
                      riskSummary: "AI 分析完成，请查看详细报告",
                      keyInsight: "数据已生成完整分析",
                      topRecommendations: [
                        "定期复查业务数据趋势",
                        "关注预警信号及时响应",
                        "优化高利润产品线",
                      ],
                      dimensionScores: {
                        revenue: 70,
                        customer: 65,
                        product: 72,
                        supplyChain: 68,
                      },
                    },
                  },
                })}\n\n`
              )
            );

            safeEnqueue(encoder.encode(`data: [DONE]\n\n`));
          }

          safeClose();
        } catch (error) {
          console.error("[Trade Analysis] Stream error:", error);
          if (!isClosed) {
            safeEnqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "error",
                  message: "AI 分析生成失败，请稍后重试",
                })}\n\n`
              )
            );
          }
          safeClose();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("[Trade Analysis] API error:", error);
    return new Response(JSON.stringify({ error: "服务器内部错误" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
