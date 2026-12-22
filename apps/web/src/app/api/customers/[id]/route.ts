import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { customerDataManager } from "@/storage/database/customerDataManager";
import { createLogger } from "@/lib/logger";

const logger = createLogger('customers-[id]-route');
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const customer = await customerDataManager.getCustomerById(id);
    
    if (!customer) {
      return NextResponse.json(
        { error: "客户不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json(customer);
  } catch (error) {
    logger.error("获取客户详情失败:", error);
    return NextResponse.json(
      { error: "获取客户详情失败" },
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
    const customer = await customerDataManager.updateCustomer(id, body);
    
    if (!customer) {
      return NextResponse.json(
        { error: "客户不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      customer
    });
  } catch (error) {
    logger.error("更新客户失败:", error);
    return NextResponse.json(
      { error: "更新客户失败" },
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
    const success = await customerDataManager.deleteCustomer(id);
    
    if (!success) {
      return NextResponse.json(
        { error: "客户不存在" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      message: "删除成功"
    });
  } catch (error) {
    logger.error("删除客户失败:", error);
    return NextResponse.json(
      { error: "删除客户失败" },
      { status: 500 }
    );
  }
}
