import { parseBody } from "@/lib/api-utils";
import { NextRequest } from 'next/server';
import { LLMClient, Config } from '@/lib/coze-compat';

/**
 * 智能回复生成结果
 */
interface ReplyResult {
  messageId: string;
  customerName: string;
  platform: string;
  originalMessage: string;
  intent: string;
  generatedReply: string;
  confidence: number;
  tone: string;           // 回复语气
  suggestedFollowUp?: string;  // 建议的后续跟进
}

/**
 * 回复风格配置
 */
const REPLY_STYLES: Record<string, { tone: string; template: string }> = {
  taobao: {
    tone: '亲切友好',
    template: '使用"亲"、"您"等亲切称呼，语气热情周到',
  },
  xiaohongshu: {
    tone: '活泼可爱',
    template: '使用表情符号，语气年轻活泼，可以适当使用网络流行语',
  },
  amazon: {
    tone: '专业礼貌',
    template: '正式商务英语，专业、礼貌、简洁',
  },
  facebook: {
    tone: '友好专业',
    template: '亲切但不失专业，适合社交媒体的轻松语气',
  },
  whatsapp: {
    tone: '简洁高效',
    template: '简短直接，适合即时通讯的特点',
  },
  default: {
    tone: '专业礼貌',
    template: '保持专业、礼貌、清晰的沟通风格',
  },
};

/**
 * POST /api/emails/generate-replies
 * 
 * 批量生成智能回复（支持流式输出）
 * 
 * 请求体:
 * {
 *   messages: Array<{
 *     id: string;
 *     content: string;
 *     platform: string;
 *     customerName: string;
 *     subject?: string;
 *     intent?: string;        // 可选，如果已有意图分析结果
 *     context?: string;       // 可选，额外上下文信息
 *   }>,
 *   style?: string;           // 可选，统一回复风格
 *   stream?: boolean;         // 是否流式输出
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { messages, style, stream = false } = body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return Response.json({
        success: false,
        error: 'messages is required and must be a non-empty array',
      }, { status: 400 });
    }

    // 配置 LLM 客户端
    const config = new Config();
    const llmClient = new LLMClient(config);

    // 流式输出
    if (stream) {
      const encoder = new TextEncoder();
      
      const streamResponse = new ReadableStream({
        async start(controller) {
          for (const msg of messages) {
            try {
              const replyStyle = REPLY_STYLES[msg.platform] || REPLY_STYLES.default;
              
              const systemPrompt = `你是一位专业的客服回复专家。请根据客户消息生成合适的回复。

回复要求：
1. 风格：${replyStyle.template}
2. 语言：根据客户消息的语言自动匹配（中文/英文）
3. 内容：直接针对客户问题给出有帮助的回答
4. 长度：简洁明了，一般不超过100字
5. 语气：${replyStyle.tone}

请直接输出回复内容，不要添加任何解释或标记。`;

              const userMessage = `平台：${msg.platform}
客户名称：${msg.customerName}
${msg.subject ? `主题：${msg.subject}` : ''}
${msg.intent ? `意图分类：${msg.intent}` : ''}
${msg.context ? `上下文：${msg.context}` : ''}

客户消息：
${msg.content}

请生成专业的客服回复：`;

              const llmStream = llmClient.stream([
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userMessage },
              ], { temperature: 0.7 });

              let replyContent = '';
              
              // 发送消息开始标记
              controller.enqueue(encoder.encode(JSON.stringify({
                type: 'start',
                messageId: msg.id,
                customerName: msg.customerName,
                platform: msg.platform,
                originalMessage: msg.content,
              }) + '\n'));

              for await (const chunk of llmStream) {
                if (chunk.content) {
                  const text = chunk.content.toString();
                  replyContent += text;
                  
                  // 发送流式内容
                  controller.enqueue(encoder.encode(JSON.stringify({
                    type: 'chunk',
                    messageId: msg.id,
                    content: text,
                  }) + '\n'));
                }
              }

              // 发送消息完成标记
              controller.enqueue(encoder.encode(JSON.stringify({
                type: 'complete',
                messageId: msg.id,
                generatedReply: replyContent,
                confidence: 0.85,
                tone: replyStyle.tone,
              }) + '\n'));

            } catch (error: any) {
              // 发送错误信息
              controller.enqueue(encoder.encode(JSON.stringify({
                type: 'error',
                messageId: msg.id,
                error: error.message || '生成回复失败',
              }) + '\n'));
            }
          }
          
          // 发送全部完成标记
          controller.enqueue(encoder.encode(JSON.stringify({
            type: 'done',
            total: messages.length,
          }) + '\n'));
          
          controller.close();
        },
      });

      return new Response(streamResponse, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      });
    }

    // 非流式输出 - 批量生成所有回复
    const results: ReplyResult[] = [];

    for (const msg of messages) {
      const replyStyle = REPLY_STYLES[msg.platform] || REPLY_STYLES.default;
      
      const systemPrompt = `你是一位专业的客服回复专家。请根据客户消息生成合适的回复。

回复要求：
1. 风格：${replyStyle.template}
2. 语言：根据客户消息的语言自动匹配（中文/英文）
3. 内容：直接针对客户问题给出有帮助的回答
4. 长度：简洁明了，一般不超过100字
5. 语气：${replyStyle.tone}

请直接输出回复内容，不要添加任何解释或标记。`;

      const userMessage = `平台：${msg.platform}
客户名称：${msg.customerName}
${msg.subject ? `主题：${msg.subject}` : ''}
${msg.intent ? `意图分类：${msg.intent}` : ''}
${msg.context ? `上下文：${msg.context}` : ''}

客户消息：
${msg.content}

请生成专业的客服回复：`;

      try {
        const llmStream = llmClient.stream([
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ], { temperature: 0.7 });

        let replyContent = '';
        for await (const chunk of llmStream) {
          if (chunk.content) {
            replyContent += chunk.content.toString();
          }
        }

        results.push({
          messageId: msg.id,
          customerName: msg.customerName,
          platform: msg.platform,
          originalMessage: msg.content,
          intent: msg.intent || '未知',
          generatedReply: replyContent.trim(),
          confidence: 0.85,
          tone: replyStyle.tone,
        });

      } catch (error: any) {
        console.error(`Failed to generate reply for message ${msg.id}:`, error);
        results.push({
          messageId: msg.id,
          customerName: msg.customerName,
          platform: msg.platform,
          originalMessage: msg.content,
          intent: msg.intent || '未知',
          generatedReply: '',
          confidence: 0,
          tone: replyStyle.tone,
        });
      }
    }

    return Response.json({
      success: true,
      data: {
        total: messages.length,
        generated: results.filter(r => r.confidence > 0).length,
        results,
      },
    });

  } catch (error: any) {
    console.error('Generate replies error:', error);
    return Response.json({
      success: false,
      error: 'Failed to generate replies',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    }, { status: 500 });
  }
}

/**
 * GET /api/emails/generate-replies
 * 
 * 获取API信息
 */
export async function GET() {
  return Response.json({
    name: 'Email Smart Reply Generation API',
    version: '1.0.0',
    description: '批量生成智能回复，支持流式输出，根据平台特点自动调整回复风格',
    supportedPlatforms: Object.keys(REPLY_STYLES),
    replyStyles: Object.entries(REPLY_STYLES).map(([platform, style]) => ({
      platform,
      tone: style.tone,
      template: style.template,
    })),
    endpoints: {
      POST: {
        path: '/api/emails/generate-replies',
        description: '批量生成智能回复',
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
              intent: 'string? - 意图分类',
              context: 'string? - 额外上下文',
            },
          },
          style: {
            type: 'string',
            required: false,
            description: '统一回复风格覆盖',
          },
          stream: {
            type: 'boolean',
            required: false,
            default: false,
            description: '是否使用流式输出',
          },
        },
        streamEvents: {
          start: '消息开始处理',
          chunk: '回复内容片段',
          complete: '消息回复完成',
          error: '处理出错',
          done: '全部处理完成',
        },
      },
    },
  });
}
