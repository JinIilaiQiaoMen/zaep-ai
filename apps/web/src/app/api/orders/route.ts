import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { orderDataManager } from "@/storage/database/orderDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('orders-route');
export async function GET() {
  try {
    const orders = await orderDataManager.getAllOrders();
    return NextResponse.json(orders);
  } catch (error) {
    logger.error("获取订单列表失败:", error);
    return NextResponse.json(
      { error: "获取订单列表失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const order = await orderDataManager.createOrder(body);
    return NextResponse.json({
      success: true,
      order
    }, { status: 201 });
  } catch (error) {
    logger.error("创建订单失败:", error);
    return NextResponse.json(
      { error: "创建订单失败" },
      { status: 500 }
    );
  }
}
