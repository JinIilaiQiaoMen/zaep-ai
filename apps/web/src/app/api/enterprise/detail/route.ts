import { NextRequest, NextResponse } from "next/server";
import { enterpriseQueryService } from "@/storage/database/enterpriseQuery";
import { createLogger } from "@/lib/logger";

const logger = createLogger('enterprise-detail-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const creditCode = searchParams.get("creditCode");
    const name = searchParams.get("name");

    let company;
    if (creditCode) {
      company = await enterpriseQueryService.getCompanyByCreditCode(creditCode);
    } else if (name) {
      company = await enterpriseQueryService.getCompanyByName(name);
    }

    if (!company) {
      return NextResponse.json({
        success: false,
        error: "企业信息未找到"
      }, { status: 404 });
    }

    const riskAnalysis = await enterpriseQueryService.getCompanyRiskAnalysis(company.basicInfo.unifiedSocialCreditCode);

    return NextResponse.json({
      success: true,
      data: {
        ...company,
        riskAnalysis
      }
    });
  } catch (error) {
    logger.error("Enterprise detail error:", error);
    return NextResponse.json({
      success: false,
      error: "查询失败"
    }, { status: 500 });
  }
}
