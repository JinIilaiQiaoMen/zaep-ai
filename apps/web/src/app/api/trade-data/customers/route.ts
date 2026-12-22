import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger("trade-data-customers-route");

/**
 * GET /api/trade-data/customers
 *
 * 查询参数：
 * - limit?: number   最大返回条数
 * - status?: string  过滤状态（active / inactive）
 * - tier?: string    过滤客户等级（VIP / Premium / Standard）
 * - search?: string  模糊搜索（匹配 name / company / email / country）
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit  = searchParams.get("limit")  ? parseInt(searchParams.get("limit")!)  : undefined;
    const status = searchParams.get("status") ?? undefined;
    const tier   = searchParams.get("tier")   ?? undefined;
    const search = searchParams.get("search") ?? undefined;

    let customers = await tradeDataManager.getCustomers();

    if (status) {
      customers = customers.filter((c) => c.status === status);
    }
    if (tier) {
      customers = customers.filter((c) => c.tier === tier);
    }
    if (search) {
      const keyword = search.toLowerCase();
      customers = customers.filter(
        (c) =>
          c.name.toLowerCase().includes(keyword) ||
          c.company.toLowerCase().includes(keyword) ||
          c.email.toLowerCase().includes(keyword) ||
          c.country.toLowerCase().includes(keyword)
      );
    }
    if (limit) {
      customers = customers.slice(0, limit);
    }

    return NextResponse.json(customers);
  } catch (error) {
    logger.error("Fetch customers error:", error);
    return NextResponse.json(
      { error: "Failed to fetch customers" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/trade-data/customers/[id]
 * 通过 id 获取单个客户（fallback：在列表 API 中通过 id 参数实现）
 */
