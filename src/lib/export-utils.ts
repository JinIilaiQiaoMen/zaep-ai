import { writeFile, utils } from "xlsx";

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
