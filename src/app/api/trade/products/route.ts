import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// GET /api/trade/products — 获取所有产品
export async function GET() {
  try {
    const products = await tradeDataManager.getProducts();
    const result = products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      price: p.price,
      cost: p.cost,
      stock: p.stock,
      // 状态映射: active→active, draft→inactive, archived→inactive
      status: p.status === "active" ? "active" : p.status === "draft" ? "inactive" : "out_of_stock",
      description: p.description || "",
      images: [],
      createdAt: p.createdAt,
      updatedAt: p.createdAt,
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/trade/products — 新增产品
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    // 前端状态映射回后端: active→active, inactive→draft, out_of_stock→archived
    const backendStatus =
      body.status === "out_of_stock" ? "archived" : body.status === "inactive" ? "draft" : "active";
    const product = await tradeDataManager.createProduct({
      name: body.name,
      sku: body.sku || "",
      category: body.category || "",
      price: body.price || 0,
      cost: body.cost || 0,
      stock: body.stock || 0,
      status: backendStatus as "active" | "draft" | "archived",
      description: body.description || "",
    });
    return NextResponse.json(product, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/trade/products?id=xxx — 更新产品
export async function PUT(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const body = await req.json();
    // 状态映射
    if (body.status) {
      body.status =
        body.status === "out_of_stock" ? "archived" : body.status === "inactive" ? "draft" : "active";
    }
    const updated = await tradeDataManager.updateProduct(id, body);
    if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE /api/trade/products?id=xxx — 删除产品
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const deleted = await tradeDataManager.deleteProduct(id);
    if (!deleted) return NextResponse.json({ error: "Product not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
