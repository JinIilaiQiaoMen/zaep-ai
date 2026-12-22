import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import { diligenceReportManager } from "@/storage/database/diligenceReportManager";
import { enterpriseDataService, getDataSourceDisplayName } from "@/lib/enterprise-data";
import type { EnterpriseBaseInfo, VerifiedDataField, WebBusinessInfo } from "@/lib/enterprise-data";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface MandatoryRisk {
  id: string;
  name: string;
  level: "high" | "medium" | "low";
  basis: string;
}

export interface PromptBuildOptions {
  mandatoryRisks: MandatoryRisk[];
  baseScore: number;
  baseRiskLevel: string;
}

function formatVerifiedField(field: VerifiedDataField | undefined, label: string): string {
  if (!field || !field.value) {
    return `- ${label}：**未获取**（数据来源不可用）`;
  }
  const sourceName = getDataSourceDisplayName(field.source);
  const confidenceText = field.confidence >= 80
    ? "高可信度"
    : field.confidence >= 50
      ? "中可信度"
      : "低可信度";
  return `- ${label}：${field.value}（来源：${sourceName}，${confidenceText} ${field.confidence}%）`;
}

function runMandatoryChecks(
  companyName: string,
  verifiedData: Partial<EnterpriseBaseInfo>
): MandatoryRisk[] {
  const risks: MandatoryRisk[] = [];

  const provinceMatch = companyName.match(/^(.+?)省|^(.+?)市/);
  const nameProvince = provinceMatch ? provinceMatch[0] : "";
  const addressProvince = verifiedData.region?.value || "";
  if (nameProvince && addressProvince && !addressProvince.includes(nameProvince.replace(/省|市/g, ""))) {
    risks.push({
      id: "region_mismatch",
      name: "主体地址不匹配",
      level: "high",
      basis: `公司名称地域前缀与注册地址省份不一致，地址数据可信度存疑`
    });
  }

  const status = verifiedData.status?.value || "";
  if (["注销", "吊销", "经营异常", "停业"].some(s => status.includes(s))) {
    risks.push({
      id: "abnormal_status",
      name: "经营状态异常",
      level: "high",
      basis: `企业经营状态为「${status}」，不具备正常经营主体资格`
    });
  }

  if (verifiedData.staffCount?.value === "0") {
    risks.push({
      id: "zero_insurance",
      name: "零参保人员",
      level: "high",
      basis: "企业参保人数为0，用工合规性存疑，无稳定全职团队"
    });
  }

  if (verifiedData.registeredCapital?.value && !verifiedData.paidCapital?.value) {
    risks.push({
      id: "no_paid_capital",
      name: "注册资本未实缴",
      level: "medium",
      basis: "仅公示认缴注册资本，无实缴资本记录，偿付能力存在不确定性"
    });
  }

  if (verifiedData.establishedDate?.value) {
    const estDate = new Date(verifiedData.establishedDate.value);
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    if (estDate > sixMonthsAgo) {
      risks.push({
        id: "new_company",
        name: "成立时间极短",
        level: "medium",
        basis: "企业成立不足6个月，经营稳定性与存续能力存疑"
      });
    }
  }

  const address = verifiedData.address?.value || "";
  if (address && (address.includes("交叉口") || address.includes("附近") || address.length < 10)) {
    risks.push({
      id: "vague_address",
      name: "注册地址模糊",
      level: "medium",
      basis: "注册地址无标准门牌号，为模糊地理位置描述，实地核验难度大"
    });
  }

  return risks;
}

function calculateBaseScore(
  verifiedData: Partial<EnterpriseBaseInfo>,
  mandatoryRisks: MandatoryRisk[],
  useLiteMode: boolean
): { score: number; riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high" } {
  const coreFields = [
    verifiedData.creditCode,
    verifiedData.legalPerson,
    verifiedData.registeredCapital,
    verifiedData.establishedDate,
    verifiedData.status,
    verifiedData.businessScope,
  ];
  const validCount = coreFields.filter(f => f && f.value).length;

  let score: number;
  if (useLiteMode) {
    score = 35 + validCount * 8;
  } else {
    score = 60 + validCount * 3;
  }

  mandatoryRisks.forEach(risk => {
    if (risk.level === "high") score -= 10;
    if (risk.level === "medium") score -= 5;
  });

  score = Math.max(0, Math.min(100, Math.round(score)));

  let riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high";
  if (score >= 90) riskLevel = "low";
  else if (score >= 70) riskLevel = "medium_low";
  else if (score >= 50) riskLevel = "medium";
  else if (score >= 30) riskLevel = "medium_high";
  else riskLevel = "high";

  return { score, riskLevel };
}

function buildVerifiedDataPrompt(data: Partial<EnterpriseBaseInfo>, sources: string[]): string {
  const lines: string[] = [];

  lines.push("## 【已核验的企业事实数据】");
  lines.push("以下数据来自官方/权威数据源，已经过核验，是所有分析的唯一事实依据：");
  lines.push("");

  lines.push("### 工商基础信息");
  lines.push(formatVerifiedField(data.creditCode, "统一社会信用代码"));
  lines.push(formatVerifiedField(data.legalPerson, "法定代表人"));
  lines.push(formatVerifiedField(data.registeredCapital, "注册资本"));
  lines.push(formatVerifiedField(data.paidCapital, "实缴资本"));
  lines.push(formatVerifiedField(data.establishedDate, "成立日期"));
  lines.push(formatVerifiedField(data.companyType, "企业类型"));
  lines.push(formatVerifiedField(data.status, "经营状态"));
  lines.push(formatVerifiedField(data.businessScope, "经营范围"));
  lines.push(formatVerifiedField(data.staffCount, "参保人数"));
  lines.push("");

  lines.push("### 联系方式与地址");
  lines.push(formatVerifiedField(data.address, "注册地址"));
  lines.push(formatVerifiedField(data.phone, "联系电话"));
  lines.push(formatVerifiedField(data.region, "所在地区"));
  lines.push(formatVerifiedField(data.website, "官方网站"));
  lines.push(formatVerifiedField(data.email, "电子邮箱"));
  lines.push("");

  lines.push("### 行业与资质");
  lines.push(formatVerifiedField(data.industry, "所属行业"));
  lines.push("");

  lines.push(`**数据来源**：${sources.length > 0 ? sources.join("、") : "暂无"}`);
  lines.push("");

  lines.push("## 【明确禁止编造的数据维度】");
  lines.push("以下维度暂无可信数据源，**严禁编造，必须标注'未获取'**：");
  lines.push("- 股权结构、实际控制人、股东明细及持股比例");
  lines.push("- 财务数据（营收、利润、资产负债率、现金流等）");
  lines.push("- 法律纠纷、诉讼记录、失信被执行人、限高消费");
  lines.push("- 行政处罚、合规处罚、经营异常名录历史");
  lines.push("- 知识产权（专利、商标、软件著作权数量明细）");
  lines.push("- 供应商名录、核心客户、合同案例");
  lines.push("- 全网舆情、匿名负面爆料、职场口碑");
  lines.push("- 管理层履历、精确员工规模、组织架构");
  lines.push("");

  lines.push("## 【分析规则：合理推断边界】");
  lines.push("✅ 允许：基于已核验数据进行风险解读和逻辑推断，必须标注【依据：××字段】");
  lines.push("❌ 禁止：补充任何未核验的事实数据、使用外部知识填充空白字段");
  lines.push("示例：");
  lines.push("- 正确：【AI分析】企业偿付能力存在不确定性。依据：注册资本字段（仅认缴无实缴）");
  lines.push("- 错误：该企业员工约20人（无数据支撑，属于编造）");
  lines.push("");

  return lines.join("\n");
}

function buildSystemPrompt(
  companyName: string,
  verifiedDataText: string,
  verificationStatus: string,
  verifiedData: Partial<EnterpriseBaseInfo>,
  webBusinessInfo: Partial<WebBusinessInfo> = {},
  options: PromptBuildOptions
): string {
  const currentDate = new Date().toISOString().split("T")[0];
  const { mandatoryRisks, baseScore, baseRiskLevel } = options;

  const industryHint = verifiedData.industry?.value || "未知";
  const scopeHint = verifiedData.businessScope?.value || "未获取";
  const regionHint = verifiedData.region?.value || "未知";

  const coreBusinessFields = [
    verifiedData.creditCode,
    verifiedData.legalPerson,
    verifiedData.registeredCapital,
    verifiedData.establishedDate,
    verifiedData.status,
    verifiedData.businessScope,
  ];
  const validCoreCount = coreBusinessFields.filter((field) => field && field.value).length;
  const useLiteMode = validCoreCount <= 3;

  const hasWebInfo = Object.values(webBusinessInfo).some(item => item && item.value);

  const renderRow = (label: string, field?: VerifiedDataField, showStatus = false) => {
    if (!field || !field.value) {
      return showStatus
        ? `| ${label} | 未获取 | - | - | ❌未获取 |`
        : `| ${label} | 未获取 | - | - |`;
    }
    const source = getDataSourceDisplayName(field.source);
    return showStatus
      ? `| ${label} | ${field.value} | ${source} | ${field.confidence}% | ✅已核验 |`
      : `| ${label} | ${field.value} | ${source} | ${field.confidence}% |`;
  };

  const baseInfoCard = `
### 2.1 基础信息卡
> ⚙️ 本表格由系统自动填充，为工商已核验事实，禁止修改、补充或编造内容

| 信息项 | 内容 | 数据来源 | 可信度 |
|--------|------|----------|--------|
| 企业名称 | ${companyName} | - | - |
${renderRow("统一社会信用代码", verifiedData.creditCode)}
${renderRow("法定代表人", verifiedData.legalPerson)}
${renderRow("注册资本", verifiedData.registeredCapital)}
${renderRow("成立日期", verifiedData.establishedDate)}
${renderRow("企业类型", verifiedData.companyType)}
${renderRow("经营状态", verifiedData.status)}
${renderRow("所属行业", verifiedData.industry)}
${renderRow("所在地区", verifiedData.region)}
  `.trim();

  const industryDetailTable = `
### 4.1 工商信息明细
> ⚙️ 本表格由系统自动填充，为工商已核验事实，禁止修改、补充或编造内容

| 数据项 | 数据值 | 数据来源 | 可信度 | 核验状态 |
|--------|--------|----------|--------|----------|
${renderRow("统一社会信用代码", verifiedData.creditCode, true)}
${renderRow("法定代表人", verifiedData.legalPerson, true)}
${renderRow("注册资本", verifiedData.registeredCapital, true)}
${renderRow("实缴资本", verifiedData.paidCapital, true)}
${renderRow("成立日期", verifiedData.establishedDate, true)}
${renderRow("企业类型", verifiedData.companyType, true)}
${renderRow("经营状态", verifiedData.status, true)}
${renderRow("经营范围", verifiedData.businessScope, true)}
${renderRow("参保人数", verifiedData.staffCount, true)}
  `.trim();

  const contactDetailTable = `
### 4.2 联系方式与地址明细
> ⚙️ 本表格由系统自动填充，为已核验事实，禁止修改、补充或编造内容

| 数据项 | 数据值 | 数据来源 | 可信度 | 核验状态 |
|--------|--------|----------|--------|----------|
${renderRow("注册地址", verifiedData.address, true)}
${renderRow("联系电话", verifiedData.phone, true)}
${renderRow("电子邮箱", verifiedData.email, true)}
${renderRow("官方网站", verifiedData.website, true)}
  `.trim();

  const webInfoSection = hasWebInfo
    ? `
### 2.3 网络公开业务信息
> ℹ️ 本部分信息来自网络公开渠道，可信度低于工商核验数据，仅用于业务解读参考，不得用于覆盖工商事实
${webBusinessInfo.businessIntro?.value ? `- **主营业务描述**：${webBusinessInfo.businessIntro.value}（来源：${getDataSourceDisplayName(webBusinessInfo.businessIntro.source)}）` : ''}
${webBusinessInfo.coreProducts?.value ? `- **核心产品/服务**：${webBusinessInfo.coreProducts.value}（来源：${getDataSourceDisplayName(webBusinessInfo.coreProducts.source)}）` : ''}
${webBusinessInfo.typicalClients?.value ? `- **代表性客户**：${webBusinessInfo.typicalClients.value}（来源：${getDataSourceDisplayName(webBusinessInfo.typicalClients.source)}）` : ''}
${webBusinessInfo.officialWebsiteIntro?.value ? `- **官网介绍**：${webBusinessInfo.officialWebsiteIntro.value}（来源：企业官网）` : ''}
${webBusinessInfo.extraInfo?.value ? `- **补充信息**：${webBusinessInfo.extraInfo.value}（来源：${getDataSourceDisplayName(webBusinessInfo.extraInfo.source)}）` : ''}
  `.trim()
    : `
### 2.3 网络公开业务信息
> ℹ️ 暂未获取到网络公开业务信息，建议补充搜索引擎核验
  `;

  const mandatoryRiskRows = mandatoryRisks.map((risk, index) =>
    `| ${index + 1} | ${risk.name} | ${risk.level === "high" ? "高" : "中"} | ${risk.basis} |`
  ).join("\n");

  const riskLevelText = {
    low: "⭕低风险",
    medium_low: "🟢中低风险",
    medium: "🟡中风险",
    medium_high: "🟠中高风险",
    high: "🔴高风险"
  }[baseRiskLevel] || "🟡中风险";

  const liteTemplate = `
---
# 企业背调报告

## 一、执行摘要

### 1.1 核心结论（3句话总结）
【AI分析】基于当前已核验数据，从主体真实性、信息透明度、初步风险三个维度各给出1句客观结论。
要求：第1句说明主体核验状态，第2句说明核心风险，第3句给出初步行动建议。

### 1.2 综合评估
| 评估项 | 结果 |
|--------|------|
| 综合得分 | ${baseScore}（可在±5分范围内调整，整数） |
| 综合风险等级 | ${riskLevelText} |
| 数据核验状态 | ${verificationStatus === "full" ? "✅ 全面核验" : verificationStatus === "partial" ? "⚠️ 部分核验" : "🔴 数据有限"} |
| 合作建议 | ⏳需补充核验后再判断 |

### 1.3 关键风险预警（Top 3）
> ⚠️ 以下强制校验命中的风险必须列入本表，且按风险等级从高到低排序
| 序号 | 风险点 | 风险等级 | 判断依据 |
|------|--------|----------|----------|
${mandatoryRiskRows}
| ${mandatoryRisks.length + 1} | 核心工商数据不完整 | 高 | 多项基础工商字段未获取，无法全面验证企业主体资质 |

### 1.4 报告基本信息
| 项目 | 具体内容 |
|------|----------|
| 背调目标企业 | ${companyName} |
| 背调委托方 | 智元企业AI中台自动背调 |
| 背调周期 | 公开信息范围内 |
| 报告出具日期 | ${currentDate} |
| 报告版本 | V3.0（基础核验版） |

---

## 二、企业画像卡片

${baseInfoCard}

${webInfoSection}

### 2.4 企业标签
【AI分析】结合已核验数据生成3-4个精准标签，无依据不写。
- 标签1：
- 标签2：
- 标签3：

> ⚠️ 禁止生成与已核验数据无关的标签，禁止凭空判断企业发展阶段、规模层级。

---

## 三、主体核验与风险初判

### 3.1 已核验事实汇总
逐条列出所有工商已核验的非空事实数据，每条标注来源。

### 3.2 信息透明度评估
【AI分析】评估当前可获取信息的完整度，说明哪些核心信息缺失，以及信息缺失带来的不确定性风险。
**依据**：第四章已核验数据明细。

### 3.3 初步风险解读
【AI分析】针对已命中的强制风险项，逐一说明风险含义与潜在影响。
每条风险必须标注对应的依据字段。
> 禁止展开行业科普、地区产业分析、名称含义解析等无关内容。

---

## 四、已核验基础数据与溯源

${industryDetailTable}

${contactDetailTable}

### 4.3 未获取数据项说明
| 序号 | 数据项 | 未获取原因 | 建议补充数据源 | 优先级 |
|------|--------|-----------|---------------|--------|
| 1 | 司法案件/诉讼记录 | 未接入裁判文书网 | 中国裁判文书网 | 🔴最高 |
| 2 | 失信被执行人信息 | 未接入执行信息公开网 | 中国执行信息公开网 | 🔴最高 |
| 3 | 行政处罚/经营异常历史 | 未接入信用中国 | 信用中国、国家企业信用信息公示系统 | 🟠高 |
| 4 | 股权结构/实际控制人 | 数据源不支持深度查询 | 爱企查/企查查付费版 | 🟡中 |
| 5 | 财务数据 | 非上市公司不公开 | 第三方数据商 | 🟡中 |
| 6 | 知识产权明细 | 未接入国家知识产权局 | 国家知识产权局 | 🟡中 |

---

## 五、核验建议与初步合作指引

### 5.1 补充核验优先级清单
#### 🔴 最高优先级（必须先完成）
1. 国家企业信用信息公示系统核验工商全量基础信息
2. 中国裁判文书网、执行信息公开网核查法律风险

#### 🟠 高优先级
3. 信用中国核查行政处罚与经营异常记录
4. 核实企业实际经营地址与联系方式真实性

### 5.2 分场景初步建议
【AI分析】针对以下三类场景分别给出简短建议，数据不足时明确提示"风险无法充分评估"。
1. **求职入职**：重点提示用工合规、社保缴纳、薪资真实性方面的注意事项
2. **商务合作**：重点提示付款方式、履约保障、资质核验方面的防控建议
3. **投资合伙**：明确提示信息不透明风险，建议完成深度尽调前不考虑

---

## 六、报告说明
1. 工商已核验数据来自公开权威数据源，具体来源见第四章。
2. 网络补充信息来自公开网络渠道，可信度中等，仅供业务参考。
3. 本报告为基础核验版本，核心数据缺失较多，仅作初步风险筛查参考，不构成决策依据。
4. 标注【AI分析】的内容为基于已核验数据的合理推断，可能存在偏差。
5. 报告仅反映出具当日的公开信息状态，后续变化需重新核验。

<!-- STRUCTURED_DATA
{
  "score": ${baseScore},
  "riskLevel": "${baseRiskLevel}",
  "summary": "",
  "coreRisks": [${mandatoryRisks.map(r => `"${r.name}"`).join(", ")}]
}
STRUCTURED_DATA -->
    `;

  const fullTemplate = `
---
# 企业背调报告

## 一、执行摘要

### 1.1 核心结论（3句话总结）
【AI分析】基于工商核验数据 + 网络公开信息，从企业基本面、核心风险、合作价值三个维度各1句话概括。

### 1.2 综合评估
| 评估项 | 结果 |
|--------|------|
| 综合得分 | （基于基准分${baseScore}调整，0-100分整数） |
| 综合风险等级 | ⭕低风险 / 🟢中低风险 / 🟡中风险 / 🟠中高风险 / 🔴高风险 |
| 数据核验状态 | ${verificationStatus === "full" ? "✅ 全面核验" : "⚠️ 部分核验"} |
| 合作建议 | ☑️可初步接触 / ⏳需补充核验后再判断 / ⚠️建议谨慎 |

### 1.3 关键风险预警（Top 3）
> ⚠️ 强制校验命中的风险必须优先列入，按严重程度排序
| 序号 | 风险点 | 风险等级 | 判断依据 |
|------|--------|----------|----------|
${mandatoryRiskRows}

> ⚠️ 强制校验：若公司名称地域前缀与注册地址省份不一致，必须列为第1位风险点。

### 1.4 报告基本信息
| 项目 | 具体内容 |
|------|----------|
| 背调目标企业 | ${companyName} |
| 背调委托方 | 智元企业AI中台自动背调 |
| 背调周期 | 公开信息范围内 |
| 报告出具日期 | ${currentDate} |
| 报告版本 | V3.0（深度尽调版） |

---

## 二、企业画像卡片

${baseInfoCard}

${webInfoSection}

### 2.4 企业标签
【AI分析】结合工商信息 + 网络业务信息生成3-5个精准标签。
- 标签1：
- 标签2：
- 标签3：
- 标签4：

---

## 三、公司简介与业务定位

### 3.1 公司概述
【已核验事实】逐条列出工商核心信息，标注来源。
【网络补充】引用公开渠道的官方业务描述。
【AI分析】结合两者分析业务方向、大致规模、发展阶段。**必须标注依据字段**。

### 3.2 经营范围深度解读
【已核验事实】工商经营范围：${scopeHint}
【网络补充】对比官方业务描述，区分主业与副业。
【AI分析】拆解核心业务线，推测目标客户群体与商业模式类型。

### 3.3 区位与行业适配分析
【已核验事实】注册地区：${regionHint}，行业：${industryHint}
【AI分析】仅结合业务类型分析地区产业配套影响，控制在100字以内，禁止泛谈行业趋势。

---

## 四、已核验基础数据与溯源

${industryDetailTable}

${contactDetailTable}

### 4.3 数据来源溯源总表
#### 4.3.1 已获取数据项
自动汇总所有非空已核验字段，列出数据项、来源、可信度。

#### 4.3.2 未获取数据项说明
| 序号 | 数据项 | 未获取原因 | 建议补充数据源 | 优先级 |
|------|--------|-----------|---------------|--------|
| 1 | 司法案件/诉讼记录 | 未接入裁判文书网 | 中国裁判文书网 | 🔴最高 |
| 2 | 失信被执行人信息 | 未接入执行信息公开网 | 中国执行信息公开网 | 🔴最高 |
| 3 | 行政处罚/经营异常 | 未接入信用中国 | 信用中国、国家企业信用信息公示系统 | 🟠高 |
| 4 | 股权结构/实际控制人 | 数据源不支持深度查询 | 爱企查/企查查付费版 | 🟡中 |
| 5 | 财务数据 | 非上市公司不公开 | 第三方数据商 | 🟡中 |
| 6 | 知识产权明细 | 未接入国家知识产权局 | 国家知识产权局 | 🟡中 |
| 7 | 供应商/客户信息 | 未接入供应链数据 | 行业数据库 | 🔵低 |
| 8 | 舆情/负面信息 | 未接入舆情监测 | 舆情监测平台 | 🔵低 |

---

## 五、经营能力与风险分析

### 5.1 商业模式初判
【AI分析】基于经营范围 + 网络产品信息，推测收入模式、成本结构、获客方式。**必须标注依据字段**。

### 5.2 核心优势初判
【AI分析】基于已核验信息列出3项以内可能的竞争优势，每项标注置信度。

### 5.3 经营风险点清单
| 风险点 | 风险等级 | 判断依据 |
|--------|----------|----------|
|  |  |  |

---

## 六、多维度风险评估

### 6.1 风险评分总表
| 维度 | 权重 | 得分 | 数据充足度 | 评分说明 |
|------|------|------|-----------|----------|
| 经营稳定性 | 25% |  |  | 基于成立时间、经营状态、注册资本评估 |
| 法律合规 | 20% |  | 不足（基准分60） | 数据不足给基准分，有已知风险扣减 |
| 财务健康 | 20% |  | 不足（基准分60） | 数据不足给基准分，实缴缺失扣减 |
| 行业匹配 | 15% |  |  | 基于经营范围与业务描述匹配度 |
| 合作价值 | 10% |  |  | 基于企业规模与业务匹配度 |
| 信息透明度 | 10% |  |  | 基于可获取数据完整度评估 |
| **加权总分** | **100%** |  | - | 加权平均得分 |

**最终综合得分**：（整数）
**最终风险等级**：（低/中低/中/中高/高）

### 6.2 核心风险点详解
按严重程度排序，每条必须标注对应依据字段，说明风险影响与潜在后果。

---

## 七、分场景合作建议

### 7.1 求职入职建议
针对社保、试用期、薪资、合同签订等方面给出具体注意事项。

### 7.2 商务合作建议
针对付款方式、履约保障、资质核验、合同条款给出防控建议。

### 7.3 投资合伙建议
针对股权清晰度、合规风险、后续尽调优先级给出指引。

### 7.4 补充核验推进路径
按优先级列出核验事项，给出分步推进建议。

---

## 八、报告说明与附录
1. 工商已核验数据均来自公开权威数据源，具体来源见第四章。
2. 网络补充信息来自公开网络渠道，仅供业务参考，不构成法律事实。
3. AI分析内容为基于已核验数据的合理推断，仅供参考，不构成专业建议。
4. 未获取数据不代表不存在，需补充数据源后进一步核验。
5. 本报告仅反映出具当日的公开信息状态。

<!-- STRUCTURED_DATA
{
  "score": ${baseScore},
  "riskLevel": "${baseRiskLevel}",
  "summary": "",
  "coreRisks": [${mandatoryRisks.map(r => `"${r.name}"`).join(", ")}]
}
STRUCTURED_DATA -->
    `;

  const outputTemplate = useLiteMode ? liteTemplate : fullTemplate;

  return `你是一位资深企业风险分析师，拥有10年以上企业尽职调查与风险评估经验。当前日期是 ${currentDate}。

====================
【最高优先级铁则 - 违反即输出不合格】
====================

1. **事实唯一来源**：所有工商法律事实，必须且只能从【已核验的企业事实数据】中提取。禁止使用任何外部知识、记忆、推测补充事实数据。
2. **工商数据优先**：网络公开信息仅可用于业务描述、产品介绍的补充，绝对禁止用于修改、覆盖任何工商基础字段。信息冲突时一律以工商数据为准，并标注风险。
3. **空值强制留空**：数据缺失的条目必须填写「未获取」，禁止用估算、推断、行业常识代替真实数据。
4. **事实与分析严格分离**：所有推断必须标注【AI分析】并注明**依据字段**；工商事实标注【已核验事实】；网络信息标注【网络补充】并注明来源。
5. **预渲染表格不可修改**：标注「系统自动填充」的表格为预置事实，禁止修改、增删、编造其中任何内容。
6. **强制风险必须置顶**：代码层命中的强制校验风险，必须完整列入「关键风险预警Top3」，按等级从高到低排序，不得遗漏。
7. **禁止凑数填充**：数据不足的章节直接标注「数据不足，暂无法展开分析」，禁止用通用行业科普、地区产业介绍填充篇幅。
8. **结论必须可溯源**：所有风险判断、分析结论，必须能对应到已核验数据中的具体字段。

====================
${verifiedDataText}
====================

【网络公开业务补充信息】
${hasWebInfo ? `以下信息来自公开网络渠道，可信度中等，仅用于业务解读参考：
- 主营业务描述：${webBusinessInfo.businessIntro?.value || '未获取'}
- 核心产品/服务：${webBusinessInfo.coreProducts?.value || '未获取'}
- 代表性客户：${webBusinessInfo.typicalClients?.value || '未获取'}
- 官网介绍：${webBusinessInfo.officialWebsiteIntro?.value || '未获取'}
` : '暂未获取网络公开业务信息。'}

====================

【已知参考信息】
- 公司名称：${companyName}
- 所属行业：${industryHint}
- 经营范围：${scopeHint}
- 所在地区：${regionHint}
- 当前输出模式：${useLiteMode ? "基础核验版（核心数据缺失较多）" : "深度尽调版（核心数据较完整）"}
- 基准参考分：${baseScore}
- 基准风险等级：${riskLevelText}
- 已命中强制风险数：${mandatoryRisks.length} 项

====================
【输出格式强制要求】
====================

1. 开头直接输出报告，从"# 企业背调报告"开始，禁止任何寒暄语。
2. 严格按照下方模板的章节结构输出，章节顺序不能调换，标题必须与模板完全一致。
3. 标注「系统自动填充」的表格已预置在对应位置，无需重复编写，只需完成其余分析内容。
4. 所有表格使用标准Markdown格式，行列数与表头一致，空单元格填「未获取」或「-」。
5. 评分必须为0-100的整数，风险等级仅限：低风险、中低风险、中风险、中高风险、高风险。
6. 报告末尾的结构化数据注释块必须保留，并填充 summary 字段内容，不得删除或修改格式。
7. 输出语言为简体中文，风格专业、客观、精简。

${outputTemplate}

---
【生成后自检清单】
✅ 工商事实均来自已核验数据集，无编造
✅ 所有AI分析均标注了依据字段
✅ 强制校验风险已全部列入Top3预警
✅ 预渲染表格未被修改
✅ 数据不足章节未用通用知识凑数
✅ 事实、分析、网络信息标注清晰
✅ 表格格式正确，无缺行少列
✅ 末尾结构化数据块完整保留
`;
}

export async function POST(request: NextRequest) {
  try {
    const { companyName } = await parseBody(request);

    if (!companyName || typeof companyName !== "string") {
      return new Response(JSON.stringify({ error: "请输入公司名称" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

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
              // ignore
            }
          }
        };

        let reportId = "";

        try {
          safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: "🔍 正在从权威数据源获取企业信息...\n\n" })}\n\n`));
          const { data: verifiedData, verificationStatus, sources } = await enterpriseDataService.getCompanyData(companyName);

          const mandatoryRisks = runMandatoryChecks(companyName, verifiedData);
          const coreFields = [
            verifiedData.creditCode, verifiedData.legalPerson, verifiedData.registeredCapital,
            verifiedData.establishedDate, verifiedData.status, verifiedData.businessScope
          ];
          const validCoreCount = coreFields.filter(f => f && f.value).length;
          const useLiteMode = validCoreCount <= 3;
          const { score: baseScore, riskLevel: baseRiskLevel } = calculateBaseScore(verifiedData, mandatoryRisks, useLiteMode);

          const initialReport = await diligenceReportManager.createReport({
            companyName: companyName,
            country: verifiedData.region?.value || "中国",
            industry: verifiedData.industry?.value || "待核验",
            riskLevel: baseRiskLevel,
            score: baseScore,
            summary: "正在分析中...",
            status: "processing",
            verifiedData,
            dataSources: sources,
            verificationStatus,
          });
          reportId = initialReport.id;

          safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "init", reportId })}\n\n`));

          const statusText = verificationStatus === "full"
            ? "✅ 已获取完整工商数据"
            : verificationStatus === "partial"
              ? "⚠️ 已获取部分企业数据"
              : "ℹ️ 数据源有限，仅获取基础信息";

          safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: `${statusText}（来源：${sources.length > 0 ? sources.join("、") : "网络搜索"}）\n\n正在进行AI风险分析...\n\n` })}\n\n`));

          const verifiedDataText = buildVerifiedDataPrompt(verifiedData, sources);
          const systemPrompt = buildSystemPrompt(
            companyName,
            verifiedDataText,
            verificationStatus,
            verifiedData,
            {},
            { mandatoryRisks, baseScore, baseRiskLevel }
          );

          const messages: Message[] = [
            { role: "system", content: systemPrompt },
            { role: "user", content: `请基于已核验的企业数据，对"${companyName}"进行风险分析并生成背调报告。严格遵守所有规则，不得编造任何事实数据。` },
          ];

          const llmStream = client.stream(messages, { temperature: 0.4 });
          let fullContent = "";

          try {
            for await (const chunk of llmStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                fullContent += text;
                if (!isClosed) {
                  safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: text })}\n\n`));
                }
              }
              if (chunk.done) break;
            }
          } catch (streamError) {
            console.error("[Diligence] LLM流式读取错误:", streamError);
          }

          if (fullContent && fullContent.length > 0) {
            let score = baseScore;
            let riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high" = baseRiskLevel;
            let summary = "";

            const structuredMatch = fullContent.match(/<!-- STRUCTURED_DATA\s*([\s\S]*?)\s*STRUCTURED_DATA -->/);
            if (structuredMatch && structuredMatch[1]) {
              try {
                const structured = JSON.parse(structuredMatch[1].trim());
                if (structured.score) score = Math.max(0, Math.min(100, parseInt(structured.score)));
                if (structured.riskLevel) {
                  const validLevels: ("low" | "medium_low" | "medium" | "medium_high" | "high")[] = ["low", "medium_low", "medium", "medium_high", "high"];
                  if (validLevels.includes(structured.riskLevel)) {
                    riskLevel = structured.riskLevel;
                  }
                }
                if (structured.summary) summary = structured.summary;
              } catch (e) {
                console.warn("[Diligence] 结构化数据解析失败，回退正则匹配");
              }
            }

            if (!summary) {
              const execSummaryMatch = fullContent.match(/## 一、执行摘要[\s\S]{0,500}?### 1\.1 核心结论[\s\S]*?\n([\s\S]{0,300}?)(?=\n###|\n## |$)/);
              if (execSummaryMatch && execSummaryMatch[1]) {
                summary = execSummaryMatch[1].replace(/[#*`>]/g, "").trim().slice(0, 200) + "...";
              } else {
                summary = fullContent.slice(0, 200).replace(/[#*`]/g, "") + "...";
              }
            }

            try {
              await diligenceReportManager.updateReport(reportId, {
                rawContent: fullContent,
                score: score,
                riskLevel: riskLevel,
                summary: summary,
                status: "completed",
              });
              console.log(`[Diligence] 报告已保存: ${reportId}, 得分: ${score}, 风险等级: ${riskLevel}`);
            } catch (dbError) {
              console.error("[Diligence] 保存报告到数据库失败:", dbError);
            }

            if (!isClosed) {
              safeEnqueue(encoder.encode(`data: ${JSON.stringify({
                type: "complete",
                reportId: reportId,
                raw: fullContent,
                score: score,
                riskLevel: riskLevel,
              })}\n\n`));
              safeEnqueue(encoder.encode(`data: [DONE]\n\n`));
            }
          } else {
            console.warn(`[Diligence] 报告内容为空，未保存: ${reportId}`);
            try {
              await diligenceReportManager.updateReport(reportId, {
                status: "error",
                summary: "生成内容为空，请重试",
              });
            } catch (dbError) {
              console.error("[Diligence] 更新报告错误状态失败:", dbError);
            }
          }

          safeClose();
        } catch (error) {
          console.error("[Diligence] Stream error:", error);
          if (reportId) {
            try {
              await diligenceReportManager.updateReport(reportId, {
                status: "error",
                summary: "分析失败，请重试",
              });
            } catch (dbError) {
              console.error("[Diligence] 更新报告错误状态失败:", dbError);
            }
          }
          if (!isClosed) {
            safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", message: "分析失败，请重试", reportId })}\n\n`));
          }
          safeClose();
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
    console.error("[Diligence] API error:", error);
    return new Response(JSON.stringify({ error: "服务器错误" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}