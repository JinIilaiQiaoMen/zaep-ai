import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import {
  generateInvoice,
  getInvoice,
  getInvoicesByOrganization,
  getBillingStats,
  getBillById,
  processAutoBilling,
} from "@/lib/billing-service";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");
    const organizationId = searchParams.get("organizationId");
    const invoiceId = searchParams.get("invoiceId");

    if (action === "stats") {
      const stats = getBillingStats(
        organizationId ? { organizationId } : undefined
      );
      return successResponse(stats, "获取账单统计成功");
    }

    if (invoiceId) {
      const invoice = getInvoice(invoiceId);
      if (!invoice) throw AppError.notFound("发票不存在");
      return successResponse(invoice, "获取发票详情成功");
    }

    if (organizationId) {
      const invoices = getInvoicesByOrganization(organizationId);
      return successResponse({ invoices, total: invoices.length }, "获取发票列表成功");
    }

    const stats = getBillingStats();
    return successResponse(stats, "获取账单概览成功");
  } catch (error) {
    return errorResponse(error, "获取发票信息失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === "generate-invoice") {
      const { billId, billingName, billingAddress, taxId, type } = body;
      if (!billId) throw AppError.validation("缺少 billId");

      const bill = getBillById(billId);
      if (!bill) throw AppError.notFound("账单不存在");

      const invoice = generateInvoice(billId, {
        billingName,
        billingAddress,
        taxId,
        type,
      });

      if (!invoice) throw AppError.internal("发票生成失败");

      logAudit({
        userId: request.headers.get("x-user-id") || undefined,
        action: "generate_invoice",
        resource: "invoices",
        resourceId: invoice.id,
        details: { billId, invoiceNumber: invoice.invoiceNumber },
      });

      return successResponse(invoice, "发票生成成功", 201);
    }

    if (action === "auto-bill") {
      const { organizationId, subscriptionId, planId } = body;
      if (!organizationId || !subscriptionId || !planId) {
        throw AppError.validation("缺少必要参数");
      }

      const bill = processAutoBilling(organizationId, subscriptionId, planId);
      if (!bill) {
        return successResponse(null, "免费套餐无需扣费");
      }

      return successResponse(bill, "自动扣费账单已创建");
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "发票操作失败");
  }
}
