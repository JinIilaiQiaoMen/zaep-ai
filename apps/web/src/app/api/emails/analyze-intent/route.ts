import { parseBody } from "@/lib/api-utils";
import { NextRequest } from 'next/server';
import { LLMClient, Config } from '@/lib/coze-compat';

/**
 * 消息意图分析结果
 */
interface IntentAnalysis {
  messageId: string;
  intent: string;           // 主要意图：询价/售后/投诉/咨询/订单/其他
  sentiment: string;        // 情感：positive/neutral/negative
  urgency: 'high' | 'medium' | 'low';  // 紧急程度
  category: string;         // 业务分类
  keywords: string[];       // 关键词
  suggestedAction: string;  // 建议操作
  confidence: number;       // 置信度 0-1
  language: string;         // 消息语言
}

/**
 * POST /api/emails/analyze-intent
 * 
 * 批量分析消息意图
 * 
 * 请求体:
 * {
 *   messages: Array<{
 *     id: string;
 *     content: string;
 *     platform: string;
 *     customerName: string;
 *     subject?: string;
 *   }>
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { messages } = body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return Response.json({
        success: false,
        error: 'messages is required and must be a non-empty array',
      }, { status: 400 });
    }

    // 配置 LLM 客户端
    const config = new Config();
    const llmClient = new LLMClient(config);

    const results: IntentAnalysis[] = [];

    // 批量处理每条消息
    for (const msg of messages) {
      const systemPrompt = `你是一个专业的客服消息意图分析专家。请分析以下客户消息，返回JSON格式的分析结果。

分析维度：
1. intent（意图）：询价/售后/投诉/咨询/订单/物流/退换货/其他
2. sentiment（情感）：positive（积极）/neutral（中立）/negative（消极）
3. urgency（紧急程度）：high（紧急）/medium（一般）/low（不紧急）
4. category（业务分类）：如产品咨询、订单状态、物流查询、质量问题、价格谈判等
5. keywords（关键词）：提取3-5个关键信息词
6. suggestedAction（建议操作）：建议客服采取的行动
7. confidence（置信度）：0-1之间的数字
8. language（语言）：zh（中文）/en（英文）/其他

请严格按照以下JSON格式返回，不要添加任何其他内容：
{"intent":"xxx","sentiment":"xxx","urgency":"xxx","category":"xxx","keywords":["xxx","xxx"],"suggestedAction":"xxx","confidence":0.95,"language":"xxx"}`;

      const userMessage = `平台：${msg.platform}
客户名称：${msg.customerName}
${msg.subject ? `主题：${msg.subject}` : ''}
消息内容：${msg.content}

请分析这条消息的意图和相关信息。`;

      try {
        // 调用LLM进行意图分析
        const stream = llmClient.stream([
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ], { temperature: 0.3 });

        let responseText = '';
        for await (const chunk of stream) {
          if (chunk.content) {
            responseText += chunk.content.toString();
          }
        }

        // 解析JSON结果
        let analysis: Partial<IntentAnalysis>;
        try {
          // 清理可能的markdown代码块
          const cleanText = responseText.replace(/```json\n?|\n?```/g, '').trim();
          analysis = JSON.parse(cleanText);
        } catch {
          // 如果解析失败，使用默认值
          analysis = {
            intent: '其他',
            sentiment: 'neutral',
            urgency: 'medium',
            category: '一般咨询',
            keywords: [],
            suggestedAction: '需要人工处理',
            confidence: 0.5,
            language: 'zh',
          };
        }

        results.push({
          messageId: msg.id,
          intent: analysis.intent || '其他',
          sentiment: analysis.sentiment || 'neutral',
          urgency: analysis.urgency || 'medium',
          category: analysis.category || '一般咨询',
          keywords: analysis.keywords || [],
          suggestedAction: analysis.suggestedAction || '需要人工处理',
          confidence: analysis.confidence || 0.5,
          language: analysis.language || 'zh',
        });

      } catch (error) {
        console.error(`Failed to analyze message ${msg.id}:`, error);
        // 添加失败占位结果
        results.push({
          messageId: msg.id,
          intent: '分析失败',
          sentiment: 'neutral',
          urgency: 'medium',
          category: '未知',
          keywords: [],
          suggestedAction: '需要人工处理',
          confidence: 0,
          language: 'unknown',
        });
      }
    }

    return Response.json({
      success: true,
      data: {
        total: messages.length,
        analyzed: results.length,
        results,
      },
    });

  } catch (error: any) {
    console.error('Intent analysis error:', error);
    return Response.json({
      success: false,
      error: 'Failed to analyze message intents',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    }, { status: 500 });
  }
}

/**
 * GET /api/emails/analyze-intent
 * 
 * 获取API信息
 */
export async function GET() {
  return Response.json({
    name: 'Email Intent Analysis API',
    version: '1.0.0',
    description: '批量分析消息意图，返回每条消息的意图分类、情感、紧急程度等信息',
    endpoints: {
      POST: {
        path: '/api/emails/analyze-intent',
        description: '批量分析消息意图',
        parameters: {
          messages: {
            type: 'array',
            required: true,
            description: '消息数组',
            items: {
              id: 'string - 消息ID',
              content: 'string - 消息内容',
              platform: 'string - 平台来源',
              customerName: 'string - 客户名称',
              subject: 'string? - 消息主题',
            },
          },
        },
        response: {
          intent: '询价/售后/投诉/咨询/订单/物流/退换货/其他',
          sentiment: 'positive/neutral/negative',
          urgency: 'high/medium/low',
          category: '业务分类',
          keywords: '关键词数组',
          suggestedAction: '建议操作',
          confidence: '置信度 0-1',
          language: '消息语言',
        },
      },
    },
  });
}
