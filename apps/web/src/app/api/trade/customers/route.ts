import { parseBody, createErrorResponse } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// GET /api/trade/customers — 获取所有客户
export async function GET() {
  try {
    const [customers, orders] = await Promise.all([
      tradeDataManager.getCustomers(),
      tradeDataManager.getOrders(),
    ]);

    // 以订单表为唯一真相源重算每个客户的成交单数与金额，
    // 避免客户表冗余字段与订单数据不一致（同一指标出现两套数字）
    const agg = new Map<string, { count: number; amount: number }>();
    for (const o of orders) {
      if (o.status === "cancelled" || o.status === "returned") continue;
      const cur = agg.get(o.customerId) || { count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += o.total || 0;
      agg.set(o.customerId, cur);
    }

    // 转换为前端期望的格式（前向兼容lifecycleStage等字段）
    const result = customers.map((c) => {
      const stat = agg.get(c.id);
      return {
        id: c.id,
        name: c.name,
        company: c.company,
        industry: c.industry,
        country: c.country,
        email: c.email,
        phone: c.phone,
        tier: c.tier || "Standard",
        totalOrders: stat ? stat.count : 0,
        totalAmount: stat ? stat.amount : 0,
        status: c.status === "inactive" ? "inactive" : "active",
        lifecycleStage: "customer",
        createdAt: c.createdAt,
        lastContact: c.lastContact || null,
        tags: c.tags || [],
        score: undefined,
        source: undefined,
        notes: undefined,
      };
    });
    return NextResponse.json(result);
  } catch (error: any) {
    return createErrorResponse(error);
  }
}

// POST /api/trade/customers — 新增客户
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req);
    const customer = await tradeDataManager.createCustomer({
      name: body.name,
      company: body.company || "",
      industry: body.industry || "",
      country: body.country || "",
      email: body.email || "",
      phone: body.phone || "",
      tier: body.tier || "Standard",
      totalOrders: body.totalOrders || 0,
      totalAmount: body.totalAmount || 0,
      status: body.status || "active",
      lastContact: body.lastContact || null,
      tags: body.tags || [],
    });
    return NextResponse.json(customer, { status: 201 });
  } catch (error: any) {
    return createErrorResponse(error);
  }
}

// PUT /api/trade/customers?id=xxx — 更新客户
// DELETE /api/trade/customers?id=xxx — 删除客户
export async function PUT(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const body = await parseBody(req);
    const updated = await tradeDataManager.updateCustomer(id, body);
    if (!updated) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error: any) {
    return createErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const deleted = await tradeDataManager.deleteCustomer(id);
    if (!deleted) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return createErrorResponse(error);
  }
}
