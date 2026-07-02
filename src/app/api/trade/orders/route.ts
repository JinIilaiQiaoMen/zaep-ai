import { NextRequest, NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";

// GET /api/trade/orders — 获取所有订单
export async function GET() {
  try {
    const orders = await tradeDataManager.getOrders();
    const result = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNo,
      customerId: o.customerId,
      customerName: o.customerName,
      items: (o.items || []).map((item: any) => ({
        id: item.id || `item_${Date.now()}`,
        productId: item.productId || "",
        productName: item.productName || "",
        sku: item.sku || "",
        quantity: item.quantity || 0,
        price: item.price || 0,
      })),
      totalAmount: o.total,
      // status mapping: tradeDataManager uses draft→pending, confirmed→confirmed, shipped→shipped, delivered→delivered
      status: o.status,
      paymentStatus: o.paymentStatus,
      shippingAddress: o.shippingAddress || "",
      notes: o.notes || "",
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST /api/trade/orders — 新增订单
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const order = await tradeDataManager.createOrder({
      orderNo: body.orderNumber || `ORD-${new Date().getFullYear()}-${Date.now()}`,
      customerId: body.customerId || "",
      customerName: body.customerName || "",
      items: (body.items || []).map((item: any) => ({
        id: item.id || `item_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        productId: item.productId || "",
        productName: item.productName || "",
        sku: item.sku || "",
        quantity: item.quantity || 0,
        price: item.price || 0,
        subtotal: (item.quantity || 0) * (item.price || 0),
      })),
      total: body.totalAmount || 0,
      status: body.status || "pending",
      paymentStatus: body.paymentStatus || "unpaid",
      shippingAddress: body.shippingAddress || "",
      notes: body.notes || "",
    });
    return NextResponse.json(order, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// PUT /api/trade/orders?id=xxx — 更新订单
export async function PUT(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const body = await req.json();
    // 转换字段名: orderNumber → orderNo, totalAmount → total
    const data: any = { ...body };
    if (body.orderNumber) data.orderNo = body.orderNumber;
    if (body.totalAmount !== undefined) data.total = body.totalAmount;
    if (body.items) {
      data.items = body.items.map((item: any) => ({
        ...item,
        subtotal: (item.quantity || 0) * (item.price || 0),
      }));
    }
    const updated = await tradeDataManager.updateOrder(id, data);
    if (!updated) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// DELETE /api/trade/orders?id=xxx — 删除订单
export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
    const deleted = await tradeDataManager.deleteOrder(id);
    if (!deleted) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
