import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";

/**
 * 二维码生成 API
 *
 * 使用本地 qrcode 库生成，不再依赖 Google Chart API（该服务在国内网络不可达）。
 * 生成失败时返回明确的 500 与错误说明，绝不再绘制「假二维码」误导用户扫码。
 */

const PLATFORM_LOGIN_URLS: Record<string, string> = {
  xiaohongshu: "https://www.xiaohongshu.com",
  douyin: "https://www.douyin.com",
  weibo: "https://weibo.com",
  tiktok: "https://www.tiktok.com",
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get("platform");

  if (!platform) {
    return new NextResponse("Missing platform", { status: 400 });
  }

  const loginUrl = PLATFORM_LOGIN_URLS[platform];
  if (!loginUrl) {
    return new NextResponse("Unsupported platform", { status: 400 });
  }

  try {
    const png = await QRCode.toBuffer(loginUrl, {
      type: "png",
      width: 300,
      margin: 2,
      errorCorrectionLevel: "M",
    });

    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (error) {
    console.error("[QRCode] Generate error:", error);
    return new NextResponse(
      JSON.stringify({
        success: false,
        error: "二维码生成失败",
        message: "服务端二维码渲染异常，请稍后重试或手动打开平台登录页",
        loginUrl,
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}
