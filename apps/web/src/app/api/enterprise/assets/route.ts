import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { assetManager } from "@/storage/database";
import { ZodError } from "zod";

// GET /api/enterprise/assets - 获取所有资产
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || undefined;
    const category = searchParams.get("category") || undefined;

    const [assets, stats] = await Promise.all([
      assetManager.getAll({ status, category }),
      assetManager.getStats(),
    ]);

    return NextResponse.json({ success: true, assets, stats });
  } catch (error) {
    console.error("[Assets API] Error:", error);
    return NextResponse.json(
      { success: false, error: "获取资产列表失败" },
      { status: 500 }
    );
  }
}

// POST /api/enterprise/assets - 创建资产
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);

    // 生成资产编号（如果未提供）
    if (!body.assetNo) {
      const timestamp = Date.now().toString().slice(-8);
      body.assetNo = `AST${timestamp}`;
    }

    // 设置创建者
    if (!body.createdBy) {
      body.createdBy = "asset_admin";
    }

    const asset = await assetManager.create(body);
    return NextResponse.json({ success: true, asset });
  } catch (error) {
    console.error("[Assets API] Create error:", error);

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

    // 处理数据库唯一约束错误
    if (error instanceof Error && error.message.includes("duplicate key")) {
      if (error.message.includes("asset_no")) {
        return NextResponse.json(
          { success: false, error: "该资产编号已被使用，请更换编号" },
          { status: 400 }
        );
      }
    }

    const errorMessage = error instanceof Error ? error.message : "创建资产失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
