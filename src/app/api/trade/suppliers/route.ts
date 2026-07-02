import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// GET /api/trade/suppliers — 获取所有供应商
export async function GET() {
  try {
    const suppliers = await tradeDataManager.getSuppliers();
    const result = suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      contactPerson: s.contactPerson,
      email: s.email,
      phone: s.phone,
      address: s.address,
      country: s.country,
      status: s.status,
      rating: s.rating,
      products: s.products || [],
      notes: s.notes || "",
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/trade/suppliers — 新增供应商
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const supplier = await tradeDataManager.createSupplier({
      name: body.name,
      contactPerson: body.contactPerson || "",
      email: body.email || "",
      phone: body.phone || "",
      address: body.address || "",
      country: body.country || "",
      status: body.status || "active",
      rating: body.rating || 0,
      products: body.products || [],
      notes: body.notes || "",
    });
    return NextResponse.json(supplier, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/trade/suppliers?id=xxx — 更新供应商
export async function PUT(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const body = await req.json();
    const updated = await tradeDataManager.updateSupplier(id, body);
    if (!updated) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE /api/trade/suppliers?id=xxx — 删除供应商
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const deleted = await tradeDataManager.deleteSupplier(id);
    if (!deleted) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
