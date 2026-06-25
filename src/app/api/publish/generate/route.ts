import { NextRequest, NextResponse } from "next/server";
import { ContentAgentConfig, CONTENT_STYLES, CONTENT_LENGTHS, GENERALIZATION_LEVELS, ContentItem } from "@/types/publish";
import { LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent, extractContentFromChunk, isInvalidResult } from "@/lib/llm-utils";
import fs from "fs";
import path from "path";

// 配置文件路径
const CONFIG_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_agent_config.json");
const CONTENT_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_content_queue.json");
const DATA_REPORTS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "crawler_results.json");

// 读取配置
function readConfig(): ContentAgentConfig | null {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Generate] Read config error:", error);
  }
  return null;
}

// 读取数据报告
function readDataReports(): any[] {
  try {
    if (fs.existsSync(DATA_REPORTS_FILE)) {
      const data = fs.readFileSync(DATA_REPORTS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Generate] Read data reports error:", error);
  }
  return [];
}

// 保存内容到队列
function saveContentToQueue(content: ContentItem) {
  try {
    const dataDir = path.dirname(CONTENT_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    
    let contents: ContentItem[] = [];
    if (fs.existsSync(CONTENT_FILE)) {
      const data = fs.readFileSync(CONTENT_FILE, "utf-8");
      contents = JSON.parse(data);
    }
    contents.unshift(content);
    fs.writeFileSync(CONTENT_FILE, JSON.stringify(contents, null, 2));
  } catch (error) {
    console.error("[Generate] Save content error:", error);
  }
}

// 调用LLM生成内容
async function generateWithLLM(prompt: string, temperature: number): Promise<string> {
  const config = new Config();
  const client = new LLMClient(config);
  
  // 使用流式调用并收集结果
  const messages = [{ role: "user" as const, content: prompt }];
  
  try {
    const stream = client.stream(messages, { temperature });
    let result = await collectStreamContent(stream);
    
    // 如果结果无效，尝试使用invoke方法
    if (isInvalidResult(result)) {
// // console.log("[Generate] Stream result invalid, trying invoke...");
      try {
        const response = await client.invoke(messages, { temperature });
        result = extractContentFromChunk(response);
      } catch (e) {
        console.error("[Generate] Invoke fallback failed:", e);
      }
    }
    
    return result;
  } catch (error) {
    console.error("[Generate] LLM call failed:", error);
    throw error;
  }
}

// 生成内容Prompt
function buildGenerationPrompt(
  config: ContentAgentConfig,
  dataContext: string,
  index: number,
  totalCount: number
): string {
  const styleInfo = CONTENT_STYLES[config.contentStyle];
  const lengthInfo = CONTENT_LENGTHS[config.contentLength];
  
  // 根据泛化程度调整提示词
  const variationHint = config.generalization === "conservative" 
    ? "保持品牌调性一致，使用相似的表达结构" 
    : config.generalization === "aggressive" 
    ? "大胆尝试不同的表达方式和创意角度" 
    : "在品牌一致性和创意多样性之间取得平衡";

  return `你是一位专业的${styleInfo.name}内容创作专家。

## 任务
基于提供的数据洞察，生成第${index + 1}/${totalCount}篇营销内容。

## 数据洞察
${dataContext}

## 内容要求
- 风格：${styleInfo.name}（${styleInfo.description}）
- 语调：${styleInfo.tone}
- 字数：${lengthInfo.minWords}-${lengthInfo.maxWords}字
- 关键词：${config.keywords.join("、")}
- 目标受众：${config.targetAudience.length > 0 ? config.targetAudience.join("、") : "大众用户"}
- 多样性：${variationHint}

## 输出格式（严格按JSON格式输出）
{
  "title": "吸引眼球的标题（包含关键词）",
  "content": "正文内容（符合风格和字数要求）",
  "tags": ["标签1", "标签2", "标签3", "标签4", "标签5"]
}

## 注意事项
1. 避免敏感词和违规内容
2. 符合平台内容规范
3. 内容要有吸引力和传播性
4. 只输出JSON，不要其他内容`;
}

// 构建数据上下文
function buildDataContext(dataSource?: { type: string; id?: string }): string {
  const reports = readDataReports();
  
  if (reports.length === 0) {
    // 没有数据报告时使用示例数据
    return `
### 市场趋势
- 跨境电商独立站成为新趋势，DTC品牌模式受追捧
- 社交媒体营销ROI持续提升，内容营销成为主流
- 消费者更加注重品牌故事和产品品质

### 热门话题
1. 品牌出海策略
2. 独立站运营技巧
3. 跨境支付解决方案
4. 海外仓物流优化

### 用户痛点
- 获客成本高，需要精准投放
- 品牌认知度低，需要内容营销
- 跨境物流慢，影响用户体验
`;
  }

  // 使用最新的数据报告
  const latestReports = reports.slice(0, 3);
  return latestReports.map((r, i) => `
### 数据报告 ${i + 1}: ${r.taskName || r.url || "未知来源"}
${r.summary || r.content?.slice(0, 500) || "无内容"}
`).join("\n");
}

// POST: 生成内容（非流式版本，简单可靠）
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { count = 1, dataSource } = body;

    const config = readConfig();
    if (!config) {
      return NextResponse.json({ error: "请先配置内容Agent" }, { status: 400 });
    }

    const temperature = GENERALIZATION_LEVELS[config.generalization].temperature;
    const dataContext = buildDataContext(dataSource);
    
    const generatedContents: ContentItem[] = [];

    for (let i = 0; i < count; i++) {
      try {
        const prompt = buildGenerationPrompt(config, dataContext, i, count);
        const llmResponse = await generateWithLLM(prompt, temperature);
        
        // 解析JSON响应
        let parsedContent;
        try {
          // 尝试提取JSON
          const jsonMatch = llmResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            parsedContent = JSON.parse(jsonMatch[0]);
          } else {
            throw new Error("No JSON found in response");
          }
        } catch {
          // 如果解析失败，使用原始内容
          parsedContent = {
            title: `内容 #${Date.now()}`,
            content: llmResponse,
            tags: config.keywords.slice(0, 5),
          };
        }

        const contentItem: ContentItem = {
          id: `content_${Date.now()}_${i}`,
          configId: config.id,
          title: parsedContent.title || `生成内容 ${i + 1}`,
          content: parsedContent.content || llmResponse,
          tags: parsedContent.tags || config.keywords.slice(0, 5),
          style: config.contentStyle,
          length: config.contentLength,
          channels: config.channels.filter(c => c.enabled).map(c => c.platform),
          status: config.reviewMode === "auto" ? "approved" : "pending",
          dataSourceType: dataSource?.type,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        // 保存到队列
        saveContentToQueue(contentItem);
        generatedContents.push(contentItem);
        
      } catch (error) {
        console.error(`[Generate] Error generating content ${i + 1}:`, error);
      }
    }

    return NextResponse.json({
      success: true,
      generatedCount: generatedContents.length,
      contents: generatedContents,
      message: `成功生成 ${generatedContents.length} 篇内容`,
    });
  } catch (error) {
    console.error("[Generate] POST error:", error);
    return NextResponse.json({ error: "内容生成失败" }, { status: 500 });
  }
}
