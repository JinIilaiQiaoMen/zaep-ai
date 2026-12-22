import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { assetManager } from "@/storage/database";

// POST /api/enterprise/assets/scan - 扫码盘点
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { assetNo } = body;

    if (!assetNo) {
      return NextResponse.json(
        { success: false, error: "请提供资产编号" },
        { status: 400 }
      );
    }

    // 通过资产编号查询资产
    const assets = await assetManager.getAll();
    const asset = assets.find((a) => a.assetNo === assetNo);

    if (!asset) {
      return NextResponse.json(
        { success: false, error: "未找到该资产，请检查资产编号" },
        { status: 404 }
      );
    }

    // 更新资产的最后盘点时间（可以在 metadata 中记录）
    const updatedAsset = await assetManager.update(asset.id, {
      metadata: {
        ...((asset.metadata as Record<string, unknown>) || {}),
        lastInventoryAt: new Date().toISOString(),
        inventoryBy: "asset_admin",
      },
    });

    return NextResponse.json({
      success: true,
      asset: updatedAsset || asset,
      message: "盘点成功",
    });
  } catch (error) {
    console.error("[Assets Scan API] Error:", error);
    const errorMessage = error instanceof Error ? error.message : "扫码盘点失败";
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
