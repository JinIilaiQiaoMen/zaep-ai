import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { PlatformAuthorization, PUBLISH_PLATFORMS } from "@/types/publish";
import { getAuthorizations, saveAuthorizations, getConfig, saveConfig } from "@/lib/publish/store";
import { resolvePublishScope } from "@/lib/publish/scope";
import type { PublishScope } from "@/lib/publish/store";

// 更新渠道配置中的授权状态（写入 publish_agent_config 表的 channels，不再写 JSON 文件）
async function updateChannelAuthorization(
  platform: string,
  authorized: boolean,
  scope: PublishScope,
  accountId?: string,
  accountName?: string,
) {
  const config = await getConfig(scope);
  if (!config || !config.channels) {
    return;
  }
  config.channels = config.channels.map((c) => {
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
  await saveConfig(config, scope);
}

// GET: 获取授权列表（凭证由仓库解密后返回，保持历史契约）
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = searchParams.get("platform");
    const scope = await resolvePublishScope(request);

    let auths = await getAuthorizations(scope);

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
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "获取授权列表失败" }, { status: 500 });
  }
}

// POST: 添加/更新授权
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { platform, authMethod, username, password, phone, verifyCode, apiKey, apiSecret, accountName, accountId } = body;
    const scope = await resolvePublishScope(request);

    // 验证平台
    const platformInfo = PUBLISH_PLATFORMS.find(p => p.id === platform);
    if (!platformInfo) {
      return NextResponse.json({ error: "不支持的平台" }, { status: 400 });
    }

    const auths = await getAuthorizations(scope);

    // 创建新授权（凭证以明文写入对象，由仓库 AES 加密落库）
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
      if (password) newAuth.accessToken = password;
      if (username) newAuth.platformData = { username };
      if (phone) newAuth.platformData = { phone };
    } else if (authMethod === "apikey") {
      if (!apiKey || !apiSecret) {
        return NextResponse.json({ error: "请输入API Key和Secret" }, { status: 400 });
      }
      newAuth.accessToken = apiKey;
      newAuth.refreshToken = apiSecret;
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

    await saveAuthorizations(auths, scope);

    // 同步更新渠道配置中的授权状态
    await updateChannelAuthorization(platform, true, scope, newAuth.accountId, newAuth.accountName);

    return NextResponse.json({
      success: true,
      authorization: newAuth,
      message: "授权成功",
    });
  } catch (error) {
    console.error("[Publish Auth] POST error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "授权失败" }, { status: 500 });
  }
}

// PUT: 更新授权（刷新Token等）
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, status, accessToken, refreshToken, tokenExpiresAt } = body;
    const scope = await resolvePublishScope(request);

    const auths = await getAuthorizations(scope);
    const index = auths.findIndex(a => a.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "授权不存在" }, { status: 404 });
    }

    // 更新授权信息（明文写入，由仓库加密落库）
    if (status) auths[index].status = status;
    if (accessToken) auths[index].accessToken = accessToken;
    if (refreshToken) auths[index].refreshToken = refreshToken;
    if (tokenExpiresAt) auths[index].tokenExpiresAt = tokenExpiresAt;
    auths[index].updatedAt = new Date().toISOString();

    await saveAuthorizations(auths, scope);

    return NextResponse.json({
      success: true,
      authorization: auths[index],
    });
  } catch (error) {
    console.error("[Publish Auth] PUT error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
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

    const scope = await resolvePublishScope(request);
    const auths = await getAuthorizations(scope);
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

    await saveAuthorizations(filteredAuths, scope);

    // 同步更新渠道配置中的授权状态
    const targetPlatform = id
      ? auths.find(a => a.id === id)?.platform
      : platform;
    if (targetPlatform) {
      // 检查该平台是否还有其他授权
      const hasOtherAuth = filteredAuths.some(a => a.platform === targetPlatform && a.status === "active");
      await updateChannelAuthorization(targetPlatform, hasOtherAuth, scope);
    }

    return NextResponse.json({
      success: true,
      message: "授权已删除",
    });
  } catch (error) {
    console.error("[Publish Auth] DELETE error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "删除授权失败" }, { status: 500 });
  }
}
