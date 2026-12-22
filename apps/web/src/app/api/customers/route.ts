import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { customerDataManager } from "@/storage/database/customerDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('customers-route');
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const keyword = searchParams.get("keyword");
    
    if (keyword) {
      const customers = await customerDataManager.searchCustomers(keyword);
      return NextResponse.json(customers, {
        headers: {
          'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
        },
      });
    }
    
    const customers = await customerDataManager.getAllCustomers();
    return NextResponse.json(customers, {
      headers: {
        'Cache-Control': 'public, max-age=10, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    logger.error("获取客户列表失败:", error);
    return NextResponse.json(
      { error: "获取客户列表失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    
    if (body.customers && Array.isArray(body.customers)) {
      const customers = await customerDataManager.batchCreateCustomers(body.customers);
      return NextResponse.json({
        success: true,
        count: customers.length,
        customers
      }, { status: 201 });
    }
    
    const customer = await customerDataManager.createCustomer(body);
    return NextResponse.json({
      success: true,
      customer
    }, { status: 201 });
  } catch (error) {
    logger.error("创建客户失败:", error);
    return NextResponse.json(
      { error: "创建客户失败" },
      { status: 500 }
    );
  }
}
