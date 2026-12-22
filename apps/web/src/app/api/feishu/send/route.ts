import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';

/**
 * 飞书消息发送API
 * 支持发送消息到飞书群聊或私聊
 */

// 飞书开放平台API地址
const FEISHU_API = 'https://open.feishu.cn/open-apis';

// 获取tenant_access_token
async function getTenantAccessToken(appId: string, appSecret: string): Promise<string> {
  const response = await fetch(`${FEISHU_API}/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      app_id: appId,
      app_secret: appSecret,
    }),
  });

  const data = await response.json();
  
  if (data.code !== 0) {
    throw new Error(`获取token失败: ${data.msg}`);
  }

  return data.tenant_access_token;
}

// 发送文本消息
async function sendTextMessage(
  accessToken: string,
  receiveId: string,
  receiveIdType: string,
  content: string
): Promise<any> {
  const response = await fetch(`${FEISHU_API}/im/v1/messages?receive_id_type=${receiveIdType}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      receive_id: receiveId,
      msg_type: 'text',
      content: JSON.stringify({
        text: content,
      }),
    }),
  });

  return await response.json();
}

// 发送富文本消息（Markdown）
async function sendMarkdownMessage(
  accessToken: string,
  receiveId: string,
  receiveIdType: string,
  content: string,
  title?: string
): Promise<any> {
  const response = await fetch(`${FEISHU_API}/im/v1/messages?receive_id_type=${receiveIdType}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      receive_id: receiveId,
      msg_type: 'post',
      content: JSON.stringify({
        zh_cn: {
          title: title || '消息通知',
          content: [
            [
              {
                tag: 'text',
                text: content,
              },
            ],
          ],
        },
      }),
    }),
  });

  return await response.json();
}

// 发送卡片消息
async function sendCardMessage(
  accessToken: string,
  receiveId: string,
  receiveIdType: string,
  card: any
): Promise<any> {
  const response = await fetch(`${FEISHU_API}/im/v1/messages?receive_id_type=${receiveIdType}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      receive_id: receiveId,
      msg_type: 'interactive',
      content: JSON.stringify(card),
    }),
  });

  return await response.json();
}

// Webhook发送消息（机器人）
async function sendWebhookMessage(webhookUrl: string, content: string, msgType: string = 'text'): Promise<any> {
  let body: any;
  
  if (msgType === 'text') {
    body = {
      msg_type: 'text',
      content: {
        text: content,
      },
    };
  } else if (msgType === 'post') {
    body = {
      msg_type: 'post',
      content: {
        post: {
          zh_cn: {
            title: '消息通知',
            content: [[{ tag: 'text', text: content }]],
          },
        },
      },
    };
  } else if (msgType === 'interactive') {
    body = {
      msg_type: 'interactive',
      card: {
        elements: [
          {
            tag: 'div',
            text: {
              content: content,
              tag: 'plain_text',
            },
          },
        ],
      },
    };
  }

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  return await response.json();
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      // 消息内容
      content,
      title,
      msgType = 'text', // text, markdown, card
      
      // 发送方式
      sendType, // 'api' | 'webhook'
      
      // API方式需要的参数
      appId,
      appSecret,
      receiveId, // 接收者ID（用户ID、群ID等）
      receiveIdType = 'chat_id', // chat_id, user_id, union_id, email
      
      // Webhook方式需要的参数
      webhookUrl,
    } = body;

    // 参数校验
    if (!content) {
      return NextResponse.json(
        { success: false, error: '消息内容不能为空' },
        { status: 400 }
      );
    }

    let result: any;

    if (sendType === 'webhook') {
      // 使用Webhook发送
      if (!webhookUrl) {
        return NextResponse.json(
          { success: false, error: 'Webhook URL不能为空' },
          { status: 400 }
        );
      }

      result = await sendWebhookMessage(webhookUrl, content, msgType);
    } else {
      // 使用API发送
      if (!appId || !appSecret || !receiveId) {
        return NextResponse.json(
          { success: false, error: 'AppId、AppSecret和ReceiveId不能为空' },
          { status: 400 }
        );
      }

      // 获取access token
      const accessToken = await getTenantAccessToken(appId, appSecret);

      // 根据消息类型发送
      switch (msgType) {
        case 'text':
          result = await sendTextMessage(accessToken, receiveId, receiveIdType, content);
          break;
        case 'markdown':
        case 'post':
          result = await sendMarkdownMessage(accessToken, receiveId, receiveIdType, content, title);
          break;
        case 'card':
          result = await sendCardMessage(accessToken, receiveId, receiveIdType, JSON.parse(content));
          break;
        default:
          result = await sendTextMessage(accessToken, receiveId, receiveIdType, content);
      }
    }

    if (result.code !== 0 && result.StatusCode !== 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: result.msg || '发送失败',
          detail: result 
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        messageId: result.data?.message_id || 'sent',
        result,
      },
    });

  } catch (error: any) {
    console.error('[Feishu Send API] Error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '发送消息失败',
      },
      { status: 500 }
    );
  }
}
