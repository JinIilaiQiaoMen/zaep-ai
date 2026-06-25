import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

// 数据文件路径
const ANALYTICS_FILE = path.join(
  process.env.COZE_WORKSPACE_PATH || "/workspace/projects",
  "data",
  "marketing_analytics.json"
);

// 确保数据目录存在
function ensureDataDir() {
  const dataDir = path.dirname(ANALYTICS_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

// 获取默认分析数据
function getDefaultAnalytics() {
  const now = new Date();
  const last30Days = Array.from({ length: 30 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - (29 - i));
    return date.toISOString().split("T")[0];
  });

  return {
    // 概览统计
    overview: {
      totalExposure: 125000,
      exposureGrowth: 28,
      clickRate: 3.2,
      clickRateGrowth: 0.5,
      gmv: 890000,
      gmvGrowth: 35,
      conversionRate: 2.8,
      conversionGrowth: 0.3,
    },
    // 趋势数据（最近30天）
    trends: last30Days.map((date, i) => ({
      date,
      exposure: Math.floor(3000 + Math.random() * 2000 + i * 100),
      clicks: Math.floor(100 + Math.random() * 50 + i * 3),
      gmv: Math.floor(25000 + Math.random() * 15000 + i * 500),
      conversions: Math.floor(50 + Math.random() * 30 + i * 2),
    })),
    // 渠道分布
    channels: [
      { name: "小红书", exposure: 45000, clicks: 1800, gmv: 320000, percentage: 36 },
      { name: "抖音", exposure: 38000, clicks: 1500, gmv: 280000, percentage: 30 },
      { name: "微信公众号", exposure: 22000, clicks: 800, gmv: 180000, percentage: 18 },
      { name: "TikTok", exposure: 12000, clicks: 450, gmv: 80000, percentage: 10 },
      { name: "微博", exposure: 8000, clicks: 280, gmv: 30000, percentage: 6 },
    ],
    // 热门内容
    topContents: [
      {
        id: "1",
        title: "跨境电商品牌出海成功案例分享",
        platform: "小红书",
        exposure: 12500,
        clicks: 890,
        gmv: 45000,
        publishAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "2",
        title: "独立站运营技巧全攻略",
        platform: "抖音",
        exposure: 9800,
        clicks: 720,
        gmv: 38000,
        publishAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "3",
        title: "海外仓物流优化方案",
        platform: "微信公众号",
        exposure: 8500,
        clicks: 580,
        gmv: 28000,
        publishAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
    // 用户画像
    audience: {
      ageGroups: [
        { range: "18-24", percentage: 15 },
        { range: "25-34", percentage: 45 },
        { range: "35-44", percentage: 28 },
        { range: "45-54", percentage: 8 },
        { range: "55+", percentage: 4 },
      ],
      gender: { male: 42, female: 58 },
      topRegions: [
        { name: "广东", percentage: 18 },
        { name: "浙江", percentage: 15 },
        { name: "江苏", percentage: 12 },
        { name: "上海", percentage: 10 },
        { name: "北京", percentage: 8 },
      ],
    },
    // 实时数据
    realtime: {
      activeUsers: 256,
      todayExposure: 4230,
      todayClicks: 156,
      todayGmv: 28500,
      lastUpdated: now.toISOString(),
    },
  };
}

// 读取分析数据
function readAnalytics() {
  try {
    ensureDataDir();
    if (fs.existsSync(ANALYTICS_FILE)) {
      const data = fs.readFileSync(ANALYTICS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Analytics] Read error:", error);
  }
  return null;
}

// 保存分析数据
function saveAnalytics(data: any) {
  try {
    ensureDataDir();
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("[Analytics] Save error:", error);
  }
}

// GET: 获取分析数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    let analytics = readAnalytics();
    if (!analytics) {
      analytics = getDefaultAnalytics();
      saveAnalytics(analytics);
    }

    // 根据类型返回不同数据
    if (type === "overview") {
      return NextResponse.json({ success: true, data: analytics.overview });
    }
    if (type === "trends") {
      return NextResponse.json({ success: true, data: analytics.trends });
    }
    if (type === "channels") {
      return NextResponse.json({ success: true, data: analytics.channels });
    }
    if (type === "topContents") {
      return NextResponse.json({ success: true, data: analytics.topContents });
    }
    if (type === "audience") {
      return NextResponse.json({ success: true, data: analytics.audience });
    }
    if (type === "realtime") {
      // 实时数据添加随机波动
      const realtime = {
        ...analytics.realtime,
        activeUsers: analytics.realtime.activeUsers + Math.floor(Math.random() * 20 - 10),
        todayExposure: analytics.realtime.todayExposure + Math.floor(Math.random() * 100),
        todayClicks: analytics.realtime.todayClicks + Math.floor(Math.random() * 10),
        todayGmv: analytics.realtime.todayGmv + Math.floor(Math.random() * 500),
        lastUpdated: new Date().toISOString(),
      };
      return NextResponse.json({ success: true, data: realtime });
    }

    return NextResponse.json({ success: true, data: analytics });
  } catch (error) {
    console.error("[Analytics API] GET error:", error);
    return NextResponse.json({ success: false, error: "获取分析数据失败" }, { status: 500 });
  }
}

// POST: 更新实时数据（模拟数据上报）
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const analytics = readAnalytics() || getDefaultAnalytics();

    // 更新实时数据
    if (body.event === "exposure") {
      analytics.realtime.todayExposure += body.count || 1;
    } else if (body.event === "click") {
      analytics.realtime.todayClicks += body.count || 1;
    } else if (body.event === "gmv") {
      analytics.realtime.todayGmv += body.amount || 0;
    }

    saveAnalytics(analytics);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Analytics API] POST error:", error);
    return NextResponse.json({ success: false, error: "更新数据失败" }, { status: 500 });
  }
}
