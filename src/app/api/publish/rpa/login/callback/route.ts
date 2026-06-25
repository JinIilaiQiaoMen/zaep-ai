import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getLoginSessions } from "@/lib/login-sessions";

/**
 * RPA登录回调API
 * 
 * OpenClaw在用户扫码登录成功后会调用此API
 * 传递用户的cookies和账号信息
 */

const AUTH_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_authorizations.json");

interface PlatformAuthorization {
  id: string;
  platform: string;
  platformName: string;
  accountName: string;
  accountId: string;
  avatar?: string;
  authMethod: string;
  accessToken?: string;
  refreshToken?: string;
  platformData?: Record<string, any>;
  status: "active" | "expired" | "error";
  publishCount: number;
  successCount: number;
  failCount: number;
  createdAt: string;
  updatedAt: string;
}

const PLATFORM_NAMES: Record<string, string> = {
  xiaohongshu: "小红书",
  douyin: "抖音",
  weibo: "微博",
  tiktok: "TikTok",
  wechat: "微信公众号",
  amazon: "亚马逊",
};

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(AUTH_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 读取授权列表
function readAuthorizations(): PlatformAuthorization[] {
  try {
    ensureDataDir();
    if (fs.existsSync(AUTH_FILE)) {
      const data = fs.readFileSync(AUTH_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Login Callback] Read error:", error);
  }
  return [];
}

// 保存授权列表
function saveAuthorizations(auths: PlatformAuthorization[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(AUTH_FILE, JSON.stringify(auths, null, 2));
  } catch (error) {
    console.error("[Login Callback] Save error:", error);
  }
}

// POST: OpenClaw回调，通知登录成功
export async function POST(request: NextRequest) {
  try {
    const loginSessions = getLoginSessions();
    const body = await request.json();
    const { 
      sessionId, 
      success, 
      cookies, 
      accountInfo,
      error 
    } = body;
    
// // console.log("[Login Callback] Received:", { sessionId, success });
    
    if (!sessionId) {
      return NextResponse.json({ error: "缺少会话ID" }, { status: 400 });
    }
    
    const session = loginSessions.get(sessionId);
    if (!session) {
      return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    }
    
    if (!success) {
      // 更新会话状态为失败
      session.status = "failed";
      session.updatedAt = new Date().toISOString();
      loginSessions.set(sessionId, session);
      
      return NextResponse.json({
        success: false,
        message: error || "登录失败",
      });
    }
    
    // 登录成功
    session.status = "success";
    session.updatedAt = new Date().toISOString();
    loginSessions.set(sessionId, session);
    
    // 保存授权信息
    const auths = readAuthorizations();
    
    const newAuth: PlatformAuthorization = {
      id: `auth_${Date.now()}`,
      platform: session.platform,
      platformName: PLATFORM_NAMES[session.platform] || session.platform,
      accountName: accountInfo?.name || accountInfo?.nickname || `用户${Date.now()}`,
      accountId: accountInfo?.id || accountInfo?.userId || `user_${Date.now()}`,
      avatar: accountInfo?.avatar,
      authMethod: "qrcode",
      accessToken: cookies ? Buffer.from(JSON.stringify(cookies)).toString("base64") : undefined,
      platformData: {
        cookies,
        loginTime: new Date().toISOString(),
        sessionId,
        ...accountInfo,
      },
      status: "active",
      publishCount: 0,
      successCount: 0,
      failCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    // 检查是否已存在相同账号
    const existingIndex = auths.findIndex(a => 
      a.platform === session.platform && a.accountId === newAuth.accountId
    );
    
    if (existingIndex >= 0) {
      // 更新现有授权
      auths[existingIndex] = {
        ...auths[existingIndex],
        ...newAuth,
        id: auths[existingIndex].id,
        publishCount: auths[existingIndex].publishCount,
        successCount: auths[existingIndex].successCount,
        failCount: auths[existingIndex].failCount,
        createdAt: auths[existingIndex].createdAt,
      };
    } else {
      // 添加新授权
      auths.unshift(newAuth);
    }
    
    saveAuthorizations(auths);
    
// // console.log("[Login Callback] Authorization saved:", newAuth.accountName);
    
    return NextResponse.json({
      success: true,
      message: "登录成功，授权已保存",
      authorization: {
        id: newAuth.id,
        platform: newAuth.platform,
        platformName: newAuth.platformName,
        accountName: newAuth.accountName,
        accountId: newAuth.accountId,
        avatar: newAuth.avatar,
        status: newAuth.status,
      },
    });
  } catch (error) {
    console.error("[Login Callback] POST error:", error);
    return NextResponse.json({ error: "处理回调失败" }, { status: 500 });
  }
}

// GET: 轮询登录状态（前端使用）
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
      return NextResponse.json({ error: "会话不存在" }, { status: 404 });
    }
    
    // 如果登录成功，返回授权信息
    if (session.status === "success") {
      const auths = readAuthorizations();
      const auth = auths.find(a => a.platform === session.platform && a.status === "active");
      
      return NextResponse.json({
        success: true,
        session,
        authorization: auth ? {
          id: auth.id,
          platform: auth.platform,
          platformName: auth.platformName,
          accountName: auth.accountName,
          accountId: auth.accountId,
          avatar: auth.avatar,
          status: auth.status,
        } : undefined,
      });
    }
    
    return NextResponse.json({
      success: true,
      session,
    });
  } catch (error) {
    console.error("[Login Callback] GET error:", error);
    return NextResponse.json({ error: "查询状态失败" }, { status: 500 });
  }
}
