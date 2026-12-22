/**
 * 统一输出格式规范
 * 
 * 第一阶段：Markdown 输出格式化 + 严格输出规范
 * 第二阶段：结构化数据协议
 * 第三阶段：多 Agent 协作输出模板
 */

// ================================================================
// 一、Markdown 输出规范（System Prompt 用）
// ================================================================

export const MARKDOWN_OUTPUT_STANDARD = `
## 输出格式规范（强制执行）

### 1. 标题层级规范
- 报告大标题使用 ## （二级标题），如：## 客户分析报告
- 模块标题使用 ### （三级标题），如：### 1. 客户表现分析
- 子模块使用 #### （四级标题），如：#### 1.1 营收构成
- 标题前保留空行，标题后紧跟内容
- 标题中使用 emoji 增强可读性，如：### ✅ 已完成：华南区域客户分析

### 2. 表格格式规范（最重要）
- 表格必须使用标准 Markdown 格式，**每一行单独占一行**
- 表头行：| 列名1 | 列名2 | 列名3 |
- 分隔行：| :--- | :---: | ---: | （左对齐 / 居中 / 右对齐）
- 数据行：| 值1 | 值2 | 值3 |
- **严禁将多行表格内容挤在同一行**
- 每列对齐方式：文字左对齐、数字右对齐、指标居中
- 表格前后各保留一个空行
- 金额统一格式：$1,234 / ¥5,678 / ￥9,999（千分位）
- 百分比统一格式：12.5%（保留1位小数）
- 空单元格使用 "—" 或 "-" 填充，不要留空

### 3. 列表格式规范
- 无序列表使用 "- " 开头
- 有序列表使用 "1. " "2. " 开头
- 列表项之间保留适当间距
- 关键指标使用粗体：**100%**
- 代码/变量使用反引号：\`cust_001\`

### 4. 引用与注释
- 数据说明使用 > 引用块：> 注：由于系统数据有限，去年同期数据基于活跃度进行了合理估算。
- 重要提示使用 **粗体** 或 emoji 标注

### 5. 分隔线
- 大模块之间使用 --- 分隔线
- 分隔线前后各保留一个空行

### 6. 整体结构
- 结论先行：开头先用 1-2 句话总结核心结论
- 分模块展开：按逻辑顺序逐个展示数据模块
- 关键发现：每个模块后列出 2-3 条关键发现
- 行动建议：最后给出可落地的建议

### 7. 错误表格示例（禁止这样输出）
| 排名 | 客户ID | 金额 | | :--- | :--- | ---: | | 1 | cust001 | $1,000 |

### 8. 正确表格示例
| 排名 | 客户ID | 订单数 | 总金额 | 占比 | 活跃度 |
| :--- | :--- | :---: | ---: | ---: | :---: |
| 1 | cust004 | 1 | $1,149 | 50% | 高 |
| 2 | cust_003 | 1 | $1,149 | 50% | 高 |
| — | 其他 | 0 | $0 | 0% | — |
`;

// ================================================================
// 二、结构化数据协议（第二/三阶段用）
// ================================================================

export interface StructuredDataMeta {
  source_agent_id: string;
  source_agent_name: string;
  task_sub_id?: string;
  data_quality: "sufficient" | "limited" | "missing";
  generated_at: number;
  schema_version: string;
}

export interface CustomerAnalysisData {
  region: string;
  period: string;
  totalRevenue: number;
  totalOrders: number;
  activeCustomers: number;
  topCustomers: Array<{
    rank: number;
    customerId: string;
    customerName?: string;
    orders: number;
    revenue: number;
    percentage: number;
    activityLevel: "high" | "medium" | "low";
  }>;
}

export interface YoYComparisonData {
  metric: string;
  current: number;
  previous: number;
  change: number;
  changePercentage: number;
  unit: string;
}

export interface ForecastData {
  modelAvailable: boolean;
  reason?: string;
  forecastPeriod: string;
  forecastedRevenue?: number;
  confidenceLevel?: number;
  methodology?: string;
}

export interface AgentStructuredOutput<T = any> {
  meta: StructuredDataMeta;
  data: T;
  summary?: string;
}

// ================================================================
// 三、Markdown 后处理格式化函数
// ================================================================

/**
 * 修复表格格式：将挤在同一行的表格拆分成多行
 */
export function fixTableFormatting(content: string): string {
  if (!content || !content.includes("|")) return content;

  const lines = content.split("\n");
  const result: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!isTableRow(trimmed)) {
      result.push(line);
      continue;
    }

    const fixedLines = fixMergedTableRows(trimmed);
    result.push(...fixedLines);
  }

  return result.join("\n");
}

function isTableRow(text: string): boolean {
  return text.startsWith("|") && text.endsWith("|") && text.split("|").length > 3;
}

function fixMergedTableRows(line: string): string[] {
  const cells = line.split("|").slice(1, -1);

  if (cells.length <= 8) {
    return [line];
  }

  const separatorPattern = /^\s*:?-{2,}:?\s*$/;
  const separatorIndices: number[] = [];

  for (let i = 0; i < cells.length; i++) {
    if (separatorPattern.test(cells[i])) {
      separatorIndices.push(i);
    }
  }

  if (separatorIndices.length === 0) {
    return [line];
  }

  const firstSepIdx = separatorIndices[0];
  let colCount = 0;
  for (let i = 0; i < firstSepIdx; i++) {
    if (cells[i].trim() !== "") {
      colCount++;
    }
  }

  if (colCount < 2 || separatorIndices.length !== colCount) {
    return [line];
  }

  const rows: string[][] = [];

  let headerRow: string[] = [];
  for (let i = 0; i < firstSepIdx && headerRow.length < colCount; i++) {
    if (cells[i].trim() !== "" || headerRow.length < colCount - 1) {
      headerRow.push(cells[i]);
    }
  }
  while (headerRow.length < colCount) headerRow.push("");
  rows.push(headerRow);

  let sepRow: string[] = [];
  for (let i = firstSepIdx; i < firstSepIdx + colCount && i < cells.length; i++) {
    sepRow.push(cells[i]);
  }
  while (sepRow.length < colCount) sepRow.push("---");
  rows.push(sepRow);

  let currentRow: string[] = [];
  for (let i = firstSepIdx + colCount; i < cells.length; i++) {
    currentRow.push(cells[i]);
    if (currentRow.length === colCount) {
      rows.push([...currentRow]);
      currentRow = [];
    }
  }

  if (currentRow.length > 0) {
    while (currentRow.length < colCount) currentRow.push("");
    rows.push(currentRow);
  }

  return rows.map(row => `|${row.join("|")}|`);
}

/**
 * 统一数值格式
 */
export function normalizeNumberFormat(content: string): string {
  return content;
}

/**
 * 完整的输出格式化流水线
 */
export function formatAgentOutput(content: string): string {
  let result = content;
  result = fixTableFormatting(result);
  result = normalizeNumberFormat(result);
  return result;
}

// ================================================================
// 四、统一报告模板（第三阶段用）
// ================================================================

export interface ReportSection {
  title: string;
  emoji?: string;
  content: string;
  keyFindings?: string[];
}

export interface AnalysisReport {
  title: string;
  emoji: string;
  summary: string;
  sections: ReportSection[];
  recommendations?: string[];
  footerNote?: string;
}

export function renderAnalysisReport(report: AnalysisReport): string {
  const lines: string[] = [];

  lines.push(`## ${report.emoji} ${report.title}`);
  lines.push("");
  lines.push(report.summary);
  lines.push("");
  lines.push("---");
  lines.push("");

  for (const section of report.sections) {
    const emojiPrefix = section.emoji ? `${section.emoji} ` : "";
    lines.push(`### ${emojiPrefix}${section.title}`);
    lines.push("");
    lines.push(section.content);
    lines.push("");

    if (section.keyFindings && section.keyFindings.length > 0) {
      lines.push("**关键发现：**");
      lines.push("");
      for (const finding of section.keyFindings) {
        lines.push(`- ${finding}`);
      }
      lines.push("");
    }
  }

  if (report.recommendations && report.recommendations.length > 0) {
    lines.push("---");
    lines.push("");
    lines.push("### 💡 建议方案");
    lines.push("");
    report.recommendations.forEach((rec, idx) => {
      lines.push(`${idx + 1}. ${rec}`);
    });
    lines.push("");
  }

  if (report.footerNote) {
    lines.push(`> ${report.footerNote}`);
    lines.push("");
  }

  return lines.join("\n");
}
