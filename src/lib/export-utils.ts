import { writeFile, utils } from "xlsx";
import type { TradeSummaryForAI, AnalysisWarning } from "@/lib/trade-data";

export interface ExportOptions {
  fileName?: string;
  format?: "xlsx" | "csv";
}

export interface ReportData {
  title?: string;
  summary?: Record<string, any>;
  tables?: Array<{
    name: string;
    headers: string[];
    data: any[][];
  }>;
  charts?: Array<{
    name: string;
    description: string;
    data: any[];
  }>;
}

export const exportToExcel = async (reportData: ReportData, options: ExportOptions = {}) => {
  const {
    fileName = `外贸业务报告_${new Date().toLocaleDateString("zh-CN")}`,
    format = "xlsx"
  } = options;

  const wb = utils.book_new();

  if (reportData.title) {
    const titleData = [[reportData.title], [""]];
    const wsTitle = utils.aoa_to_sheet(titleData);
    utils.book_append_sheet(wb, wsTitle, "报告");
  }

  if (reportData.summary && Object.keys(reportData.summary).length > 0) {
    const summaryData = [["关键指标"], ...Object.entries(reportData.summary).map(([key, value]) => [key, value])];
    const wsSummary = utils.aoa_to_sheet(summaryData);
    utils.book_append_sheet(wb, wsSummary, "关键指标");
  }

  if (reportData.tables && reportData.tables.length > 0) {
    reportData.tables.forEach((table) => {
      const tableData = [
        [table.name],
        table.headers,
        ...table.data
      ];
      const wsTable = utils.aoa_to_sheet(tableData);
      utils.book_append_sheet(wb, wsTable, table.name.substring(0, 31));
    });
  }

  if (reportData.charts && reportData.charts.length > 0) {
    reportData.charts.forEach((chart) => {
      const chartData = [
        [chart.name],
        [chart.description],
        ...Object.entries(chart.data[0] || {}).map(([key]) => [key]),
        ...chart.data.map(row => Object.values(row))
      ];
      const wsChart = utils.aoa_to_sheet(chartData);
      utils.book_append_sheet(wb, wsChart, chart.name.substring(0, 31));
    });
  }

  const extension = format === "xlsx" ? ".xlsx" : ".csv";
  const fullFileName = `${fileName}${extension}`;

  if (format === "csv") {
    const csvContent = utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", fullFileName);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } else {
    writeFile(wb, fullFileName);
  }

  return fullFileName;
};

export const exportDashboardReport = async (data: {
  stats: any;
  monthlyRevenue: any[];
  regionData: any[];
  productSales?: any[];
  recentOrders?: any[];
  // Phase 3: AI 分析扩展字段
  _aiSummary?: TradeSummaryForAI;
  _warnings?: AnalysisWarning[];
  _analysisResult?: {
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
  };
  _analysisText?: string;
}) => {
  const reportData: ReportData = {
    title: "外贸业务分析报告",
    summary: {
      "总营收": `$${(data.stats.totalRevenue / 1000).toFixed(1)}K`,
      "订单总数": data.stats.totalOrders.toString(),
      "平均订单金额": `$${data.stats.avgOrderValue.toFixed(0)}`,
      "增长率": `${data.stats.growthRate}%`,
      "生成时间": new Date().toLocaleString("zh-CN")
    },
    tables: [
      {
        name: "月度营收趋势",
        headers: ["月份", "营收", "订单数"],
        data: data.monthlyRevenue.map(item => [
          item.month,
          `$${item.revenue.toLocaleString()}`,
          item.orders.toString()
        ])
      },
      {
        name: "区域销售分布",
        headers: ["区域", "占比", "颜色"],
        data: data.regionData.map(item => [
          item.name,
          `${item.value}%`,
          item.color
        ])
      }
    ]
  };

  if (data.productSales && data.productSales.length > 0) {
    reportData.tables!.push({
      name: "产品销售排行",
      headers: ["产品名称", "销售额", "占比"],
      data: data.productSales.map(item => [
        item.name,
        `$${item.value.toLocaleString()}`,
        `${item.percentage}%`
      ])
    });
  }

  if (data.recentOrders && data.recentOrders.length > 0) {
    reportData.tables!.push({
      name: "最近订单",
      headers: ["订单号", "客户", "金额", "状态"],
      data: data.recentOrders.map(order => [
        order.id,
        order.customer,
        `$${order.amount.toLocaleString()}`,
        order.status
      ])
    });
  }

  // ============ Phase 3: AI 分析扩展 Sheets ============

  // Sheet: 业务分析摘要（基于 TradeSummaryForAI 数据）
  if (data._aiSummary) {
    const s = data._aiSummary;
    const analysisData: any[][] = [];

    // 分区1：关键指标
    analysisData.push(["【关键指标】"]);
    analysisData.push(["指标", "数值"]);
    analysisData.push(["总营收", `$${(s.metrics.totalRevenue / 1000).toFixed(1)}K`]);
    analysisData.push(["毛利率", `${s.metrics.grossMargin}%`]);
    analysisData.push(["环比增长", `${s.metrics.momGrowth}%`]);
    analysisData.push(["活跃客户", s.metrics.activeCustomers.toString()]);
    analysisData.push(["新增客户", s.metrics.newCustomers.toString()]);
    analysisData.push(["流失客户", s.metrics.churnedCustomers.toString()]);
    analysisData.push(["平均订单金额", `$${s.metrics.avgOrderValue.toLocaleString()}`]);
    analysisData.push(["退货率", `${s.metrics.returnRate}%`]);
    analysisData.push(["逾期应收", `$${(s.metrics.overdueAR / 1000).toFixed(1)}K`]);
    analysisData.push(["供应商履约率", `${s.metrics.supplierFulfillment}%`]);
    analysisData.push([""]);

    // 分区2：热销产品 TOP 5
    analysisData.push(["【热销产品 TOP 5】"]);
    analysisData.push(["排名", "产品名称", "销售额", "毛利率"]);
    s.topProducts.forEach((p, i) => {
      analysisData.push([
        `#${i + 1}`,
        p.name,
        `$${(p.revenue / 1000).toFixed(1)}K`,
        `${p.margin}%`,
      ]);
    });
    analysisData.push([""]);

    // 分区3：大客户 TOP 5
    analysisData.push(["【大客户 TOP 5】"]);
    analysisData.push(["排名", "客户名称", "订单数", "贡献营收"]);
    s.topCustomers.forEach((c, i) => {
      analysisData.push([
        `#${i + 1}`,
        c.name,
        c.orders.toString(),
        `$${(c.revenue / 1000).toFixed(1)}K`,
      ]);
    });
    analysisData.push([""]);

    // 分区4：区域分布
    analysisData.push(["【区域销售分布】"]);
    analysisData.push(["区域", "营收", "占比"]);
    s.regionBreakdown.forEach((r) => {
      analysisData.push([r.region, `$${(r.revenue / 1000).toFixed(1)}K`, `${r.percentage}%`]);
    });
    analysisData.push([""]);

    // 分区5：供应商状态
    analysisData.push(["【供应商状态】"]);
    analysisData.push(["供应商", "评级", "履约率"]);
    s.supplierSummary.forEach((sup) => {
      analysisData.push([sup.name, sup.rating, `${sup.fulfillment}%`]);
    });

    const wsAnalysis = utils.aoa_to_sheet(analysisData);
    // 设置列宽
    wsAnalysis["!cols"] = [
      { wch: 18 },
      { wch: 22 },
      { wch: 16 },
      { wch: 12 },
    ];
    utils.book_append_sheet(wb, wsAnalysis, "业务分析摘要");
  }

  // Sheet: 预警详情
  if (data._warnings && data._warnings.length > 0) {
    const warningData: any[][] = [
      ["【风险预警明细】"],
      ["类型", "等级", "预警信息", "详情"],
    ];
    const typeLabels: Record<string, string> = {
      payment: "付款风险",
      stock: "库存风险",
      supplier: "供应商风险",
      customer: "客户风险",
    };
    const levelLabels: Record<string, string> = {
      danger: "严重",
      warning: "注意",
    };
    data._warnings.forEach((w) => {
      warningData.push([
        typeLabels[w.type] || w.type,
        levelLabels[w.level] || w.level,
        w.message,
        w.detail || "",
      ]);
    });
    const wsWarnings = utils.aoa_to_sheet(warningData);
    wsWarnings["!cols"] = [
      { wch: 14 },
      { wch: 8 },
      { wch: 40 },
      { wch: 30 },
    ];
    utils.book_append_sheet(wb, wsWarnings, "预警详情");
  }

  // Sheet: AI 分析结果（四维评分 + 建议）
  if (data._analysisResult) {
    const r = data._analysisResult;
    const resultData: any[][] = [];

    resultData.push(["【AI 分析结果】"]);
    resultData.push([""]);

    resultData.push(["整体风险等级", r.overallRisk === "high" ? "高风险" : r.overallRisk === "medium" ? "中风险" : "低风险"]);
    resultData.push(["风险概要", r.riskSummary]);
    resultData.push(["核心洞察", r.keyInsight]);
    resultData.push([""]);

    // 四维健康度
    resultData.push(["【四维健康度评分】"]);
    resultData.push(["维度", "评分", "状态"]);
    const dims = [
      { key: "revenue", label: "营收/订单" },
      { key: "customer", label: "客户/市场" },
      { key: "product", label: "产品/库存" },
      { key: "supplyChain", label: "供应链/风险" },
    ] as const;
    dims.forEach((d) => {
      const score = r.dimensionScores[d.key];
      const status = score >= 80 ? "健康" : score >= 60 ? "关注" : "预警";
      resultData.push([d.label, `${score}/100`, status]);
    });
    resultData.push([""]);

    // 优化建议
    resultData.push(["【优化建议 TOP " + r.topRecommendations.length + "】"]);
    resultData.push(["序号", "建议内容"]);
    r.topRecommendations.forEach((rec, i) => {
      resultData.push([`${i + 1}`, rec]);
    });

    const wsResult = utils.aoa_to_sheet(resultData);
    wsResult["!cols"] = [
      { wch: 18 },
      { wch: 12 },
      { wch: 50 },
      { wch: 18 },
    ];
    utils.book_append_sheet(wb, wsResult, "AI 分析结果");
  }

  // Sheet: AI 分析全文（Markdown 原始输出）
  if (data._analysisText) {
    const textLines = data._analysisText.split("\n");
    const textData = [["AI 分析报告全文"], [""], ...textLines.map((line) => [line])];
    const wsText = utils.aoa_to_sheet(textData);
    wsText["!cols"] = [{ wch: 80 }];
    utils.book_append_sheet(wb, wsText, "AI分析全文");
  }

  return exportToExcel(reportData);
};

export const exportGlobalDashboardReport = async (data: {
  stats: any;
  countrySales: any[];
  regionDistribution: any[];
  monthlyRevenue: any[];
}) => {
  const reportData: ReportData = {
    title: "全球业务分析报告",
    summary: {
      "全球营收": `$${(data.stats.totalRevenue / 1000).toFixed(1)}K`,
      "订单总数": data.stats.totalOrders.toString(),
      "覆盖国家": data.stats.countries.toString(),
      "平均订单": `$${data.stats.avgOrderValue.toFixed(0)}`,
      "生成时间": new Date().toLocaleString("zh-CN")
    },
    tables: [
      {
        name: "国家销售排名",
        headers: ["国家", "销售占比"],
        data: data.countrySales.map(item => [item.name, `${item.value}%`])
      },
      {
        name: "区域分布",
        headers: ["区域", "占比"],
        data: data.regionDistribution.map(item => [item.name, `${item.value}%`])
      },
      {
        name: "月度营收趋势",
        headers: ["月份", "营收", "订单数"],
        data: data.monthlyRevenue.map(item => [
          item.month,
          `$${item.revenue.toLocaleString()}`,
          item.orders.toString()
        ])
      }
    ]
  };

  return exportToExcel(reportData);
};
