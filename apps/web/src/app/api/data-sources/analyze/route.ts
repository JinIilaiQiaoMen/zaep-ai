import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { dataSourceManager, analysisReportManager } from "@/storage/database/dataSourceManager";
import { LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent, extractContentFromChunk, isInvalidResult } from "@/lib/llm-utils";

/**
 * POST /api/data-sources/analyze
 * 分析数据源并生成报告
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { dataSourceId, type = "overview", createdBy = "system" } = body;

    if (!dataSourceId) {
      return NextResponse.json(
        { success: false, error: "请提供数据源ID" },
        { status: 400 }
      );
    }

    // 获取数据源
    const dataSource = await dataSourceManager.getById(dataSourceId);
    if (!dataSource) {
      return NextResponse.json(
        { success: false, error: "数据源不存在" },
        { status: 404 }
      );
    }

    if (dataSource.status !== "ready") {
      return NextResponse.json(
        { success: false, error: "数据源尚未准备就绪，请等待解析完成" },
        { status: 400 }
      );
    }

    // 生成分析报告
    const report = await generateAnalysisReport(dataSource, type, createdBy);

    // 保存报告
    const savedReport = await analysisReportManager.create({
      dataSourceId,
      title: report.title,
      type,
      config: body.config,
      summary: report.summary,
      insights: report.insights,
      charts: report.charts,
      createdBy,
    });

    return NextResponse.json({
      success: true,
      data: savedReport,
    });
  } catch (error) {
    console.error("[DataSources Analyze API] POST error:", error);
    return NextResponse.json(
      { success: false, error: "数据分析失败" },
      { status: 500 }
    );
  }
}

/**
 * 生成分析报告
 */
async function generateAnalysisReport(
  dataSource: any,
  type: string,
  createdBy: string
): Promise<{
  title: string;
  summary: string;
  insights: Array<{ type: string; title: string; description: string; data?: any }>;
  charts: Array<{ type: string; title: string; data: any }>;
}> {
  const data = dataSource.data || [];
  const columns = dataSource.columns || [];

  // 构建数据摘要
  const dataPreview = data.slice(0, 10);
  const columnInfo = columns.map((c: { name: string; type: string }) => `${c.name}: ${c.type}`).join(", ");

  // 根据分析类型生成不同的提示词
  const prompts: Record<string, string> = {
    overview: `你是一位数据分析专家。请分析以下数据并提供概览报告。

## 数据信息
- 数据源: ${dataSource.name}
- 总行数: ${dataSource.rowCount}
- 列数: ${dataSource.columnCount}
- 列信息: ${columnInfo}

## 数据预览 (前10行)
\`\`\`json
${JSON.stringify(dataPreview, null, 2)}
\`\`\`

## 分析要求
请提供：
1. 数据概览摘要 (3-5句话)
2. 关键洞察 (3-5条，每条包含类型、标题和详细描述)
3. 建议的可视化图表 (2-3个，包含图表类型、标题和数据结构)

请以JSON格式返回：
{
  "title": "数据分析报告 - ${dataSource.name}",
  "summary": "概览摘要...",
  "insights": [
    { "type": "trend|anomaly|opportunity|risk", "title": "洞察标题", "description": "详细描述", "data": {} }
  ],
  "charts": [
    { "type": "bar|line|pie|table", "title": "图表标题", "data": {} }
  ]
}`,
    trend: `你是一位数据分析专家。请分析以下数据的趋势。

## 数据信息
- 数据源: ${dataSource.name}
- 总行数: ${dataSource.rowCount}
- 列数: ${dataSource.columnCount}
- 列信息: ${columnInfo}

## 数据预览 (前10行)
\`\`\`json
${JSON.stringify(dataPreview, null, 2)}
\`\`\`

## 分析要求
请重点分析：
1. 时间趋势或序列趋势
2. 增长/下降趋势
3. 周期性模式

请以JSON格式返回：
{
  "title": "趋势分析 - ${dataSource.name}",
  "summary": "趋势摘要...",
  "insights": [
    { "type": "trend", "title": "趋势洞察", "description": "详细描述", "data": {} }
  ],
  "charts": [
    { "type": "line", "title": "趋势图", "data": {} }
  ]
}`,
    comparison: `你是一位数据分析专家。请分析以下数据的对比情况。

## 数据信息
- 数据源: ${dataSource.name}
- 总行数: ${dataSource.rowCount}
- 列数: ${dataSource.columnCount}
- 列信息: ${columnInfo}

## 数据预览 (前10行)
\`\`\`json
${JSON.stringify(dataPreview, null, 2)}
\`\`\`

## 分析要求
请重点分析：
1. 不同维度之间的对比
2. 差异较大的项目
3. 对比的关键发现

请以JSON格式返回：
{
  "title": "对比分析 - ${dataSource.name}",
  "summary": "对比摘要...",
  "insights": [
    { "type": "comparison", "title": "对比洞察", "description": "详细描述", "data": {} }
  ],
  "charts": [
    { "type": "bar", "title": "对比图", "data": {} }
  ]
}`,
  };

  const prompt = prompts[type] || prompts.overview;

  // 调用 LLM 生成分析
  const config = new Config();
  const client = new LLMClient(config);

  let result = "";
  try {
    const stream = client.stream([{ role: "user", content: prompt }]);
    result = await collectStreamContent(stream);

    if (isInvalidResult(result)) {
      const response = await client.invoke([{ role: "user", content: prompt }]);
      result = extractContentFromChunk(response);
    }
  } catch (error) {
    console.error("[Analyze] LLM call failed:", error);
    // 返回默认报告
    return {
      title: `数据分析报告 - ${dataSource.name}`,
      summary: `该数据源包含 ${dataSource.rowCount} 行数据，共 ${dataSource.columnCount} 个字段。`,
      insights: [
        {
          type: "info",
          title: "数据规模",
          description: `数据集包含 ${dataSource.rowCount} 条记录`,
        },
      ],
      charts: [],
    };
  }

  // 解析 LLM 响应
  try {
    // 提取 JSON
    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (parseError) {
    console.error("[Analyze] Parse error:", parseError);
  }

  // 返回默认报告
  return {
    title: `数据分析报告 - ${dataSource.name}`,
    summary: result.substring(0, 500),
    insights: [],
    charts: [],
  };
}

/**
 * GET /api/data-sources/analyze
 * 获取分析报告列表
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const dataSourceId = searchParams.get("dataSourceId") || undefined;
    const type = searchParams.get("type") || undefined;

    const reports = await analysisReportManager.getAll({ dataSourceId, type });

    return NextResponse.json({
      success: true,
      data: reports,
    });
  } catch (error) {
    console.error("[DataSources Analyze API] GET error:", error);
    return NextResponse.json(
      { success: false, error: "获取分析报告失败" },
      { status: 500 }
    );
  }
}
