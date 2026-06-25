import { NextRequest, NextResponse } from 'next/server';
import { getFirstPlatformAccount, updateAccountLastUsed, updateAccountLastSync, PlatformAccount } from '@/lib/account-service';
import {
  XiaohongshuAutomation,
  fetchXHSComments,
  replyXHSComment,
  likeXHSComment,
  CommentNotification,
} from '@/lib/xiaohongshu-automation';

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
    const body = await request.json();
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
// // console.log('[XHS Auto] 开始获取评论通知...');
        const comments = await fetchXHSComments(cookieString);
        
        // 更新同步时间
        await updateAccountLastSync(account.id);
        
        return NextResponse.json({
          success: true,
          comments,
          count: comments.length,
          accountName: account.accountName,
        });
      }

      case 'replyComment': {
        if (!noteId || !content) {
          return NextResponse.json({
            success: false,
            error: '缺少noteId或content参数',
          }, { status: 400 });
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

      case 'autoReply': {
        // 自动回复所有未回复的评论
// // console.log('[XHS Auto] 开始自动回复所有评论...');
        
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

          for (const comment of comments) {
            if (!comment.isReplied) {
              // 使用AI或模板生成回复
              const replyContent = generateAutoReply(comment, autoReplyContent);
              const result = await automation.replyToComment(
                comment.noteId,
                comment.commentId,
                replyContent
              );
              results.push({
                commentId: comment.id,
                success: result.success,
                message: result.message,
              });

              // 添加延迟避免被封
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }

          await updateAccountLastSync(account.id);

          return NextResponse.json({
            success: true,
            message: `已处理 ${results.length} 条评论`,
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
    // 替换模板中的变量
    return template
      .replace('{userName}', comment.userName || '亲')
      .replace('{content}', comment.commentContent.substring(0, 50));
  }

  // 默认智能回复
  const replies = [
    `感谢您的关注和支持！如果您有任何问题，欢迎随时私信我～`,
    `谢谢您的评论！我们会持续为您带来更多优质内容✨`,
    `感谢亲的认可！您的支持是我们最大的动力💕`,
    `谢谢关注！有任何问题都可以私信我哦～`,
    `感谢您的评论！我们会继续努力的💪`,
  ];

  return replies[Math.floor(Math.random() * replies.length)];
}
