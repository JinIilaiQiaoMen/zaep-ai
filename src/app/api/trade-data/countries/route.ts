import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// 主要国家坐标映射（用于3D地球可视化）
const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  "中国": { lat: 35.86, lng: 104.19 },
  "美国": { lat: 37.09, lng: -95.71 },
  "德国": { lat: 51.16, lng: 10.45 },
  "英国": { lat: 55.37, lng: -3.43 },
  "日本": { lat: 36.20, lng: 138.25 },
  "法国": { lat: 46.60, lng: 1.88 },
  "加拿大": { lat: 56.13, lng: -106.34 },
  "澳大利亚": { lat: -25.27, lng: 133.77 },
  "印度": { lat: 20.59, lng: 78.96 },
  "巴西": { lat: -14.23, lng: -51.92 },
  "韩国": { lat: 35.90, lng: 127.76 },
  "俄罗斯": { lat: 61.52, lng: 105.31 },
  "意大利": { lat: 41.87, lng: 12.56 },
  "西班牙": { lat: 40.46, lng: -3.74 },
  "墨西哥": { lat: 23.63, lng: -102.55 },
  "印尼": { lat: -0.78, lng: 113.92 },
  "荷兰": { lat: 52.13, lng: 5.29 },
  "土耳其": { lat: 38.96, lng: 35.24 },
  "沙特": { lat: 23.88, lng: 45.07 },
  "瑞士": { lat: 46.81, lng: 8.22 },
  "新加坡": { lat: 1.35, lng: 103.81 },
};

interface CountryStat {
  name: string;
  revenue: number;
  orders: number;
  customers: number;
  percentage: number;
  lat: number;
  lng: number;
}

/**
 * GET /api/trade-data/countries
 * 返回按国家汇总的业务数据，供全球看板使用
 */
export async function GET(request: NextRequest) {
  try {
    const [
      customers,
      orders,
      stats,
    ] = await Promise.all([
      tradeDataManager.getCustomers(),
      tradeDataManager.getOrders(),
      tradeDataManager.getDashboardStats(),
    ]);

    // 按国家汇总营收和订单数
    const countryMap = new Map<string, { revenue: number; orders: number; customers: Set<string> }>();

    for (const order of orders) {
      const customer = customers.find((c: any) => c.id === order.customerId);
      const country = customer?.country ?? "未知";
      const entry = countryMap.get(country) ?? { revenue: 0, orders: 0, customers: new Set<string>() };
      entry.revenue += order.total;
      entry.orders += 1;
      entry.customers.add(order.customerId);
      countryMap.set(country, entry);
    }

    const totalRevenue = stats.totalRevenue || 1; // 避免除以零

    const result: CountryStat[] = Array.from(countryMap.entries()).map(([name, data]) => {
      const coords = COUNTRY_COORDS[name] ?? { lat: 0, lng: 0 };
      return {
        name,
        revenue: Math.round(data.revenue),
        orders: data.orders,
        customers: data.customers.size,
        percentage: Math.round((data.revenue / totalRevenue) * 100),
        lat: coords.lat,
        lng: coords.lng,
      };
    }).sort((a, b) => b.revenue - a.revenue);

    return NextResponse.json(result);
  } catch (error: any) {
    console.error("[API] /trade-data/countries error:", error);
    return NextResponse.json(
      { success: false, error: error?.message ?? String(error) },
      { status: 500 }
    );
  }
}
