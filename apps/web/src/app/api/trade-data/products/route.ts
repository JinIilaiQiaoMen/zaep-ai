import { NextResponse } from "next/server";
import { tradeDataManager } from "@/storage/database/tradeDataManager";
import { withCache } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger('trade-data-products-route');
export async function GET() {
  try {
    const productSales = await withCache("trade-data-products", async () => {
      return await tradeDataManager.getProductSales();
    }, 5 * 60 * 1000);
    
    return NextResponse.json(productSales);
  } catch (error) {
    logger.error("Fetch product sales error:", error);
    return NextResponse.json(
      { error: "Failed to fetch product sales data" },
      { status: 500 }
    );
  }
}
