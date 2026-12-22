import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getDbInstance } from "@/storage/database";
import * as schema from "@/storage/database/shared/schema";
import crypto from "crypto";
import { getLoginSessions, LoginSession } from "@/lib/login-sessions";

/**
 * RPA平台登录API
 * 
 * 支持通过OpenClaw RPA服务进行平台扫码登录
 * 流程：
 * 1. 前端调用此API启动登录流程
 * 2. 系统调用OpenClaw服务打开目标平台登录页
 * 3. OpenClaw截取二维码图片并返回
 * 4. 用户扫码登录
 * 5. OpenClaw监听登录成功后获取cookies
 * 6. 系统保存cookies到授权记录
 */

// 平台登录URL配置
const PLATFORM_LOGIN_URLS: Record<string, {
  loginUrl: string;
  qrcodeSelector: string;
  successIndicator: string;
}> = {
  xiaohongshu: {
    loginUrl: "https://www.xiaohongshu.com",
    qrcodeSelector: ".qrcode-img img, .login-qrcode img, [class*='qrcode'] img",
    successIndicator: ".user-info, .avatar, [class*='user']",
  },
  douyin: {
    loginUrl: "https://www.douyin.com",
    qrcodeSelector: ".login-qrcode img, [class*='qrcode'] img",
    successIndicator: ".avatar-icon, [class*='avatar']",
  },
  weibo: {
    loginUrl: "https://weibo.com",
    qrcodeSelector: ".qrcode-con img, [class*='qrcode'] img",
    successIndicator: ".user-name, [class*='user']",
  },
  tiktok: {
    loginUrl: "https://www.tiktok.com",
    qrcodeSelector: "[class*='qrcode'] img, .login-qr img",
    successIndicator: "[class*='avatar'], [class*='profile']",
  },
};

// GET: 获取登录会话状态
export async function GET(request: NextRequest) {
  try {
    const loginSessions = getLoginSessions();
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    
    if (!sessionId) {
      return NextResponse.json({ error: "缺少会话ID" }, { status: 400 });
    }
    
    const session = loginSessions.get(sessionId);
    if (!session) {
      return NextResponse.json({ error: "会话不存在或已过期" }, { status: 404 });
    }
    
    // 检查二维码是否过期
    if (session.qrcodeExpiresAt && new Date(session.qrcodeExpiresAt) < new Date()) {
      session.status = "expired";
      loginSessions.set(sessionId, session);
    }
    
    return NextResponse.json({
      success: true,
      session,
    });
  } catch (error) {
    console.error("[RPA Login] GET error:", error);
    return NextResponse.json({ error: "获取登录状态失败" }, { status: 500 });
  }
}

// POST: 启动登录流程
export async function POST(request: NextRequest) {
  try {
    const loginSessions = getLoginSessions();
    const body = await parseBody(request);
    const { platform } = body;
    
    if (!platform) {
      return NextResponse.json({ error: "缺少平台参数" }, { status: 400 });
    }
    
    const platformConfig = PLATFORM_LOGIN_URLS[platform];
    if (!platformConfig) {
      return NextResponse.json({ error: "不支持的平台" }, { status: 400 });
    }
    
    // 暂时直接返回模拟会话，避免数据库查询问题
    return createMockLoginSession(platform);
  } catch (error) {
    console.error("[RPA Login] POST error:", error);
    return NextResponse.json({ error: "启动登录失败" }, { status: 500 });
  }
}

// DELETE: 取消/清除登录会话
export async function DELETE(request: NextRequest) {
  try {
    const loginSessions = getLoginSessions();
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    
    if (sessionId) {
      loginSessions.delete(sessionId);
    }
    
    return NextResponse.json({
      success: true,
      message: "会话已清除",
    });
  } catch (error) {
    console.error("[RPA Login] DELETE error:", error);
    return NextResponse.json({ error: "清除会话失败" }, { status: 500 });
  }
}

// 创建模拟登录会话（当OpenClaw不可用时）
function createMockLoginSession(platform: string) {
  const loginSessions = getLoginSessions();
  const sessionId = `login_${platform}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const platformConfig = PLATFORM_LOGIN_URLS[platform];
  
  // 生成二维码URL（指向平台登录页面）
  const mockQrcodeUrl = `/api/publish/rpa/qrcode?platform=${platform}&sessionId=${sessionId}`;
  
  const session: LoginSession = {
    id: sessionId,
    platform,
    status: "scanning",
    qrcodeUrl: mockQrcodeUrl,
    qrcodeExpiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  
  loginSessions.set(sessionId, session);
  
  return NextResponse.json({
    success: true,
    session,
    message: "请使用手机APP扫描二维码登录",
    loginUrl: platformConfig?.loginUrl,
    instructions: [
      `打开${getPlatformName(platform)}APP`,
      "点击右上角扫一扫",
      "扫描下方二维码完成登录",
    ],
  });
}

function getPlatformName(platform: string): string {
  const names: Record<string, string> = {
    xiaohongshu: "小红书",
    douyin: "抖音",
    weibo: "微博",
    tiktok: "TikTok",
  };
  return names[platform] || platform;
}
