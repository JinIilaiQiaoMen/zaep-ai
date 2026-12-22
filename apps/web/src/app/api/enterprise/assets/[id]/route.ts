import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { assetManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/assets/[id] - 获取单个资产
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const asset = await assetManager.getById(id);

    if (!asset) {
      return NextResponse.json(
        { success: false, error: "资产不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, asset });
  } catch (error) {
    console.error("[Asset API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取资产失败" },
      { status: 500 }
    );
  }
}

// PUT /api/enterprise/assets/[id] - 更新资产
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const asset = await assetManager.update(id, body);

    if (!asset) {
      return NextResponse.json(
        { success: false, error: "资产不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, asset });
  } catch (error) {
    console.error("[Asset API] Update error:", error);

    // 处理 Zod 验证错误
    if (error instanceof ZodError) {
      const fieldErrors = error.issues.map((e) => {
        const field = e.path.join(".");
        const fieldNames: Record<string, string> = {
          assetNo: "资产编号",
          name: "资产名称",
          category: "资产类别",
          brand: "品牌",
          model: "型号",
          serialNo: "序列号",
          purchaseDate: "购买日期",
          purchasePrice: "购买价格",
          currentValue: "当前价值",
          status: "状态",
          location: "存放位置",
          warrantyExpiry: "保修到期",
          notes: "备注",
        };
        const fieldName = fieldNames[field] || field;
        return `${fieldName}: ${e.message}`;
      });
      return NextResponse.json(
        { success: false, error: `数据验证失败：${fieldErrors.join("、")}` },
        { status: 400 }
      );
    }

    const errorMessage = error instanceof Error ? error.message : "更新资产失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}

// DELETE /api/enterprise/assets/[id] - 删除资产
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = await assetManager.delete(id);

    if (!success) {
      return NextResponse.json(
        { success: false, error: "资产不存在或已被删除" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Asset API] Delete error:", error);
    const errorMessage = error instanceof Error ? error.message : "删除资产失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
