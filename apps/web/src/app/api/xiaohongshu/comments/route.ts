import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import {
  checkLoginStatus,
  fetchCommentNotifications,
  replyToComment,
  likeComment,
  getLoginQRCode,
} from '@/lib/rpa/xiaohongshu';

/**
 * POST /api/xiaohongshu/comments
 * 
 * 小红书评论相关操作
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, noteId, commentId, replyContent, maxComments, tab } = body;

    switch (action) {
      case 'checkLogin': {
        const status = await checkLoginStatus('xiaohongshu');
        return NextResponse.json({
          success: true,
          data: status,
        });
      }

      case 'getQRCode': {
        const result = await getLoginQRCode('xiaohongshu');
        return NextResponse.json(result);
      }

      case 'fetchComments': {
        const result = await fetchCommentNotifications(
          'xiaohongshu',
          maxComments || 50,
          tab || 'comment'
        );
        return NextResponse.json({
          success: result.success,
          data: {
            comments: result.comments || [],
            hasMore: result.hasMore,
            screenshot: result.screenshot,
          },
          error: result.error,
        });
      }

      case 'replyComment': {
        if (!noteId || !commentId || !replyContent) {
          return NextResponse.json({
            success: false,
            error: 'noteId, commentId and replyContent are required',
          }, { status: 400 });
        }

        const result = await replyToComment(
          noteId,
          commentId,
          replyContent,
          'xiaohongshu'
        );
        return NextResponse.json(result);
      }

      case 'likeComment': {
        if (!noteId || !commentId) {
          return NextResponse.json({
            success: false,
            error: 'noteId and commentId are required',
          }, { status: 400 });
        }

        const result = await likeComment(
          noteId,
          commentId,
          'xiaohongshu'
        );
        return NextResponse.json(result);
      }

      default:
        return NextResponse.json({
          success: false,
          error: 'Invalid action. Supported: checkLogin, getQRCode, fetchComments, replyComment, likeComment',
        }, { status: 400 });
    }
  } catch (error: any) {
    console.error('Xiaohongshu comments API error:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Internal server error',
    }, { status: 500 });
  }
}

/**
 * GET /api/xiaohongshu/comments
 * 
 * 获取API信息
 */
export async function GET() {
  return NextResponse.json({
    name: 'Xiaohongshu Comments API',
    version: '1.0.0',
    description: '小红书评论通知获取与回复接口',
    endpoints: {
      POST: {
        path: '/api/xiaohongshu/comments',
        description: '执行评论相关操作',
        actions: {
          checkLogin: {
            description: '检查登录状态',
          },
          getQRCode: {
            description: '获取登录二维码',
          },
          fetchComments: {
            description: '获取评论通知列表',
            parameters: {
              maxComments: 'number? - 最大评论数，默认50',
              tab: 'string? - comment/like/follow，默认comment',
            },
          },
          replyComment: {
            description: '回复评论',
            parameters: {
              noteId: 'string - 笔记ID（必填）',
              commentId: 'string - 评论ID（必填）',
              replyContent: 'string - 回复内容（必填）',
            },
          },
          likeComment: {
            description: '点赞评论',
            parameters: {
              noteId: 'string - 笔记ID（必填）',
              commentId: 'string - 评论ID（必填）',
            },
          },
        },
      },
    },
    note: '使用RPA自动化技术，需要先登录小红书账号',
  });
}
