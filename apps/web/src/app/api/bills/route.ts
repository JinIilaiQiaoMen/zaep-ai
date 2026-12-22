import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { getPlan } from "@/lib/plans";
import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";

/** 账单权威存储：PostgreSQL app_state_records（低频、非交易），不再写本地 data/bills.json */
const COLLECTION = APP_STATE_COLLECTIONS.BILLING_BILLS;
const RECORD_ID = "main";

interface Bill {
  id: string;
  organizationId: string;
  subscriptionId?: string;
  type: "subscription" | "upgrade" | "overage" | "refund";
  amount: number;
  currency: string;
  description: string;
  planId: string;
  periodStart: string;
  periodEnd: string;
  status: "pending" | "paid" | "failed" | "refunded";
  paidAt?: string;
  createdAt: string;
}

interface BillsData {
  bills: Bill[];
}

async function readBills(): Promise<BillsData> {
  const rec = await getAppState<BillsData>(COLLECTION, RECORD_ID);
  return rec?.payload ?? { bills: [] };
}

async function writeBills(data: BillsData): Promise<void> {
  await putAppState(COLLECTION, RECORD_ID, data);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const organizationId = searchParams.get("organizationId");
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");

    const data = await readBills();
    let bills = data.bills;

    if (organizationId) {
      bills = bills.filter(b => b.organizationId === organizationId);
    }
    if (status) {
      bills = bills.filter(b => b.status === status);
    }

    bills.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = bills.length;
    const paginated = bills.slice(offset, offset + limit);

    const totalAmount = bills
      .filter(b => b.status === "paid")
      .reduce((sum, b) => sum + b.amount, 0);

    const pendingAmount = bills
      .filter(b => b.status === "pending")
      .reduce((sum, b) => sum + b.amount, 0);

    return successResponse({
      bills: paginated,
      total,
      summary: {
        totalAmount,
        pendingAmount,
        paidCount: bills.filter(b => b.status === "paid").length,
        pendingCount: bills.filter(b => b.status === "pending").length,
      },
    }, "获取账单列表成功");
  } catch (error) {
    return errorResponse(error, "获取账单失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { organizationId, subscriptionId, type, planId, amount, description } = body;

    if (!organizationId || !type || !planId) {
      throw AppError.validation("缺少必要参数");
    }

    const plan = getPlan(planId);
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const bill: Bill = {
      id: "bill_" + Date.now() + "_" + Math.random().toString(36).substring(2, 9),
      organizationId,
      subscriptionId,
      type,
      amount: amount || plan.price,
      currency: plan.currency,
      description: description || (plan.displayName + " - " + now.toLocaleDateString("zh-CN")),
      planId,
      periodStart: now.toISOString(),
      periodEnd: periodEnd.toISOString(),
      status: "pending",
      createdAt: now.toISOString(),
    };

    const data = await readBills();
    data.bills.push(bill);
    await writeBills(data);

    logAudit({
      userId: request.headers.get("x-user-id") || undefined,
      action: "create_bill",
      resource: "bills",
      resourceId: bill.id,
      details: { organizationId, type, planId, amount: bill.amount },
    });

    return successResponse(bill, "账单创建成功", 201);
  } catch (error) {
    return errorResponse(error, "创建账单失败");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { billId, status } = body;

    if (!billId || !status) {
      throw AppError.validation("缺少 billId 或 status");
    }

    const data = await readBills();
    const billIndex = data.bills.findIndex(b => b.id === billId);
    if (billIndex === -1) throw AppError.notFound("账单不存在");

    data.bills[billIndex].status = status;
    if (status === "paid") {
      data.bills[billIndex].paidAt = new Date().toISOString();
    }
    await writeBills(data);

    logAudit({
      userId: request.headers.get("x-user-id") || undefined,
      action: "update_bill_status",
      resource: "bills",
      resourceId: billId,
      details: { status },
    });

    return successResponse(data.bills[billIndex], "账单状态更新成功");
  } catch (error) {
    return errorResponse(error, "更新账单失败");
  }
}
