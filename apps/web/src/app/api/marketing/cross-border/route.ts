import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent, extractContentFromChunk, isInvalidResult } from "@/lib/llm-utils";
import {
  createS3ObjectStorageFromEnv,
  createDefaultStorageObjectRepository,
  S3ObjectNotFoundError,
  type S3ObjectStorage,
} from "@/lib/storage";

// 跨境电商内容的对象存储定位信息（对象 key 由服务端生成，业务文件名仅作为元数据）
const CROSS_BORDER_PREFIX = "marketing/cross-border";
const CROSS_BORDER_FILE_NAME = "cross_border_content.json";
const CROSS_BORDER_REF_TYPE = "marketing-data";
const CROSS_BORDER_REF_ID = "cross-border-content";

function getStorage(): S3ObjectStorage {
  return createS3ObjectStorageFromEnv();
}

function serializeContent(data: unknown): Buffer {
  return Buffer.from(JSON.stringify(data, null, 2), "utf8");
}

// 读取最新内容数据：对象不存在回退默认空列表；其他失败抛错
async function readContentData(): Promise<any> {
  const empty = { contents: [], stats: { total: 0, monthly: 0 } };
  try {
    const storage = getStorage();
    const repository = createDefaultStorageObjectRepository();
    if (!repository) return empty;
    const records = await repository.findByBusinessRef(CROSS_BORDER_REF_TYPE, CROSS_BORDER_REF_ID);
    if (records.length === 0) return empty;
    const latest = records[records.length - 1];
    try {
      const body = await storage.getObject(latest.key);
      return JSON.parse(body.body.toString("utf8"));
    } catch (error) {
      if (error instanceof S3ObjectNotFoundError) return empty;
      throw error;
    }
  } catch (error) {
    // 对象存储未配置或不可用时降级为空列表，不能让内容接口整体 500
    console.warn("[CrossBorder API] 对象存储不可用，回退空数据:", error);
    return empty;
  }
}

// 上传内容数据到 S3 并写 storage_objects（失败抛错）
async function saveContentData(data: any): Promise<void> {
  try {
    const storage = getStorage();
    await storage.uploadObject({
      data: serializeContent(data),
      originalName: CROSS_BORDER_FILE_NAME,
      contentType: "application/json",
      prefix: CROSS_BORDER_PREFIX,
      refType: CROSS_BORDER_REF_TYPE,
      refId: CROSS_BORDER_REF_ID,
    });
  } catch (error) {
    console.warn("[CrossBorder API] 内容持久化失败，仅返回内存结果:", error);
  }
}

// 支持的语言
const LANGUAGES: Record<string, { name: string; nativeName: string }> = {
  en: { name: "英语", nativeName: "English" },
  ja: { name: "日语", nativeName: "日本語" },
  ko: { name: "韩语", nativeName: "한국어" },
  es: { name: "西班牙语", nativeName: "Español" },
  fr: { name: "法语", nativeName: "Français" },
  de: { name: "德语", nativeName: "Deutsch" },
  pt: { name: "葡萄牙语", nativeName: "Português" },
  ar: { name: "阿拉伯语", nativeName: "العربية" },
  th: { name: "泰语", nativeName: "ไทย" },
  vi: { name: "越南语", nativeName: "Tiếng Việt" },
  ru: { name: "俄语", nativeName: "Русский" },
  it: { name: "意大利语", nativeName: "Italiano" },
};

// 内容类型配置
const CONTENT_TYPES: Record<string, { name: string; description: string; maxLength: number }> = {
  amazon_listing: {
    name: "亚马逊Listing",
    description: "产品标题、五点描述、产品详情",
    maxLength: 2000,
  },
  tiktok_script: {
    name: "TikTok脚本",
    description: "短视频脚本，包含分镜和台词",
    maxLength: 1500,
  },
  social_post: {
    name: "社媒帖子",
    description: "Instagram/Facebook/Twitter帖子",
    maxLength: 500,
  },
  product_description: {
    name: "产品描述",
    description: "独立站产品详情页",
    maxLength: 1000,
  },
  email_marketing: {
    name: "邮件营销",
    description: "营销邮件内容",
    maxLength: 800,
  },
};

// 调用LLM生成内容
async function generateWithLLM(prompt: string): Promise<string> {
  const config = new Config();
  const client = new LLMClient(config);

  const messages = [{ role: "user" as const, content: prompt }];
  
  try {
    const stream = client.stream(messages, { temperature: 0.7 });
    let result = await collectStreamContent(stream);
    
    // 如果结果无效，尝试使用invoke方法
    if (isInvalidResult(result)) {
// // console.log("[CrossBorder] Stream result invalid, trying invoke...");
      try {
        const response = await client.invoke(messages, { temperature: 0.7 });
        result = extractContentFromChunk(response);
      } catch (e) {
        console.error("[CrossBorder] Invoke fallback failed:", e);
      }
    }
    
    return result;
  } catch (error) {
    console.error("[CrossBorder] LLM call failed:", error);
    throw error;
  }
}

// 构建AI智能填充提示词
function buildFillPrompt(userPrompt: string): string {
  return `你是一位跨境电商产品专家。根据用户的简短描述，生成详细的产品信息。

用户描述：${userPrompt}

请分析并返回以下信息（JSON格式）：
{
  "productName": "产品名称（简洁明确）",
  "category": "产品类别",
  "features": ["卖点1", "卖点2", "卖点3"],
  "targetAudience": "目标受众描述",
  "keywords": ["关键词1", "关键词2", "关键词3"],
  "suggestedContentType": "推荐的内容类型（amazon_listing/tiktok_script/social_post/product_description/email_marketing之一）",
  "suggestedLanguage": "推荐的目标语言代码（en/ja/ko/es/fr/de/pt/ar/th/vi/ru/it之一）"
}

只返回JSON，不要有其他内容。`;
}

// 构建生成Prompt
function buildPrompt(
  contentType: string,
  targetLanguage: string,
  productInfo: {
    name: string;
    category?: string;
    features?: string[];
    targetAudience?: string;
    keywords?: string[];
  }
): string {
  const langInfo = LANGUAGES[targetLanguage];
  const typeInfo = CONTENT_TYPES[contentType];

  return `你是一位专业的跨境电商内容创作专家，精通${langInfo.name}。

## 任务
为一款产品生成${typeInfo.name}内容。

## 产品信息
- 产品名称：${productInfo.name}
- 产品类别：${productInfo.category || "通用"}
- 核心卖点：${productInfo.features?.join("、") || "品质优良、性价比高"}
- 目标受众：${productInfo.targetAudience || "海外消费者"}
- 关键词：${productInfo.keywords?.join("、") || productInfo.name}

## 内容类型：${typeInfo.name}
${typeInfo.description}

## 输出要求
1. 使用${langInfo.name}（${langInfo.nativeName}）撰写
2. 内容要符合目标市场的文化和消费习惯
3. 突出产品卖点，吸引目标受众
4. 字数控制在${typeInfo.maxLength}字以内
5. 符合平台内容规范

## 输出格式
根据内容类型，按以下格式输出：

${
  contentType === "amazon_listing"
    ? `### 标题
[产品标题，包含关键词，200字符以内]

### 五点描述
1. [第一点：核心卖点]
2. [第二点：产品特性]
3. [第三点：使用场景]
4. [第四点：品质保证]
5. [第五点：售后保障]

### 产品详情
[详细的产品描述，突出优势]`
    : contentType === "tiktok_script"
    ? `### 标题
[视频标题]

### 时长
[建议视频时长]

### 分镜脚本
**场景1** (0-3秒)
[画面描述]
[旁白/台词]

**场景2** (3-8秒)
[画面描述]
[旁白/台词]

**场景3** (8-15秒)
[画面描述]
[旁白/台词]

### 标签
[建议使用的标签]`
    : `### 内容
[完整内容]

### 标签
[建议使用的标签，用逗号分隔]`
}

只输出内容，不要有其他解释。`;
}

// GET: 获取内容列表和统计
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");
    const language = searchParams.get("language");

    const data = await readContentData();
    let contents = data.contents || [];

    // 筛选
    if (type) {
      contents = contents.filter((c: any) => c.contentType === type);
    }
    if (language) {
      contents = contents.filter((c: any) => c.targetLanguage === language);
    }

    return NextResponse.json({
      success: true,
      contents,
      stats: data.stats,
      languages: LANGUAGES,
      contentTypes: CONTENT_TYPES,
    });
  } catch (error) {
    console.error("[CrossBorder API] GET error:", error);
    return NextResponse.json({ success: false, error: "获取内容失败" }, { status: 500 });
  }
}

// POST: 生成新内容或AI智能填充
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);

    // AI智能填充提示词
    if (body.action === "fillPrompt") {
      const { prompt } = body;
      if (!prompt) {
        return NextResponse.json(
          { success: false, error: "请提供产品描述" },
          { status: 400 }
        );
      }

      const fillPrompt = buildFillPrompt(prompt);
      const response = await generateWithLLM(fillPrompt);

      // 解析JSON响应
      try {
        // 提取JSON
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const data = JSON.parse(jsonMatch[0]);
          return NextResponse.json({
            success: true,
            data,
          });
        }
      } catch (parseError) {
        console.error("[CrossBorder API] Parse fill result error:", parseError);
      }

      return NextResponse.json(
        { success: false, error: "解析AI响应失败" },
        { status: 500 }
      );
    }

    // 生成内容
    const { contentType, targetLanguage, productInfo } = body;

    if (!contentType || !targetLanguage || !productInfo?.name) {
      return NextResponse.json(
        { success: false, error: "请提供内容类型、目标语言和产品信息" },
        { status: 400 }
      );
    }

    // 生成内容
    const prompt = buildPrompt(contentType, targetLanguage, productInfo);
    const generatedContent = await generateWithLLM(prompt);

    // 保存内容
    const data = await readContentData();
    const newContent = {
      id: `content_${Date.now()}`,
      contentType,
      targetLanguage,
      languageName: LANGUAGES[targetLanguage]?.name,
      productInfo,
      content: generatedContent,
      createdAt: new Date().toISOString(),
    };

    data.contents.unshift(newContent);
    data.stats.total = data.contents.length;
    data.stats.monthly = data.contents.filter(
      (c: any) => new Date(c.createdAt).getMonth() === new Date().getMonth()
    ).length;
    await saveContentData(data);

    return NextResponse.json({
      success: true,
      content: newContent,
      message: "内容生成成功",
    });
  } catch (error) {
    console.error("[CrossBorder API] POST error:", error);
    return NextResponse.json({ success: false, error: "内容生成失败" }, { status: 500 });
  }
}

// DELETE: 删除内容
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "缺少内容ID" }, { status: 400 });
    }

    const data = await readContentData();
    data.contents = data.contents.filter((c: any) => c.id !== id);
    data.stats.total = data.contents.length;
    await saveContentData(data);

    return NextResponse.json({ success: true, message: "内容已删除" });
  } catch (error) {
    console.error("[CrossBorder API] DELETE error:", error);
    return NextResponse.json({ success: false, error: "删除失败" }, { status: 500 });
  }
}
