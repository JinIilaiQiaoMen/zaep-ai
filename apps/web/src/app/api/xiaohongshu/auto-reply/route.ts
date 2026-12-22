import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { getFirstPlatformAccount, updateAccountLastUsed, updateAccountLastSync, PlatformAccount } from '@/lib/account-service';
import {
  XiaohongshuAutomation,
  fetchXHSComments,
  replyXHSComment,
  likeXHSComment,
  CommentNotification,
} from '@/lib/xiaohongshu-automation';
import { LLMClient } from '@/lib/llm-client';
import { getActiveLLMConfig } from '@/lib/model-registry';

/**
 * 将cookie转换为字符串格式
 */
function cookieToString(cookie: string | Array<{name: string; value: string; domain?: string; path?: string}> | null | undefined): string {
  if (!cookie) return '';
  if (typeof cookie === 'string') return cookie;
  // 如果是数组格式，转换为字符串
  return cookie.map(c => `${c.name}=${c.value}`).join('; ');
}

/**
 * POST /api/xiaohongshu/auto-reply
 * 
 * 小红书自动回复API（使用Playwright浏览器自动化）
 * 
 * 支持的操作：
 * - fetchComments: 获取评论通知列表
 * - replyComment: 回复评论
 * - likeComment: 点赞评论
 * - likeNote: 点赞笔记
 * - autoReply: 自动回复所有未回复的评论
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, noteId, commentId, content, autoReplyContent, accountId } = body;

    // 获取账号信息
    const account = await getFirstPlatformAccount('xiaohongshu');
    if (!account) {
      return NextResponse.json({
        success: false,
        error: '请先在支撑系统 > 账号管理中添加小红书账号',
        needAccount: true,
      }, { status: 401 });
    }

    const rawCookie = account.cookies || account.cookiesJson;
    const cookieString = cookieToString(rawCookie);
    if (!cookieString) {
      return NextResponse.json({
        success: false,
        error: '账号未配置Cookie',
      }, { status: 400 });
    }

    // 更新最后使用时间
    await updateAccountLastUsed(account.id);

    switch (action) {
      case 'fetchComments': {
        const comments = await fetchXHSComments(cookieString);
        
        await updateAccountLastSync(account.id);
        
        return NextResponse.json({
          success: true,
          comments,
          count: comments.length,
          accountName: account.accountName,
          hasNoteId: comments.some(c => c.noteId),
          hasCommentId: comments.some(c => c.commentId),
        });
      }

      case 'replyComment': {
        if (!content) {
          return NextResponse.json({
            success: false,
            error: '缺少回复内容参数',
          }, { status: 400 });
        }

        if (!noteId) {
          const automation = new XiaohongshuAutomation(cookieString);
          try {
            await automation.init();
            const result = await automation.replyFromNotification(content, body.userName, body.commentContent);
            return NextResponse.json(result);
          } finally {
            await automation.close();
          }
        }

// // console.log(`[XHS Auto] 回复评论: ${noteId}`);
        const result = await replyXHSComment(cookieString, noteId, commentId || '', content);
        
        return NextResponse.json(result);
      }

      case 'likeComment': {
        if (!noteId) {
          return NextResponse.json({
            success: false,
            error: '缺少noteId参数',
          }, { status: 400 });
        }

// // console.log(`[XHS Auto] 点赞评论: ${noteId}`);
        const result = await likeXHSComment(cookieString, noteId, commentId || '');
        
        return NextResponse.json(result);
      }

      case 'likeNote': {
        if (!noteId) {
          return NextResponse.json({
            success: false,
            error: '缺少noteId参数',
          }, { status: 400 });
        }

// // console.log(`[XHS Auto] 点赞笔记: ${noteId}`);
        const automation = new XiaohongshuAutomation(cookieString);
        try {
          await automation.init();
          const result = await automation.likeNote(noteId);
          return NextResponse.json(result);
        } finally {
          await automation.close();
        }
      }

      case 'generateReply': {
        const { comment, useAI, personality, customInstructions } = body;
        
        if (!comment) {
          return NextResponse.json({
            success: false,
            error: '缺少评论信息',
          }, { status: 400 });
        }

        if (useAI !== false) {
          try {
            const llmConfig = getActiveLLMConfig();
            const llmClient = new LLMClient(llmConfig);
            
            const fakeNotification: CommentNotification = {
              id: comment.id || 'temp',
              commentId: comment.commentId || '',
              noteId: comment.noteId || '',
              noteTitle: comment.noteTitle || '',
              commentContent: comment.commentContent || '',
              userName: comment.userName || '用户',
              userId: comment.userId || '',
              isRead: false,
              isReplied: false,
              commentTime: new Date().toISOString(),
            };
            
            const reply = await generateAIReply(llmClient, fakeNotification, personality || 'friendly', customInstructions || '');
            
            return NextResponse.json({
              success: true,
              reply,
              aiGenerated: true,
            });
          } catch (aiError) {
            console.warn('[XHS Auto] AI生成回复失败，使用模板回复:', aiError);
            const fakeNotification: CommentNotification = {
              id: comment.id || 'temp',
              commentId: comment.commentId || '',
              noteId: comment.noteId || '',
              noteTitle: comment.noteTitle || '',
              commentContent: comment.commentContent || '',
              userName: comment.userName || '用户',
              userId: comment.userId || '',
              isRead: false,
              isReplied: false,
              commentTime: new Date().toISOString(),
            };
            const reply = generateAutoReply(fakeNotification, autoReplyContent);
            
            return NextResponse.json({
              success: true,
              reply,
              aiGenerated: false,
              warning: 'AI生成失败，使用模板回复',
            });
          }
        } else {
          const fakeNotification: CommentNotification = {
            id: comment.id || 'temp',
            userId: comment.userId || '',
            commentId: comment.commentId || '',
            noteId: comment.noteId || '',
            noteTitle: comment.noteTitle || '',
            commentContent: comment.commentContent || '',
            userName: comment.userName || '用户',
            isRead: false,
            isReplied: false,
            commentTime: new Date().toISOString(),
          };
          const reply = generateAutoReply(fakeNotification, autoReplyContent);
          
          return NextResponse.json({
            success: true,
            reply,
            aiGenerated: false,
          });
        }
      }

      case 'autoReply': {
        const automation = new XiaohongshuAutomation(cookieString);
        try {
          await automation.init();
          
          const isLoggedIn = await automation.checkLogin();
          if (!isLoggedIn) {
            return NextResponse.json({
              success: false,
              error: 'Cookie无效或已过期，请重新配置账号',
            });
          }

          const comments = await automation.fetchCommentNotifications();
          const results: any[] = [];
          const useAI = body.useAI !== false;
          const personality = body.personality || 'friendly';
          const customInstructions = body.customInstructions || '';

          let llmClient: LLMClient | null = null;
          if (useAI) {
            try {
              const llmConfig = getActiveLLMConfig();
              llmClient = new LLMClient(llmConfig);
            } catch (e) {
              console.warn('[XHS Auto] LLM初始化失败，使用模板回复:', e);
            }
          }

          for (const comment of comments) {
            if (!comment.isReplied) {
              let replyContent: string;
              
              if (useAI && llmClient) {
                try {
                  replyContent = await generateAIReply(llmClient, comment, personality, customInstructions);
                } catch (aiError) {
                  console.warn('[XHS Auto] AI生成回复失败，使用模板回复:', aiError);
                  replyContent = generateAutoReply(comment, autoReplyContent);
                }
              } else {
                replyContent = generateAutoReply(comment, autoReplyContent);
              }
              
              let result: any;
              if (comment.noteId) {
                result = await automation.replyToComment(
                  comment.noteId,
                  comment.commentId,
                  replyContent
                );
              } else {
                result = await automation.replyFromNotification(replyContent);
              }
              results.push({
                commentId: comment.id,
                userName: comment.userName,
                commentContent: comment.commentContent,
                replyContent,
                aiGenerated: useAI && !!llmClient,
                success: result.success,
                message: result.message,
              });

              await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 1000));
            }
          }

          await updateAccountLastSync(account.id);

          return NextResponse.json({
            success: true,
            message: `已处理 ${results.length} 条评论`,
            totalComments: comments.length,
            repliedCount: results.length,
            aiGenerated: useAI && !!llmClient,
            results,
          });
        } finally {
          await automation.close();
        }
      }

      default:
        return NextResponse.json({
          success: false,
          error: '无效的操作',
          supportedActions: ['fetchComments', 'replyComment', 'likeComment', 'likeNote', 'autoReply'],
        }, { status: 400 });
    }
  } catch (error: any) {
    console.error('[XHS Auto] API错误:', error);
    return NextResponse.json({
      success: false,
      error: error.message || '服务器内部错误',
    }, { status: 500 });
  }
}

/**
 * GET /api/xiaohongshu/auto-reply
 * 返回API使用说明
 */
export async function GET() {
  return NextResponse.json({
    name: '小红书自动回复API',
    version: '2.0.0',
    description: '使用Playwright浏览器自动化实现小红书评论全自动管理',
    note: '请先在支撑系统 > 账号管理中添加小红书账号并配置Cookie',
    actions: {
      fetchComments: {
        description: '获取评论通知列表',
        parameters: {},
        returns: { comments: '评论数组', count: '数量' },
      },
      replyComment: {
        description: '回复评论',
        parameters: { noteId: '笔记ID', commentId: '评论ID', content: '回复内容' },
      },
      likeComment: {
        description: '点赞评论',
        parameters: { noteId: '笔记ID', commentId: '评论ID' },
      },
      likeNote: {
        description: '点赞笔记',
        parameters: { noteId: '笔记ID' },
      },
      autoReply: {
        description: '自动回复所有未回复的评论',
        parameters: { autoReplyContent: '自定义回复模板（可选）' },
      },
    },
    features: [
      '✅ 全自动读取评论通知',
      '✅ 全自动回复评论',
      '✅ 全自动点赞评论和笔记',
      '✅ 支持AI智能回复',
      '✅ 与账号管理系统集成',
    ],
  });
}

/**
 * 生成自动回复内容
 */
function generateAutoReply(comment: CommentNotification, template?: string): string {
  if (template) {
    return template
      .replace('{userName}', comment.userName || '亲')
      .replace('{content}', comment.commentContent.substring(0, 50));
  }

  const replies = [
    `感谢您的关注和支持！如果您有任何问题，欢迎随时私信我～`,
    `谢谢您的评论！我们会持续为您带来更多优质内容✨`,
    `感谢亲的认可！您的支持是我们最大的动力💕`,
    `谢谢关注！有任何问题都可以私信我哦～`,
    `感谢您的评论！我们会继续努力的💪`,
  ];

  return replies[Math.floor(Math.random() * replies.length)];
}

/**
 * 使用AI生成智能回复
 */
async function generateAIReply(
  llmClient: LLMClient,
  comment: CommentNotification,
  personality: string = 'friendly',
  customInstructions: string = ''
): Promise<string> {
  const personalityPrompts: Record<string, string> = {
    friendly: '亲切友好，像朋友一样聊天，使用表情符号',
    professional: '专业正式，提供有价值的信息和建议',
    humorous: '幽默风趣，轻松活泼',
    warm: '温暖贴心，关心用户感受',
    concise: '简洁明了，直击要点',
  };

  const systemPrompt = `你是小红书账号的智能客服助手，负责回复用户的评论。

回复要求：
1. 风格：${personalityPrompts[personality] || personalityPrompts.friendly}
2. 字数：控制在30-80字之间
3. 语言：自然流畅的中文，符合小红书社区氛围
4. 禁止：不要提及你是AI，不要暴露助手身份
5. 目的：增强用户互动，提升用户体验，引导进一步交流

${customInstructions ? `额外要求：${customInstructions}` : ''}

请根据用户评论内容，生成一条自然、合适的回复。`;

  const userPrompt = `笔记标题：${comment.noteTitle || '未知'}
用户名：${comment.userName || '用户'}
用户评论：${comment.commentContent}

请生成一条回复：`;

  const response = await llmClient.chat([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);

  let reply = response.content.trim();
  
  reply = reply.replace(/^["'「」""']|["'「」""']$/g, '');
  
  if (reply.length > 100) {
    reply = reply.substring(0, 97) + '...';
  }
  
  if (!reply) {
    throw new Error('AI生成的回复为空');
  }
  
  return reply;
}
