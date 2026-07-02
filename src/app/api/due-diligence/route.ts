import { NextRequest } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import { diligenceReportManager } from "@/storage/database/diligenceReportManager";
import { enterpriseDataService, getDataSourceDisplayName } from "@/lib/enterprise-data";
import type { EnterpriseBaseInfo, VerifiedDataField, WebBusinessInfo } from "@/lib/enterprise-data";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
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

function buildVerifiedDataPrompt(data: Partial<EnterpriseBaseInfo>, sources: string[]): string {
  const lines: string[] = [];

  lines.push("## 【已核验的企业事实数据】");
  lines.push("以下数据来自官方/权威数据源，已经过核验，可作为分析基础：");
  lines.push("");

  lines.push("### 工商基础信息");
  lines.push(formatVerifiedField(data.creditCode, "统一社会信用代码"));
  lines.push(formatVerifiedField(data.legalPerson, "法定代表人"));
  lines.push(formatVerifiedField(data.registeredCapital, "注册资本"));
  lines.push(formatVerifiedField(data.establishedDate, "成立日期"));
  lines.push(formatVerifiedField(data.companyType, "企业类型"));
  lines.push(formatVerifiedField(data.status, "经营状态"));
  lines.push(formatVerifiedField(data.businessScope, "经营范围"));
  lines.push("");

  lines.push("### 联系方式与地址");
  lines.push(formatVerifiedField(data.address, "注册地址"));
  lines.push(formatVerifiedField(data.phone, "联系电话"));
  lines.push(formatVerifiedField(data.region, "所在地区"));
  lines.push(formatVerifiedField(data.website, "官方网站"));
  lines.push(formatVerifiedField(data.email, "电子邮箱"));
  lines.push("");

  lines.push("### 行业信息");
  lines.push(formatVerifiedField(data.industry, "所属行业"));
  lines.push("");

  lines.push(`**数据来源**：${sources.length > 0 ? sources.join("、") : "暂无"}`);
  lines.push("");

  lines.push("## 【未获取的数据】");
  lines.push("以下维度暂无可信数据源，**严禁编造，必须标注'未获取'**：");
  lines.push("- 股权结构、实际控制人、股东信息");
  lines.push("- 财务数据（营收、利润、资产负债率等）");
  lines.push("- 法律纠纷、诉讼记录、失信被执行人");
  lines.push("- 行政处罚、合规处罚记录");
  lines.push("- 知识产权（专利、商标、软著）");
  lines.push("- 供应商、客户信息");
  lines.push("- 舆情、负面信息");
  lines.push("- 管理层履历、员工规模");
  lines.push("");

  return lines.join("\n");
}

function buildSystemPrompt(
  companyName: string,
  verifiedDataText: string,
  verificationStatus: string,
  verifiedData: Partial<EnterpriseBaseInfo>,
  webBusinessInfo: Partial<WebBusinessInfo> = {}
): string {
  const currentDate = new Date().toISOString().split("T")[0];

  const industryHint = verifiedData.industry?.value || "未知";
  const scopeHint = verifiedData.businessScope?.value || "未获取";
  const regionHint = verifiedData.region?.value || "未知";

  // ========== 1. 核心字段完整度计算 & 输出模式自动判定 ==========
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

  // 判断是否有有效网络业务信息
  const hasWebInfo = Object.values(webBusinessInfo).some(item => item && item.value);

  // ========== 2. 代码层预渲染所有事实表格 ==========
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

  // 2.1 基础信息卡（预渲染）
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

  // 4.1 工商信息明细表（预渲染）
  const industryDetailTable = `
### 4.1 工商信息明细
> ⚙️ 本表格由系统自动填充，为工商已核验事实，禁止修改、补充或编造内容

| 数据项 | 数据值 | 数据来源 | 可信度 | 核验状态 |
|--------|--------|----------|--------|----------|
${renderRow("统一社会信用代码", verifiedData.creditCode, true)}
${renderRow("法定代表人", verifiedData.legalPerson, true)}
${renderRow("注册资本", verifiedData.registeredCapital, true)}
${renderRow("成立日期", verifiedData.establishedDate, true)}
${renderRow("企业类型", verifiedData.companyType, true)}
${renderRow("经营状态", verifiedData.status, true)}
${renderRow("经营范围", verifiedData.businessScope, true)}
  `.trim();

  // 4.2 联系方式明细表（预渲染）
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

  // ========== 3. 网络公开业务信息区块（预渲染） ==========
  const webInfoSection = hasWebInfo
    ? `
### 2.3 网络公开业务信息
> ℹ️ 本部分信息来自网络公开渠道，可信度低于工商核验数据，仅供业务参考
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

  // ========== 4. 差异化输出模板 ==========
  const outputTemplate = useLiteMode
    ? `
---
# 企业背调报告

## 一、执行摘要

### 1.1 核心结论（3句话总结）
【AI分析】基于当前已核验工商数据 + 网络公开信息，给出3句客观结论，禁止夸大或臆断。

### 1.2 综合评估
| 评估项 | 结果 |
|--------|------|
| 综合得分 | （数据不足时默认60分，整数） |
| 综合风险等级 | 🟡中风险 |
| 数据核验状态 | ${verificationStatus === "full" ? "✅ 全面核验" : verificationStatus === "partial" ? "⚠️ 部分核验" : "🔴 数据有限"} |
| 合作建议 | ⏳需补充核验后再判断 |

### 1.3 关键风险预警（Top 3）
| 序号 | 风险点 | 风险等级 | 判断依据 |
|------|--------|----------|----------|
| 1 | 核心工商数据缺失 | 高 | 统一社会信用代码、法人、注册资本等基础信息未获取 |
| 2 |  |  |  |
| 3 |  |  |  |

> ⚠️ 强制校验项：若公司名称地域前缀与注册地址省份不一致，必须将「主体地址不匹配」列为第1位风险点，并标注地址数据可信度存疑。

### 1.4 报告基本信息
| 项目 | 具体内容 |
|------|----------|
| 背调目标企业 | ${companyName} |
| 背调委托方 | 智元企业AI中台自动背调 |
| 背调周期 | 公开信息范围内 |
| 报告出具日期 | ${currentDate} |
| 报告版本 | V2.2（精简模式+网络补充） |

---

## 二、企业画像卡片

${baseInfoCard}

${webInfoSection}

### 2.4 企业标签
【AI分析】结合工商信息 + 网络业务信息生成3-5个标签，无依据则不写。
- 标签1：
- 标签2：
- 标签3：

> ⚠️ 禁止生成与已核验数据无关的标签，禁止凭空判断企业发展阶段、规模层级。

---

## 三、公司简介与业务初判

### 3.1 已核验事实汇总
逐条列出所有工商已核验的非空事实数据，每条标注来源。

### 3.2 业务范围深度解读
【已核验事实】工商经营范围：${scopeHint}
【网络补充信息】引用第2.3节中的官方业务描述、核心产品信息。
【AI分析】结合两者解读真实业务方向、目标客户群体。
> 禁止展开行业科普、地区产业分析、名称含义解析等与目标企业无关的通用内容。

---

## 四、已核验基础数据与溯源

${industryDetailTable}

${contactDetailTable}

### 4.3 未获取数据项说明
| 序号 | 数据项 | 未获取原因 | 建议补充数据源 | 优先级 |
|------|--------|-----------|---------------|--------|
| 1 | 司法案件/诉讼记录 | 未接入裁判文书网 | 中国裁判文书网 | 🔴最高 |
| 2 | 失信被执行人信息 | 未接入执行信息公开网 | 中国执行信息公开网 | 🔴最高 |
| 3 | 行政处罚/经营异常 | 未接入信用中国 | 信用中国、国家企业信用信息公示系统 | 🟠高 |
| 4 | 股权结构/实际控制人 | 数据源不支持深度查询 | 爱企查/企查查付费版 | 🟡中 |
| 5 | 财务数据 | 非上市公司不公开 | 第三方数据商 | 🟡中 |
| 6 | 知识产权 | 未接入国家知识产权局 | 国家知识产权局 | 🟡中 |

---

## 五、风险初步评估与核验建议

### 5.1 当前可识别风险
仅基于已核验数据列出明确风险点，无依据则标注「暂未识别到明确风险」。

### 5.2 建议补充核验清单（按优先级）
#### 🔴 最高优先级（必须完成）
1. 国家企业信用信息公示系统深度核验工商全量信息
2. 中国裁判文书网、执行信息公开网核查法律风险

#### 🟠 高优先级
3. 信用中国核查行政处罚与经营异常
4. 企业官网核验主营业务与联系方式真实性

### 5.3 合作建议
数据不足情况下，统一给出「需补充核验后再判断」的结论，不得直接建议放弃或合作。

---

## 六、报告说明
1. 工商已核验数据来自公开权威数据源，具体来源见第四章。
2. 网络补充信息来自公开网络渠道，可信度中等，仅供业务参考。
3. 因核心工商数据缺失较多，本报告仅作初步筛查参考，不构成决策依据。
4. 标注「AI分析」的内容为基于有限信息的合理推断，可能存在偏差。
5. 报告仅反映出具当日的公开信息状态，后续变化需重新核验。
    `
    : `
---
# 企业背调报告

## 一、执行摘要

### 1.1 核心结论（3句话总结）
【AI分析】基于工商核验数据 + 网络公开信息，用3句话概括企业基本面、核心业务、合作建议。

### 1.2 综合评估
| 评估项 | 结果 |
|--------|------|
| 综合得分 | （0-100分整数） |
| 综合风险等级 | ⭕低风险 / 🟢中低风险 / 🟡中风险 / 🟠中高风险 / 🔴高风险 |
| 数据核验状态 | ${verificationStatus === "full" ? "✅ 全面核验" : verificationStatus === "partial" ? "⚠️ 部分核验" : "🔴 数据有限"} |
| 合作建议 | ☑️可初步接触 / ⏳需补充核验后再判断 / ⚠️建议谨慎 |

### 1.3 关键风险预警（Top 3）
| 序号 | 风险点 | 风险等级 | 判断依据 |
|------|--------|----------|----------|
| 1 |  |  |  |
| 2 |  |  |  |
| 3 |  |  |  |

> ⚠️ 强制校验：若公司名称地域前缀与注册地址省份不一致，必须列为第1位风险点。

### 1.4 报告基本信息
| 项目 | 具体内容 |
|------|----------|
| 背调目标企业 | ${companyName} |
| 背调委托方 | 智元企业AI中台自动背调 |
| 背调周期 | 公开信息范围内 |
| 报告出具日期 | ${currentDate} |
| 报告版本 | V2.2（完整分析版+网络补充） |

---

## 二、企业画像卡片

${baseInfoCard}

${webInfoSection}

### 2.4 企业标签
【AI分析】结合工商信息 + 网络业务信息生成3-5个精准标签，禁止无依据臆断。
- 标签1：
- 标签2：
- 标签3：
- 标签4：
- 标签5：

---

## 三、公司简介与行业定位

### 3.1 公司概述
【已核验事实】逐条列出工商已核验的核心信息，标注来源。
【网络补充】引用企业官网/公开渠道的官方自我介绍。
【AI分析】结合两者分析业务方向、规模层级、发展阶段。

### 3.2 行业分类与赛道定位
【已核验事实】行业分类：${industryHint}
【网络补充】基于公开产品信息，明确细分赛道。
【AI分析】结合企业核心产品，分析其目标客户、盈利模式、市场定位。
> 禁止脱离企业数据泛谈整个行业的发展历史、市场规模、通用趋势。

### 3.3 区位特点分析
【已核验事实】注册地区：${regionHint}
【AI分析】仅结合企业业务类型，分析该地区对该类业务的产业配套与政策影响，控制在100字以内。

### 3.4 经营范围深度解读
【已核验事实】完整列出工商经营范围，标注来源。
【网络补充】对比官方业务描述，区分主业与副业。
【AI分析】拆解核心业务线、延伸业务、推测客户群体与商业模式类型。

---

## 四、已核验基础数据与溯源

${industryDetailTable}

${contactDetailTable}

### 4.3 经营范围明细
> 已核验事实：${scopeHint}
**数据来源**：${verifiedData.businessScope ? getDataSourceDisplayName(verifiedData.businessScope.source) : "-"}
**可信度**：${verifiedData.businessScope ? verifiedData.businessScope.confidence + "%" : "-"}

### 4.4 数据来源溯源总表
#### 4.4.1 已获取数据项
自动汇总所有非空已核验字段 + 网络补充字段，列出数据项、来源、可信度。

#### 4.4.2 未获取数据项说明
| 序号 | 数据项 | 未获取原因 | 建议补充数据源 | 优先级 |
|------|--------|-----------|---------------|--------|
| 1 | 司法案件/诉讼记录 | 未接入裁判文书网 | 中国裁判文书网 | 🔴最高 |
| 2 | 失信被执行人信息 | 未接入执行信息公开网 | 中国执行信息公开网 | 🔴最高 |
| 3 | 行政处罚/经营异常 | 未接入信用中国 | 信用中国、国家企业信用信息公示系统 | 🟠高 |
| 4 | 股权结构/实际控制人 | 数据源不支持深度查询 | 爱企查/企查查付费版 | 🟡中 |
| 5 | 财务数据 | 非上市公司不公开 | 第三方数据商 | 🟡中 |
| 6 | 知识产权 | 未接入国家知识产权局 | 国家知识产权局 | 🟡中 |
| 7 | 供应商/客户信息 | 未接入供应链数据 | 行业数据库 | 🔵低 |
| 8 | 舆情/负面信息 | 未接入舆情监测 | 舆情监测平台 | 🔵低 |

---

## 五、经营能力分析

### 5.1 商业模式分析
【AI分析】基于经营范围 + 网络公开产品信息，推测收入模式、成本结构、获客方式。

### 5.2 核心竞争力初判
【AI分析】基于已核验信息 + 公开产品特点，列出3项以内可能的竞争优势，每项标注置信度。

### 5.3 经营风险点初筛
| 风险点 | 风险等级 | 判断依据 |
|--------|----------|----------|
|  |  |  |

---

## 六、多维度风险评估（量化评分）

### 6.1 风险评分总表
| 维度 | 权重 | 得分 | 数据充足度 | 评分说明 |
|------|------|------|-----------|----------|
| 经营稳定性 | 25% |  |  | 基于成立时间、经营状态、注册资本评估 |
| 法律合规 | 20% |  | 不足（基准分60） | 数据不足给基准分 |
| 财务健康 | 20% |  | 不足（基准分60） | 数据不足给基准分 |
| 行业前景 | 15% |  |  | 基于细分赛道判断 |
| 合作价值 | 10% |  |  | 基于企业规模与业务匹配度 |
| 舆情风险 | 10% |  | 不足（基准分70） | 数据不足给基准分 |
| **加权总分** | **100%** |  | - | 加权平均得分 |

**最终综合得分**：（整数）
**最终风险等级**：（低/中低/中/中高/高）

### 6.2 核心风险点清单
按严重程度排序，每条必须有对应已核验数据作为依据。

---

## 七、合作建议

### 7.1 合作可行性判断
给出明确建议，说明核心理由。

### 7.2 建议合作领域
结合企业核心产品与业务范围列出2-3个匹配度较高的合作方向。

### 7.3 风险防控建议
按优先级列出法律、财务、履约、合规等维度的防控措施。

### 7.4 补充核验清单与推进路径
按最高/高/中/低优先级列出核验事项，并给出合作推进步骤。

---

## 八、报告说明与附录
1. 工商已核验数据均来自公开权威数据源，具体来源见第四章。
2. 网络补充信息来自公开网络渠道，仅供业务参考，不构成法律事实。
3. AI分析内容仅供参考，不构成事实陈述与专业建议。
4. 未获取数据不代表不存在，需补充数据源后进一步核验。
5. 本报告仅反映出具当日的公开信息状态。
    `;

  // ========== 5. 最终拼接系统提示词 ==========
  return `你是一位资深企业风险分析师，拥有10年以上企业尽职调查经验。当前日期是 ${currentDate}。

====================
【最高优先级铁则 - 违反即输出不合格】
====================

1. **事实数据唯一来源**：所有企业工商法律事实，必须且只能从【已核验的企业事实数据】中提取。禁止使用任何外部知识、记忆、推测来补充工商信息。
2. **网络信息边界**：网络公开信息仅可用于**业务描述、产品介绍、客户案例、市场定位**的补充，绝对禁止用于修改、覆盖工商基础字段。
3. **空值强制留空**：数据缺失的条目必须填写「未获取」，禁止用估算、推断、行业常识代替真实数据。
4. **事实与分析严格分离**：所有分析推断必须标注【AI分析】；工商事实标注【已核验事实】；网络信息标注【网络补充】并注明来源。
5. **主体一致性强制校验**：生成报告第一步必须校验：公司名称中的省级地域前缀与注册地址所在省份是否一致。不一致必须在「关键风险预警」第1位标注，并明确质疑地址数据可信度。
6. **禁止凑数填充**：宁可不写，不可写错。数据不足的章节直接标注「数据不足，暂无法展开分析」，禁止用通用行业科普、地区产业介绍、名称含义解析等与目标企业无关的内容填充篇幅。
7. **预渲染表格不可修改**：报告中标注「系统自动填充」的表格为预置事实，禁止修改、增删、编造其中任何内容。
8. **信息冲突处理原则**：网络信息与工商核验数据冲突时，**一律以工商数据为准**，并在风险点中标注信息不一致。

====================
【已核验的企业事实数据】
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
- 当前数据模式：${useLiteMode ? "精简模式（核心数据缺失较多）" : "完整模式（核心数据较完整）"}
- 是否有网络业务补充：${hasWebInfo ? "是" : "否"}

====================
【输出格式强制要求】
====================

1. 开头直接输出报告，禁止任何寒暄语、开场白，从"# 企业背调报告"开始。
2. 严格按照下方模板的章节结构输出，章节顺序不能调换，标题必须与模板完全一致。
3. 标注「系统自动填充」的表格已预置在对应位置，无需重复编写，只需完成其余分析内容。
4. 所有表格使用标准Markdown格式，行列数与表头一致，空单元格填「未获取」或「-」。
5. 评分必须为0-100的整数，风险等级仅限：低风险、中低风险、中风险、中高风险、高风险。
6. 输出语言为简体中文，整体风格专业、客观、精简。

${outputTemplate}

---
【生成后自检清单】
✅ 工商事实数据均来自已核验数据集，无编造
✅ 网络信息仅用于业务补充，未修改工商字段
✅ 主体地址一致性已校验，异常已置顶标注
✅ 预渲染表格未被修改
✅ 数据不足章节未用通用知识凑数
✅ 分析内容均标注【AI分析】，网络信息标注【网络补充】
✅ 表格格式正确，无缺行少列
✅ 风险等级与评分对应正确
`;
}

export async function POST(request: NextRequest) {
  try {
    const { companyName } = await request.json();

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
              // 忽略关闭错误
            }
          }
        };

        let reportId = "";

        try {
          // 第一步：从数据源获取真实企业数据
          safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: "🔍 正在从权威数据源获取企业信息...\n\n" })}\n\n`));

          const { data: verifiedData, verificationStatus, sources } = await enterpriseDataService.getCompanyData(companyName);

          // 创建初始报告记录（包含已核验数据）
          const initialReport = await diligenceReportManager.createReport({
            companyName: companyName,
            country: verifiedData.region?.value || "中国",
            industry: verifiedData.industry?.value || "待核验",
            riskLevel: "medium",
            score: 0,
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

          // 第二步：构建系统提示（基于真实数据，禁止编造）
          const verifiedDataText = buildVerifiedDataPrompt(verifiedData, sources);
          const systemPrompt = buildSystemPrompt(companyName, verifiedDataText, verificationStatus, verifiedData);

          // 第三步：调用 LLM 进行分析（只做分析，不造数据）
          const messages: Message[] = [
            { role: "system", content: systemPrompt },
            { role: "user", content: `请基于已核验的企业数据，对"${companyName}"进行风险分析并生成背调报告。严格遵守规则：不得编造任何事实数据。` },
          ];

          const llmStream = client.stream(messages, {
            temperature: 0.5,
          });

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
              if (chunk.done) {
                break;
              }
            }
          } catch (streamError) {
            console.error("[Diligence] LLM流式读取错误:", streamError);
          }

          // 保存到数据库
          if (fullContent && fullContent.length > 0) {
            let score = 65;
            let riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high" = "medium";

            // 优先从"最终综合得分"提取
            const finalScoreMatch = fullContent.match(/最终综合得分[^\d]*(\d+)/);
            if (finalScoreMatch && finalScoreMatch[1]) {
              score = parseInt(finalScoreMatch[1]);
            } else {
              // 备选：从"综合得分"提取
              const scoreMatch = fullContent.match(/综合得分[^\d]*(\d+)/);
              if (scoreMatch && scoreMatch[1]) {
                score = parseInt(scoreMatch[1]);
              } else {
                // 备选：从"加权总分"提取
                const weightedScoreMatch = fullContent.match(/加权总分[^\d]*(\d+)/);
                if (weightedScoreMatch && weightedScoreMatch[1]) {
                  score = parseInt(weightedScoreMatch[1]);
                }
              }
            }

            // 确保分数在0-100范围内
            score = Math.max(0, Math.min(100, score));

            // 基于分数确定风险等级（分数越高风险越低）
            if (score >= 90) {
              riskLevel = "low";
            } else if (score >= 70) {
              riskLevel = "medium_low";
            } else if (score >= 50) {
              riskLevel = "medium";
            } else if (score >= 30) {
              riskLevel = "medium_high";
            } else {
              riskLevel = "high";
            }

            // 如果文本中明确提到风险等级，优先使用文本中的判断（作为补充验证）
            if (fullContent.includes("最终风险等级")) {
              if (fullContent.match(/最终风险等级.*低风险/)) {
                riskLevel = "low";
              } else if (fullContent.match(/最终风险等级.*中低风险/)) {
                riskLevel = "medium_low";
              } else if (fullContent.match(/最终风险等级.*中高风险/)) {
                riskLevel = "medium_high";
              } else if (fullContent.match(/最终风险等级.*高风险/)) {
                riskLevel = "high";
              } else if (fullContent.match(/最终风险等级.*中风险/)) {
                riskLevel = "medium";
              }
            }

            // 从执行摘要提取更精准的摘要
            let summary = "";
            const execSummaryMatch = fullContent.match(/## 一、执行摘要[\s\S]{0,500}?### 1\.1 核心结论[\s\S]*?\n([\s\S]{0,300}?)(?=\n###|\n## |$)/);
            if (execSummaryMatch && execSummaryMatch[1]) {
              summary = execSummaryMatch[1].replace(/[#*`>]/g, "").trim().slice(0, 200) + "...";
            } else {
              summary = fullContent.slice(0, 200).replace(/[#*`]/g, "") + "...";
            }

            try {
              await diligenceReportManager.updateReport(reportId, {
                rawContent: fullContent,
                score: score,
                riskLevel: riskLevel,
                summary: summary,
                status: "completed",
              });
              console.log(`[Diligence] 报告已保存: ${reportId}, 内容长度: ${fullContent.length}, 核验状态: ${verificationStatus}`);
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
