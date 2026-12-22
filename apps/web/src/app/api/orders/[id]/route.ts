import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { orderDataManager } from "@/storage/database/orderDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('orders-[id]-route');
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const order = await orderDataManager.getOrderById(id);

    if (!order) {
      return NextResponse.json(
        { error: "订单不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json(order);
  } catch (error) {
    logger.error("获取订单详情失败:", error);
    return NextResponse.json(
      { error: "获取订单详情失败" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const order = await orderDataManager.updateOrder(id, body);

    if (!order) {
      return NextResponse.json(
        { error: "订单不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      order
    });
  } catch (error) {
    logger.error("更新订单失败:", error);
    return NextResponse.json(
      { error: "更新订单失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await orderDataManager.deleteOrder(id);

    if (!success) {
      return NextResponse.json(
        { error: "订单不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "删除成功"
    });
  } catch (error) {
    logger.error("删除订单失败:", error);
    return NextResponse.json(
      { error: "删除订单失败" },
      { status: 500 }
    );
  }
}
