import { NextRequest, NextResponse } from "next/server";

/**
 * 二维码生成API
 * 
 * 生成指向平台登录页面的二维码
 * 使用Google Chart API生成QR码图片
 */

const PLATFORM_LOGIN_URLS: Record<string, string> = {
  xiaohongshu: "https://www.xiaohongshu.com",
  douyin: "https://www.douyin.com",
  weibo: "https://weibo.com",
  tiktok: "https://www.tiktok.com",
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const platform = searchParams.get("platform");
    const sessionId = searchParams.get("sessionId");
    
    if (!platform) {
      return new NextResponse("Missing platform", { status: 400 });
    }
    
    const loginUrl = PLATFORM_LOGIN_URLS[platform];
    if (!loginUrl) {
      return new NextResponse("Unsupported platform", { status: 400 });
    }
    
    // 使用Google Chart API生成二维码
    // 返回重定向到Google Chart API
    const chartUrl = new URL("https://chart.googleapis.com/chart");
    chartUrl.searchParams.set("cht", "qr");
    chartUrl.searchParams.set("chs", "300x300");
    chartUrl.searchParams.set("chl", loginUrl);
    chartUrl.searchParams.set("choe", "UTF-8");
    chartUrl.searchParams.set("chld", "L|4");
    
    // 获取二维码图片并返回
    const response = await fetch(chartUrl.toString());
    
    if (!response.ok) {
      // 如果Google API不可用，返回一个简单的SVG二维码占位符
      return new NextResponse(generateSVGPlaceholder(platform, loginUrl), {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "no-cache",
        },
      });
    }
    
    const imageBuffer = await response.arrayBuffer();
    
    return new NextResponse(imageBuffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    console.error("[QRCode] Generate error:", error);
    
    // 返回错误占位图
    return new NextResponse(generateErrorSVG(), {
      headers: {
        "Content-Type": "image/svg+xml",
      },
    });
  }
}

// 生成SVG占位符（当外部API不可用时）
function generateSVGPlaceholder(platform: string, loginUrl: string): string {
  const platformNames: Record<string, string> = {
    xiaohongshu: "小红书",
    douyin: "抖音",
    weibo: "微博",
    tiktok: "TikTok",
  };
  
  const name = platformNames[platform] || platform;
  
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="350" viewBox="0 0 300 350">
  <rect width="300" height="350" fill="#ffffff"/>
  
  <!-- 二维码占位区域 -->
  <rect x="25" y="25" width="250" height="250" fill="#f5f5f5" stroke="#e0e0e0" stroke-width="2" rx="8"/>
  
  <!-- 模拟二维码图案 -->
  <g fill="#333333">
    <!-- 左上角定位点 -->
    <rect x="40" y="40" width="60" height="60"/>
    <rect x="50" y="50" width="40" height="40" fill="#ffffff"/>
    <rect x="60" y="60" width="20" height="20"/>
    
    <!-- 右上角定位点 -->
    <rect x="200" y="40" width="60" height="60"/>
    <rect x="210" y="50" width="40" height="40" fill="#ffffff"/>
    <rect x="220" y="60" width="20" height="20"/>
    
    <!-- 左下角定位点 -->
    <rect x="40" y="200" width="60" height="60"/>
    <rect x="50" y="210" width="40" height="40" fill="#ffffff"/>
    <rect x="60" y="220" width="20" height="20"/>
    
    <!-- 随机数据点 -->
    ${generateRandomDots()}
  </g>
  
  <!-- 平台名称 -->
  <text x="150" y="300" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#333333">
    ${name}扫码登录
  </text>
  
  <!-- 提示文字 -->
  <text x="150" y="325" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#999999">
    请使用APP扫描此二维码
  </text>
</svg>
  `.trim();
}

// 生成随机点模拟二维码数据
function generateRandomDots(): string {
  let dots = "";
  for (let i = 0; i < 50; i++) {
    const x = 110 + Math.floor(Math.random() * 80);
    const y = 80 + Math.floor(Math.random() * 140);
    const size = 8 + Math.floor(Math.random() * 8);
    if (Math.random() > 0.5) {
      dots += `<rect x="${x}" y="${y}" width="${size}" height="${size}"/>`;
    }
  }
  return dots;
}

// 生成错误SVG
function generateErrorSVG(): string {
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
  <rect width="300" height="300" fill="#f5f5f5"/>
  <text x="150" y="150" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#999999">
    二维码加载失败
  </text>
  <text x="150" y="175" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#cccccc">
    请刷新重试
  </text>
</svg>
  `.trim();
}
