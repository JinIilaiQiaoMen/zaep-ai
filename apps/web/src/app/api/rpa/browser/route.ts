/**
 * RPA 浏览器自动化 API
 * 
 * 提供浏览器自动化的核心功能：
 * - 检查登录状态
 * - 获取登录二维码
 * - 发布内容
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import {
  checkLoginStatus,
  publishToXiaohongshu,
  getLoginQRCode,
  saveLoginCookies,
  clearLoginStatus,
  PublishContent,
} from '@/lib/rpa/xiaohongshu';
import { closeBrowser } from '@/lib/rpa/browser';

/**
 * GET: 检查登录状态或获取二维码
 * 
 * Query params:
 * - action: 'status' | 'qrcode' | 'close'
 * - platform: 平台名称，默认 'xiaohongshu'
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action') || 'status';
    const platform = searchParams.get('platform') || 'xiaohongshu';
    
    switch (action) {
      case 'status': {
        const status = await checkLoginStatus(platform);
        return NextResponse.json({
          success: true,
          status,
        });
      }
      
      case 'qrcode': {
        const result = await getLoginQRCode(platform);
        return NextResponse.json(result);
      }
      
      case 'close': {
        await closeBrowser();
        return NextResponse.json({
          success: true,
          message: '浏览器已关闭',
        });
      }
      
      case 'clear': {
        await clearLoginStatus(platform);
        return NextResponse.json({
          success: true,
          message: '登录状态已清除',
        });
      }
      
      default:
        return NextResponse.json({
          success: false,
          error: '未知操作',
        }, { status: 400 });
    }
  } catch (error) {
    console.error('[RPA API] GET error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '操作失败',
    }, { status: 500 });
  }
}

/**
 * POST: 发布内容或保存登录信息
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, platform = 'xiaohongshu' } = body;
    
    switch (action) {
      case 'publish': {
        const { content } = body as { content: PublishContent };
        
        if (!content?.text) {
          return NextResponse.json({
            success: false,
            error: '请提供发布内容',
          }, { status: 400 });
        }
        
        const result = await publishToXiaohongshu(content, platform);
        return NextResponse.json(result);
      }
      
      case 'saveCookies': {
        const { cookies } = body;
        
        if (!cookies || !Array.isArray(cookies)) {
          return NextResponse.json({
            success: false,
            error: '请提供有效的 cookies',
          }, { status: 400 });
        }
        
        await saveLoginCookies(cookies, platform);
        return NextResponse.json({
          success: true,
          message: 'Cookies 保存成功',
        });
      }
      
      default:
        return NextResponse.json({
          success: false,
          error: '未知操作',
        }, { status: 400 });
    }
  } catch (error) {
    console.error('[RPA API] POST error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '操作失败',
    }, { status: 500 });
  }
}

/**
 * DELETE: 清除登录状态
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = searchParams.get('platform') || 'xiaohongshu';
    
    await clearLoginStatus(platform);
    
    return NextResponse.json({
      success: true,
      message: '登录状态已清除',
    });
  } catch (error) {
    console.error('[RPA API] DELETE error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : '操作失败',
    }, { status: 500 });
  }
}
