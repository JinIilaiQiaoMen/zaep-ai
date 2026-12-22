import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { productDataManager } from "@/storage/database/productDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('products-[id]-route');
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const product = await productDataManager.getProductById(id);

    if (!product) {
      return NextResponse.json(
        { error: "产品不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json(product);
  } catch (error) {
    logger.error("获取产品详情失败:", error);
    return NextResponse.json(
      { error: "获取产品详情失败" },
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
    const product = await productDataManager.updateProduct(id, body);

    if (!product) {
      return NextResponse.json(
        { error: "产品不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      product
    });
  } catch (error) {
    logger.error("更新产品失败:", error);
    return NextResponse.json(
      { error: "更新产品失败" },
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
    const success = await productDataManager.deleteProduct(id);

    if (!success) {
      return NextResponse.json(
        { error: "产品不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "删除成功"
    });
  } catch (error) {
    logger.error("删除产品失败:", error);
    return NextResponse.json(
      { error: "删除产品失败" },
      { status: 500 }
    );
  }
}
