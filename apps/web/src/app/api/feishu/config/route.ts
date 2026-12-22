import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';

/**
 * 飞书配置管理API
 * 用于保存和管理飞书应用配置
 */

// 内存存储（生产环境应使用数据库）
const feishuConfigs: Record<string, {
  id: string;
  name: string;
  appId: string;
  appSecret: string;
  webhookUrl?: string;
  defaultReceiveId?: string;
  defaultReceiveIdType?: string;
  sendType: 'api' | 'webhook';
  createdAt: string;
  updatedAt: string;
}> = {};

// GET: 获取所有配置
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const configId = searchParams.get('id');

  if (configId) {
    const config = feishuConfigs[configId];
    if (!config) {
      return NextResponse.json(
        { success: false, error: '配置不存在' },
        { status: 404 }
      );
    }
    
    // 不返回敏感信息
    const { appSecret: _, ...safeConfig } = config;
    return NextResponse.json({
      success: true,
      data: {
        ...safeConfig,
        appSecret: '******', // 隐藏密钥
      },
    });
  }

  // 返回所有配置（隐藏密钥）
  const safeConfigs = Object.entries(feishuConfigs).reduce((acc, [id, config]) => {
    const { appSecret: _, ...safeConfig } = config;
    acc[id] = {
      ...safeConfig,
      appSecret: '******',
    };
    return acc;
  }, {} as Record<string, any>);

  return NextResponse.json({
    success: true,
    data: safeConfigs,
  });
}

// POST: 创建或更新配置
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      id,
      name,
      appId,
      appSecret,
      webhookUrl,
      defaultReceiveId,
      defaultReceiveIdType = 'chat_id',
      sendType = 'webhook',
    } = body;

    // 根据发送方式进行不同的验证
    if (!name) {
      return NextResponse.json(
        { success: false, error: '配置名称不能为空' },
        { status: 400 }
      );
    }

    if (sendType === 'api' && !appId) {
      return NextResponse.json(
        { success: false, error: 'API方式需要提供AppId' },
        { status: 400 }
      );
    }

    if (sendType === 'webhook' && !webhookUrl) {
      return NextResponse.json(
        { success: false, error: 'Webhook方式需要提供Webhook URL' },
        { status: 400 }
      );
    }

    const configId = id || `feishu_${Date.now()}`;
    const now = new Date().toISOString();

    // 如果是更新且没有提供新密钥，保留原密钥
    let finalSecret = appSecret;
    if (id && appSecret === '******' && feishuConfigs[id]) {
      finalSecret = feishuConfigs[id].appSecret;
    }

    feishuConfigs[configId] = {
      id: configId,
      name,
      appId: appId || '',
      appSecret: finalSecret || '',
      webhookUrl,
      defaultReceiveId,
      defaultReceiveIdType,
      sendType,
      createdAt: feishuConfigs[configId]?.createdAt || now,
      updatedAt: now,
    };

    // 返回时隐藏密钥
    const { appSecret: _, ...safeConfig } = feishuConfigs[configId];

    return NextResponse.json({
      success: true,
      data: {
        ...safeConfig,
        appSecret: '******',
      },
    });
  } catch (error: any) {
    console.error('[Feishu Config API] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || '保存配置失败' },
      { status: 500 }
    );
  }
}

// DELETE: 删除配置
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const configId = searchParams.get('id');

  if (!configId) {
    return NextResponse.json(
      { success: false, error: '配置ID不能为空' },
      { status: 400 }
    );
  }

  if (!feishuConfigs[configId]) {
    return NextResponse.json(
      { success: false, error: '配置不存在' },
      { status: 404 }
    );
  }

  delete feishuConfigs[configId];

  return NextResponse.json({
    success: true,
    message: '配置已删除',
  });
}
