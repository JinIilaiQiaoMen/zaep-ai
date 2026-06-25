import { NextRequest } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";

interface Message {
  role: "user" | "assistant" | "system";
  content: string;
}

// 联网搜索公司信息
async function searchCompanyInfo(companyName: string): Promise<string> {
  try {
    // 使用 fetch 调用内部的 ai/search API
    const response = await fetch(`${process.env.COZE_PROJECT_DOMAIN_DEFAULT || 'http://localhost:5000'}/api/ai/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: `${companyName} 公司 企业信息 最新 2024 2025 2026`,
        count: 5,
      }),
    });

    if (!response.ok) {
      console.error("[Search] Failed:", response.status);
      return "";
    }

    const data = await response.json();
    // /api/ai/search 返回格式: { query, results: [...], totalCount, metadata }
    if (data.results && Array.isArray(data.results) && data.results.length > 0) {
      const results = data.results
        .map((item: any) => `【${item.title}】\n${item.snippet}\n来源: ${item.source || item.url}`)
        .join("\n\n");
      
      return `以下是关于"${companyName}"的最新网络搜索结果：\n\n${results}`;
    }
    
    return "";
  } catch (error) {
    console.error("[Search] Error:", error);
    return "";
  }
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

    // 初始化LLM客户端
    const config = new Config();
    const client = new LLMClient(config);
    
    // 创建流式响应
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
          // 第一步：联网搜索公司信息
          safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: "🔍 正在联网搜索公司最新信息...\n\n" })}\n\n`));
          
          const searchResult = await searchCompanyInfo(companyName);
          
          if (searchResult) {
            safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: "✅ 已获取最新网络信息，正在进行AI分析...\n\n" })}\n\n`));
          } else {
            safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: "⚠️ 网络搜索未返回结果，将基于常识进行分析...\n\n" })}\n\n`));
          }
          
          // 第二步：构建系统提示
          const currentDate = new Date().toISOString().split('T')[0];
          const systemPrompt = `你是一位专业的企业背调分析师。当前日期是 ${currentDate}。

请根据${searchResult ? '搜索到的最新信息和' : ''}专业知识，生成一份标准完整版的企业背调报告。

${searchResult ? `以下是网络搜索到的真实信息，请优先参考这些信息进行分析：
---
${searchResult}
---
` : ''}

请严格按照以下模板格式输出完整报告（使用Markdown格式）：

---

# 企业背调报告（标准完整版）

## 一、报告基础信息

| 项目 | 具体内容 |
|------|----------|
| 背调目标企业 | （企业全称，如已知可标注统一社会信用代码） |
| 背调委托方 | （默认为：智元企业AI中台自动背调） |
| 背调周期 | （明确覆盖年限，如"近3年"） |
| 背调方式 | 1.官方渠道核查 2.第三方机构佐证 3.企业披露信息核验 4.舆情排查 5.合作方访谈 |
| 报告出具日期 | ${currentDate} |
| 背调结论等级 | □ 低风险/□ 中风险/□ 高风险/□ 待补充 |

## 二、目标企业核心概况（真实性基础）

### 2.1 企业基础信息（可验证）

**工商信息：**
- 注册地址：
- 成立时间：
- 法定代表人：
- 注册资本（实缴/认缴）：
- 企业类型：
- 经营范围：
- 经营状态：
- 信息来源：国家企业信用信息公示系统

**股权结构：**
- 核心股东（持股≥5%）：
- 实际控制人：
- 股权变更记录（近3年）：
- 是否存在股权质押、代持：
- 信息来源：

**核心管理层：**
- 董事长/总经理：
- 任职年限：
- 过往从业经历：
- 是否存在失信记录：

### 2.2 经营数据（真实性验证+合理性对标）

| 数据类型 | 具体数值（近3年） | 细分拆分 | 行业对标 | 数据来源 |
|----------|-------------------|----------|----------|----------|
| 年营收 | | | | |
| 净利润及利润率 | | | | |
| 核心业务指标 | | | | |
| 资产负债率 | | | | |

### 2.3 研发与供应链实力

**研发投入：**
- 近3年研发投入金额：
- 研发投入占营收比例：
- 研发人员规模及占比：
- 核心专利储备：

**供应链体系：**
- 核心供应商（前3家）：
- 合作年限：
- 产能利用率：
- 是否存在供应链纠纷：

## 三、法律合规与纠纷排查

### 3.1 合规体系核查

**合规部门设置：**
- 是否设立专门合规部门：
- 内控流程：
- 合规认证情况：

**全维度合规核查：**
- 知识产权合规：
- 数据合规：
- 劳动用工合规：
- 税务合规：
- 环保合规：
- 反垄断合规：
- 供应链合作合规：

### 3.2 法律纠纷详细披露

| 纠纷编号 | 纠纷类型 | 涉事方 | 涉案金额 | 案由 | 判决结果 | 解决状态 | 信息来源 |
|----------|----------|--------|----------|------|----------|----------|----------|
| 1 | | | | | | | |
| 2 | | | | | | | |

（若无纠纷，标注"近3年未查询到任何诉讼、仲裁记录"）

### 3.3 失信与行政处罚记录

**失信记录：**
- 是否被列入失信被执行人名单：
- 失信原因：
- 解除时间：

**行政处罚：**
- 近3年行政处罚情况：
- 处罚事由：
- 处罚金额：
- 整改情况：

## 四、负面影响排查

### 4.1 舆情负面影响核查

**排查范围：** 主流媒体、社交平台、投诉平台，覆盖近3年

**具体披露：**
1. 产品质量投诉：
   - 投诉数量：
   - 投诉集中问题：
   - 投诉处理率：

2. 品牌公关危机：
   - 是否发生重大负面事件：
   - 事件经过：
   - 处理措施：

3. 社交媒体负面：
   - 核心负面评价关键词：
   - 传播范围：

4. 无负面说明：（若无负面舆情需明确标注）

### 4.2 经营层面负面影响

1. 核心业务负面：
2. 供应链负面：
3. 其他负面：

## 五、风险评估与评分体系

### 5.1 评分体系

| 评估维度 | 权重 | 评分标准 | 实际得分 |
|----------|------|----------|----------|
| 真实性（基础信息+经营数据） | 25% | 基础信息可验证(10分)+经营数据有来源(10分)+研发/供应链完整(5分) | /25 |
| 法律合规 | 30% | 合规体系完善(10分)+无重大纠纷(10分)+无失信记录(10分) | /30 |
| 负面影响 | 20% | 无重大舆情(8分)+无经营负面(7分)+品牌口碑好(5分) | /20 |
| 经营稳健性 | 25% | 营收利润稳定(10分)+供应链研发强(10分)+行业竞争力(5分) | /25 |
| **综合得分** | **100%** | 四维度相加 | **/100** |

### 5.2 风险点明细及应对建议

| 风险等级 | 具体风险点 | 风险影响 | 应对建议 |
|----------|------------|----------|----------|
| | | | |
| | | | |

## 六、合作建议

### 6.1 合作可行性结论
□ 建议合作 / □ 谨慎合作 / □ 不建议合作

### 6.2 具体合作建议

**合作领域：**

**合作门槛：**

**风险规避：**

**后续跟进：**

## 七、报告说明与免责声明

1. **报告局限性：** 本报告基于背调周期内可获取的公开信息、第三方佐证及企业披露信息编制，若企业存在未公开的隐藏风险，本报告无法完全覆盖。

2. **信息时效性：** 本报告仅对背调周期内的信息负责，背调结束后企业经营状况、合规情况等发生变化，本报告不承担相关责任。

3. **用途说明：** 本报告仅用于委托方合作决策参考，不得用于其他用途，严禁擅自传播、篡改报告内容。

4. 核查人员签字：__________  日期：${currentDate}

5. 委托方确认：__________  日期：${currentDate}

---

**重要提示：**
1. 如果搜索结果中有最新的信息，请优先使用并标注来源
2. 报告内容应该体现时效性，提及最新的数据
3. 对于无法获取的信息，标注"暂未获取"并说明原因
4. 评分必须有明确依据，不可随意打分
5. 风险点和应对建议需要具体、有针对性，避免笼统表述`;

          // 第三步：构建消息并调用LLM
          const messages: Message[] = [
            { role: "system", content: systemPrompt },
            { role: "user", content: `请分析公司："${companyName}"，生成完整的标准版背调报告。` },
          ];
          
          const llmStream = client.stream(messages, {
            model: "doubao-seed-1-8-251228",
            temperature: 0.7,
          });
          
          let fullContent = "";
          
          for await (const chunk of llmStream) {
            if (isClosed) break;
            if (chunk.content) {
              const text = chunk.content.toString();
              fullContent += text;
              safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", content: text })}\n\n`));
            }
          }
          
          if (!isClosed) {
            // 提取评分和风险等级（从Markdown内容中解析）
            let score = 75;
            let riskLevel = "medium";
            
            // 尝试从内容中提取综合得分
            const scoreMatch = fullContent.match(/\*\*\/100\*\*|综合得分[^\d]*(\d+)/);
            if (scoreMatch && scoreMatch[1]) {
              score = parseInt(scoreMatch[1]);
            }
            
            // 尝试从内容中提取风险等级
            if (fullContent.includes('低风险') && fullContent.includes('□ 低风险')) {
              riskLevel = "low";
            } else if (fullContent.includes('高风险') && fullContent.includes('□ 高风险')) {
              riskLevel = "high";
            }
            
            safeEnqueue(encoder.encode(`data: ${JSON.stringify({ 
              type: "complete", 
              raw: fullContent,
              score: score,
              riskLevel: riskLevel
            })}\n\n`));
            
            safeEnqueue(encoder.encode(`data: [DONE]\n\n`));
          }
          
          safeClose();
        } catch (error) {
          console.error("Stream error:", error);
          if (!isClosed) {
            safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", message: "分析失败，请重试" })}\n\n`));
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
    console.error("API error:", error);
    return new Response(JSON.stringify({ error: "服务器错误" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
