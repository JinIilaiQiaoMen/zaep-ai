import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { PlatformAuthorization, PUBLISH_PLATFORMS } from "@/types/publish";

const AUTH_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_authorizations.json");
const CONFIG_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "publish_agent_config.json");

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
    console.error("[Publish Auth] Read error:", error);
  }
  return [];
}

// 保存授权列表
function saveAuthorizations(auths: PlatformAuthorization[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(AUTH_FILE, JSON.stringify(auths, null, 2));
  } catch (error) {
    console.error("[Publish Auth] Save error:", error);
  }
}

// 更新渠道配置中的授权状态
function updateChannelAuthorization(platform: string, authorized: boolean, accountId?: string, accountName?: string) {
  try {
    ensureDataDir();
    let config: any = null;
    
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, "utf-8");
      config = JSON.parse(data);
    }
    
    if (config && config.channels) {
      config.channels = config.channels.map((c: any) => {
        if (c.platform === platform) {
          return {
            ...c,
            authorized,
            accountId: accountId || c.accountId,
            accountName: accountName || c.accountName,
          };
        }
        return c;
      });
      
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
// // console.log(`[Publish Auth] Updated channel ${platform} authorized=${authorized}`);
    }
  } catch (error) {
    console.error("[Publish Auth] Update channel error:", error);
  }
}

// 简单的加密/解密（生产环境应使用更安全的方式）
function encrypt(text: string): string {
  return Buffer.from(text).toString("base64");
}

function decrypt(text: string): string {
  return Buffer.from(text, "base64").toString("utf-8");
}

// GET: 获取授权列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = searchParams.get("platform");
    
    let auths = readAuthorizations();
    
    // 按平台过滤
    if (platform) {
      auths = auths.filter(a => a.platform === platform);
    }
    
    // 检查过期状态
    const now = new Date();
    auths = auths.map(auth => {
      if (auth.tokenExpiresAt && new Date(auth.tokenExpiresAt) < now) {
        return { ...auth, status: "expired" as const };
      }
      return auth;
    });

    return NextResponse.json({
      success: true,
      authorizations: auths,
      platforms: PUBLISH_PLATFORMS.map(p => ({
        ...p,
        authorized: auths.some(a => a.platform === p.id && a.status === "active"),
        accounts: auths.filter(a => a.platform === p.id),
      })),
    });
  } catch (error) {
    console.error("[Publish Auth] GET error:", error);
    return NextResponse.json({ error: "获取授权列表失败" }, { status: 500 });
  }
}

// POST: 添加/更新授权
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { platform, authMethod, username, password, phone, verifyCode, apiKey, apiSecret, accountName, accountId } = body;
    
    // 验证平台
    const platformInfo = PUBLISH_PLATFORMS.find(p => p.id === platform);
    if (!platformInfo) {
      return NextResponse.json({ error: "不支持的平台" }, { status: 400 });
    }

    const auths = readAuthorizations();
    
    // 创建新授权
    const newAuth: PlatformAuthorization = {
      id: `auth_${Date.now()}`,
      platform,
      platformName: platformInfo.name,
      accountName: accountName || username || phone || `账号${auths.filter(a => a.platform === platform).length + 1}`,
      accountId: accountId || `user_${Date.now()}`,
      authMethod,
      status: "active",
      publishCount: 0,
      successCount: 0,
      failCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 根据授权方式存储凭证
    if (authMethod === "password") {
      if (!username && !phone) {
        return NextResponse.json({ error: "请输入账号或手机号" }, { status: 400 });
      }
      if (!password && !verifyCode) {
        return NextResponse.json({ error: "请输入密码或验证码" }, { status: 400 });
      }
      // 加密存储敏感信息
      if (password) newAuth.accessToken = encrypt(password);
      if (username) newAuth.platformData = { username };
      if (phone) newAuth.platformData = { phone };
    } else if (authMethod === "apikey") {
      if (!apiKey || !apiSecret) {
        return NextResponse.json({ error: "请输入API Key和Secret" }, { status: 400 });
      }
      newAuth.accessToken = encrypt(apiKey);
      newAuth.refreshToken = encrypt(apiSecret);
    } else if (authMethod === "oauth" || authMethod === "qrcode") {
      // OAuth和扫码方式，token由回调设置
      newAuth.accessToken = "";
    }

    // 检查是否已存在相同账号
    const existingIndex = auths.findIndex(a => 
      a.platform === platform && a.accountId === newAuth.accountId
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

    // 同步更新渠道配置中的授权状态
    updateChannelAuthorization(platform, true, newAuth.accountId, newAuth.accountName);

    return NextResponse.json({
      success: true,
      authorization: newAuth,
      message: "授权成功",
    });
  } catch (error) {
    console.error("[Publish Auth] POST error:", error);
    return NextResponse.json({ error: "授权失败" }, { status: 500 });
  }
}

// PUT: 更新授权（刷新Token等）
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, status, accessToken, refreshToken, tokenExpiresAt } = body;

    const auths = readAuthorizations();
    const index = auths.findIndex(a => a.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "授权不存在" }, { status: 404 });
    }

    // 更新授权信息
    if (status) auths[index].status = status;
    if (accessToken) auths[index].accessToken = encrypt(accessToken);
    if (refreshToken) auths[index].refreshToken = encrypt(refreshToken);
    if (tokenExpiresAt) auths[index].tokenExpiresAt = tokenExpiresAt;
    auths[index].updatedAt = new Date().toISOString();

    saveAuthorizations(auths);

    return NextResponse.json({
      success: true,
      authorization: auths[index],
    });
  } catch (error) {
    console.error("[Publish Auth] PUT error:", error);
    return NextResponse.json({ error: "更新授权失败" }, { status: 500 });
  }
}

// DELETE: 删除授权
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const platform = searchParams.get("platform");

    if (!id && !platform) {
      return NextResponse.json({ error: "缺少授权ID或平台" }, { status: 400 });
    }

    const auths = readAuthorizations();
    let filteredAuths: PlatformAuthorization[];
    
    if (id) {
      filteredAuths = auths.filter(a => a.id !== id);
    } else {
      // 按平台删除
      filteredAuths = auths.filter(a => a.platform !== platform);
    }

    if (filteredAuths.length === auths.length) {
      return NextResponse.json({ error: "授权不存在" }, { status: 404 });
    }

    saveAuthorizations(filteredAuths);

    // 同步更新渠道配置中的授权状态
    const targetPlatform = id 
      ? auths.find(a => a.id === id)?.platform 
      : platform;
    if (targetPlatform) {
      // 检查该平台是否还有其他授权
      const hasOtherAuth = filteredAuths.some(a => a.platform === targetPlatform && a.status === "active");
      updateChannelAuthorization(targetPlatform, hasOtherAuth);
    }

    return NextResponse.json({
      success: true,
      message: "授权已删除",
    });
  } catch (error) {
    console.error("[Publish Auth] DELETE error:", error);
    return NextResponse.json({ error: "删除授权失败" }, { status: 500 });
  }
}
