import { NextRequest, NextResponse } from "next/server";
import { enterpriseQueryService } from "@/storage/database/enterpriseQuery";
import { withCache } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger('enterprise-search-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get("keyword") || "";
    const page = searchParams.get("page") ? parseInt(searchParams.get("page")!) : 1;
    const pageSize = searchParams.get("pageSize") ? parseInt(searchParams.get("pageSize")!) : 10;
    
    const cacheKey = `enterprise-search-${encodeURIComponent(keyword)}-${page}-${pageSize}`;

    const result = await withCache(cacheKey, async () => {
      return await enterpriseQueryService.searchCompanies(keyword, page, pageSize);
    }, 10 * 60 * 1000);
    
    return NextResponse.json({
      success: true,
      data: result.companies,
      total: result.total,
      page,
      pageSize
    });
  } catch (error) {
    logger.error("Enterprise search error:", error);
    return NextResponse.json({
      success: false,
      error: "搜索失败"
    }, { status: 500 });
  }
}
