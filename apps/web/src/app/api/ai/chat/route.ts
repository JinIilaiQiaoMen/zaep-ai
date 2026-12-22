import { parseBody } from "@/lib/api-utils";
import { NextRequest } from 'next/server';
import { LLMClient, Config, HeaderUtils } from '@/lib/coze-compat';
import { getActiveModelInfo } from '@/lib/model-registry';
import {
  authenticateRequest,
  checkApiRateLimit,
  createErrorResponse,
  ApiError,
  ERROR_CODES,
} from '@/lib/api/auth';
import { logAiCall, getModelCost } from '@/lib/ai-usage-logger';

/**
 * POST /api/ai/chat
 *
 * AI 聊天对话接口
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();
  // 从模型注册中心获取当前活跃模型名称
  const activeModel = getActiveModelInfo();
  let modelId = activeModel?.modelName || 'doubao-pro-32k';
  let inputTokens = 0;
  let outputTokens = 0;
  let success = true;
  let errorMessage: string | undefined;
  
  try {
    // 1. 认证
    const authResult = await authenticateRequest(request);
    if (!authResult.success) {
      return createErrorResponse(authResult.error!);
    }

    // 2. 限流检查
    const rateLimitResult = await checkApiRateLimit(request);
    if (!rateLimitResult.allowed) {
      return createErrorResponse(rateLimitResult.error!);
    }

    // 3. 解析请求体
    const body = await parseBody(request);

    const {
      messages,
      temperature = 0.7,
      stream = false,
      model, // 可选的模型参数
      agentId,
      conversationId,
      userId,
    } = body;
    
    // 如果请求中指定了模型，使用该模型
    if (model) {
      modelId = model;
    }

    // 4. 验证请求参数
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      throw new ApiError(
        400,
        ERROR_CODES.INVALID_REQUEST,
        'messages is required and must be a non-empty array'
      );
    }

    // 估算输入 token 数（粗略估计：每 4 个字符约 1 个 token）
    const inputText = messages.map((m: any) => m.content || '').join('');
    inputTokens = Math.ceil(inputText.length / 4);

    // 5. 配置 LLM 客户端
    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const llmClient = new LLMClient(config);

    // 6. 处理请求
    if (stream) {
      // 流式响应
      const encoder = new TextEncoder();
      let outputText = '';

      const streamResponse = new ReadableStream({
        async start(controller) {
          try {
            // 使用流式聊天
            const llmStream = llmClient.stream(
              messages,
              { temperature },
              undefined,
              customHeaders
            );

            for await (const chunk of llmStream) {
              if (chunk.content) {
                const content = chunk.content.toString();
                outputText += content;
                
                const data = JSON.stringify({
                  id: `chatcmpl-${Date.now()}`,
                  object: 'chat.completion.chunk',
                  created: Date.now(),
                  choices: [{
                    delta: { content },
                    index: 0,
                  }],
                });

                controller.enqueue(encoder.encode(`data: ${data}\n\n`));
              }
              
              // 检查是否有 token 使用信息
              const chunkWithUsage = chunk as any;
              if (chunkWithUsage.usage) {
                inputTokens = chunkWithUsage.usage.prompt_tokens || inputTokens;
                outputTokens = chunkWithUsage.usage.completion_tokens || outputTokens;
              }
            }

            // 如果没有从 chunk 获取到 token 数，估算输出 token
            if (outputTokens === 0) {
              outputTokens = Math.ceil(outputText.length / 4);
            }

            // 发送完成信号
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
            
            // 记录日志
            const latency = Date.now() - startTime;
            logAiCall({
              modelId,
              modelName: modelId,
              inputTokens,
              outputTokens,
              latency,
              success: true,
              requestType: 'chat',
              streaming: true,
              agentId,
              conversationId,
              userId,
            }).catch(console.error);
          } catch (error: any) {
            success = false;
            errorMessage = error.message;
            controller.error(error);
            
            // 记录失败日志
            const latency = Date.now() - startTime;
            logAiCall({
              modelId,
              modelName: modelId,
              inputTokens,
              outputTokens: 0,
              latency,
              success: false,
              errorMessage,
              requestType: 'chat',
              streaming: true,
              agentId,
              conversationId,
              userId,
            }).catch(console.error);
          }
        },
      });

      return new Response(streamResponse, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'X-RateLimit-Remaining': rateLimitResult.remaining?.toString() || '0',
          'X-RateLimit-Reset': rateLimitResult.resetTime?.toString() || '0',
        },
      });
    } else {
      // 非流式响应 - 使用stream方法收集所有内容
      const llmStream = llmClient.stream(
        messages,
        { temperature },
        undefined,
        customHeaders
      );

      let fullContent = '';

      for await (const chunk of llmStream) {
        if (chunk.content) {
          fullContent += chunk.content.toString();
        }
        
        // 检查是否有 token 使用信息
        const chunkWithUsage = chunk as any;
        if (chunkWithUsage.usage) {
          inputTokens = chunkWithUsage.usage.prompt_tokens || inputTokens;
          outputTokens = chunkWithUsage.usage.completion_tokens || outputTokens;
        }
      }
      
      // 如果没有从 chunk 获取到 token 数，估算输出 token
      if (outputTokens === 0) {
        outputTokens = Math.ceil(fullContent.length / 4);
      }

      const result = {
        id: `chatcmpl-${Date.now()}`,
        object: 'chat.completion',
        created: Date.now(),
        choices: [{
          index: 0,
          message: {
            role: 'assistant',
            content: fullContent,
          },
          finishReason: 'stop',
        }],
        usage: {
          totalTokens: inputTokens + outputTokens,
          promptTokens: inputTokens,
          completionTokens: outputTokens,
        },
      };
      
      // 记录日志
      const latency = Date.now() - startTime;
      logAiCall({
        modelId,
        modelName: modelId,
        inputTokens,
        outputTokens,
        latency,
        success: true,
        requestType: 'chat',
        streaming: false,
        agentId,
        conversationId,
        userId,
      }).catch(console.error);

      return Response.json(result, {
        headers: {
          'X-RateLimit-Remaining': rateLimitResult.remaining?.toString() || '0',
          'X-RateLimit-Reset': rateLimitResult.resetTime?.toString() || '0',
        },
      });
    }
  } catch (error: any) {
    console.error('Chat API error:', error);
    success = false;
    errorMessage = error.message;
    
    // 记录失败日志
    const latency = Date.now() - startTime;
    logAiCall({
      modelId,
      modelName: modelId,
      inputTokens,
      outputTokens: 0,
      latency,
      success: false,
      errorMessage,
      requestType: 'chat',
    }).catch(console.error);

    if (error instanceof ApiError) {
      return createErrorResponse(error);
    }

    return createErrorResponse(
      new ApiError(
        500,
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to process chat request',
        process.env.NODE_ENV === 'development' ? error.stack : undefined
      )
    );
  }
}

/**
 * GET /api/ai/chat
 *
 * 获取聊天 API 信息
 */
export async function GET() {
  return Response.json({
    name: 'AI Chat API',
    version: '1.0.0',
    description: 'AI 聊天对话接口，支持多轮对话和流式输出',
    endpoints: {
      POST: {
        path: '/api/ai/chat',
        description: '发送聊天请求',
        parameters: {
          messages: {
            type: 'array',
            required: true,
            description: '对话消息数组',
            items: {
              role: 'user | assistant | system',
              content: 'string',
            },
          },
          temperature: {
            type: 'number',
            required: false,
            default: 0.7,
            description: '温度参数，控制输出的随机性',
          },
          stream: {
            type: 'boolean',
            required: false,
            default: false,
            description: '是否使用流式输出',
          },
        },
      },
    },
    authentication: {
      type: 'Bearer Token',
      description: '在 Authorization header 中提供 API Key',
    },
    rateLimit: {
      window: '1 minute',
      maxRequests: 100,
    },
  });
}
