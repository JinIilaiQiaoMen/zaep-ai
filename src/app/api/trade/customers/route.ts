import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// GET /api/trade/customers — 获取所有客户
export async function GET() {
  try {
    const customers = await tradeDataManager.getCustomers();
    // 转换为前端期望的格式（前向兼容lifecycleStage等字段）
    const result = customers.map((c) => ({
      id: c.id,
      name: c.name,
      company: c.company,
      industry: c.industry,
      country: c.country,
      email: c.email,
      phone: c.phone,
      tier: c.tier || "Standard",
      totalOrders: c.totalOrders || 0,
      totalAmount: c.totalAmount || 0,
      status: c.status === "inactive" ? "inactive" : "active",
      lifecycleStage: "customer",
      createdAt: c.createdAt,
      lastContact: c.lastContact || null,
      tags: c.tags || [],
      score: undefined,
      source: undefined,
      notes: undefined,
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/trade/customers — 新增客户
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/trade/customers?id=xxx — 更新客户
// DELETE /api/trade/customers?id=xxx — 删除客户
export async function PUT(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const body = await req.json();
    const updated = await tradeDataManager.updateCustomer(id, body);
    if (!updated) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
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
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
