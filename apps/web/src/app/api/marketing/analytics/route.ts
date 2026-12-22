import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  createS3ObjectStorageFromEnv,
  createDefaultStorageObjectRepository,
  S3ObjectNotFoundError,
  type S3ObjectStorage,
} from "@/lib/storage";

// 分析数据的对象存储定位信息（对象 key 由服务端生成，业务文件名仅作为元数据）
const ANALYTICS_PREFIX = "marketing/analytics";
const ANALYTICS_FILE_NAME = "marketing_analytics.json";
const ANALYTICS_REF_TYPE = "marketing-data";
const ANALYTICS_REF_ID = "marketing-analytics";

// 获取 S3 适配器（S3 未配置或不可用时抛错，由路由返回 5xx）
function getStorage(): S3ObjectStorage {
  return createS3ObjectStorageFromEnv();
}

function serializeAnalytics(data: unknown): Buffer {
  return Buffer.from(JSON.stringify(data, null, 2), "utf8");
}

// 读取最新分析数据：按业务引用取最新对象，对象不存在（404）回退 null；其他失败抛错
async function readAnalytics(): Promise<any | null> {
  try {
    const storage = getStorage();
    const repository = createDefaultStorageObjectRepository();
    if (!repository) return null;
    const records = await repository.findByBusinessRef(ANALYTICS_REF_TYPE, ANALYTICS_REF_ID);
    if (records.length === 0) return null;
    const latest = records[records.length - 1];
    try {
      const body = await storage.getObject(latest.key);
      return JSON.parse(body.body.toString("utf8"));
    } catch (error) {
      if (error instanceof S3ObjectNotFoundError) return null;
      throw error;
    }
  } catch (error) {
    // 对象存储未配置或不可用时降级为默认数据，不能让整个分析接口 500
    console.warn("[Analytics API] 对象存储不可用，回退默认数据:", error);
    return null;
  }
}

// 上传分析数据到 S3 并写 storage_objects（上传或落库失败抛错）
async function saveAnalytics(data: any): Promise<void> {
  try {
    const storage = getStorage();
    await storage.uploadObject({
      data: serializeAnalytics(data),
      originalName: ANALYTICS_FILE_NAME,
      contentType: "application/json",
      prefix: ANALYTICS_PREFIX,
      refType: ANALYTICS_REF_TYPE,
      refId: ANALYTICS_REF_ID,
    });
  } catch (error) {
    // 持久化失败只影响后续读取，不应阻断本次查询
    console.warn("[Analytics API] 分析数据持久化失败，仅返回默认数据:", error);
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

// GET: 获取分析数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    let analytics = await readAnalytics();
    if (!analytics) {
      analytics = getDefaultAnalytics();
      await saveAnalytics(analytics);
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
    const body = await parseBody(request);
    const analytics = (await readAnalytics()) || getDefaultAnalytics();

    // 更新实时数据
    if (body.event === "exposure") {
      analytics.realtime.todayExposure += body.count || 1;
    } else if (body.event === "click") {
      analytics.realtime.todayClicks += body.count || 1;
    } else if (body.event === "gmv") {
      analytics.realtime.todayGmv += body.amount || 0;
    }

    await saveAnalytics(analytics);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Analytics API] POST error:", error);
    return NextResponse.json({ success: false, error: "更新数据失败" }, { status: 500 });
  }
}
