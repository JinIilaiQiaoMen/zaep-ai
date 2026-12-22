import { parseBody } from "@/lib/api-utils";
import { NextRequest } from 'next/server';
import {
  checkLoginStatus,
  fetchXiaohongshuMessages,
  fetchConversationMessages,
  sendXiaohongshuMessage,
  getLoginQRCode,
} from '@/lib/rpa/xiaohongshu';

/**
 * POST /api/messages/xiaohongshu/fetch
 * 
 * 获取小红书私信消息
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, userId, message, maxConversations, maxMessages } = body;

    switch (action) {
      case 'checkLogin': {
        const status = await checkLoginStatus('xiaohongshu');
        return Response.json({
          success: true,
          data: status,
        });
      }

      case 'getQRCode': {
        const result = await getLoginQRCode('xiaohongshu');
        return Response.json(result);
      }

      case 'fetchConversations': {
        const result = await fetchXiaohongshuMessages(
          'xiaohongshu',
          maxConversations || 20
        );
        return Response.json({
          success: result.success,
          data: {
            conversations: result.conversations || [],
            screenshot: result.screenshot,
          },
          error: result.error,
        });
      }

      case 'fetchMessages': {
        if (!userId) {
          return Response.json({
            success: false,
            error: 'userId is required',
          }, { status: 400 });
        }

        const result = await fetchConversationMessages(
          userId,
          'xiaohongshu',
          maxMessages || 50
        );
        return Response.json({
          success: result.success,
          data: {
            messages: result.messages || [],
            screenshot: result.screenshot,
          },
          error: result.error,
        });
      }

      case 'sendMessage': {
        if (!userId || !message) {
          return Response.json({
            success: false,
            error: 'userId and message are required',
          }, { status: 400 });
        }

        const result = await sendXiaohongshuMessage(
          userId,
          message,
          'xiaohongshu'
        );
        return Response.json(result);
      }

      default:
        return Response.json({
          success: false,
          error: 'Invalid action. Supported: checkLogin, getQRCode, fetchConversations, fetchMessages, sendMessage',
        }, { status: 400 });
    }
  } catch (error: any) {
    console.error('Xiaohongshu messages API error:', error);
    return Response.json({
      success: false,
      error: error.message || 'Internal server error',
    }, { status: 500 });
  }
}

/**
 * GET /api/messages/xiaohongshu/fetch
 * 
 * 获取API信息
 */
export async function GET() {
  return Response.json({
    name: 'Xiaohongshu Messages API',
    version: '1.0.0',
    description: '小红书私信消息获取与发送接口',
    endpoints: {
      POST: {
        path: '/api/messages/xiaohongshu/fetch',
        description: '执行消息相关操作',
        actions: {
          checkLogin: {
            description: '检查登录状态',
            response: {
              isLoggedIn: 'boolean',
              username: 'string?',
              avatar: 'string?',
            },
          },
          getQRCode: {
            description: '获取登录二维码',
            response: {
              qrCodeImage: 'base64图片',
              loginUrl: '登录页面URL',
            },
          },
          fetchConversations: {
            description: '获取私信会话列表',
            parameters: {
              maxConversations: 'number? - 最大会话数，默认20',
            },
            response: {
              conversations: [
                {
                  id: '会话ID',
                  userId: '用户ID',
                  userName: '用户名称',
                  avatar: '头像URL',
                  lastMessage: '最后一条消息',
                  lastMessageTime: '时间',
                  unreadCount: '未读消息数',
                },
              ],
            },
          },
          fetchMessages: {
            description: '获取具体会话的消息内容',
            parameters: {
              userId: 'string - 用户ID（必填）',
              maxMessages: 'number? - 最大消息数，默认50',
            },
          },
          sendMessage: {
            description: '发送私信回复',
            parameters: {
              userId: 'string - 用户ID（必填）',
              message: 'string - 消息内容（必填）',
            },
          },
        },
      },
    },
    note: '使用RPA自动化技术，需要先通过 getQRCode 获取二维码扫码登录',
  });
}
