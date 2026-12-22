import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { productDataManager } from "@/storage/database/productDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('products-route');
export async function GET() {
  try {
    const products = await productDataManager.getAllProducts();
    return NextResponse.json(products);
  } catch (error) {
    logger.error("获取产品列表失败:", error);
    return NextResponse.json(
      { error: "获取产品列表失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const product = await productDataManager.createProduct(body);
    return NextResponse.json({
      success: true,
      product
    }, { status: 201 });
  } catch (error) {
    logger.error("创建产品失败:", error);
    return NextResponse.json(
      { error: "创建产品失败" },
      { status: 500 }
    );
  }
}
