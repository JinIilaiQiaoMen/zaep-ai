import { NextRequest, NextResponse } from "next/server";
import { dataSourceManager } from "@/storage/database/dataSourceManager";
import { S3Storage } from "@/lib/coze-compat";

/**
 * GET /api/data-sources/[id]
 * 获取单个数据源详情
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const dataSource = await dataSourceManager.getById(id);

    if (!dataSource) {
      return NextResponse.json(
        { success: false, error: "数据源不存在" },
        { status: 404 }
      );
    }

    // 如果数据不在数据库中，从对象存储读取
    if (!dataSource.data && dataSource.filePath) {
      const storage = new S3Storage({
        endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
        accessKey: "",
        secretKey: "",
        bucketName: process.env.COZE_BUCKET_NAME,
        region: "cn-beijing",
      });

      const fileBuffer = await storage.readFile({ fileKey: dataSource.filePath });
      
      // 根据文件类型解析
      if (dataSource.fileType === "csv") {
        const content = fileBuffer.toString("utf-8");
        // 简单解析返回
        return NextResponse.json({
          success: true,
          data: {
            ...dataSource,
            rawContent: content.substring(0, 10000), // 只返回前10000字符预览
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: dataSource,
    });
  } catch (error) {
    console.error("[DataSource API] GET error:", error);
    return NextResponse.json(
      { success: false, error: "获取数据源失败" },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/data-sources/[id]
 * 删除数据源
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    // 获取数据源信息
    const dataSource = await dataSourceManager.getById(id);
    if (!dataSource) {
      return NextResponse.json(
        { success: false, error: "数据源不存在" },
        { status: 404 }
      );
    }

    // 删除对象存储中的文件
    if (dataSource.filePath) {
      try {
        const storage = new S3Storage({
          endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
          accessKey: "",
          secretKey: "",
          bucketName: process.env.COZE_BUCKET_NAME,
          region: "cn-beijing",
        });
        await storage.deleteFile({ fileKey: dataSource.filePath });
      } catch (e) {
        console.warn("[DataSource API] Failed to delete file from storage:", e);
      }
    }

    // 删除数据库记录
    await dataSourceManager.delete(id);

    return NextResponse.json({
      success: true,
      message: "数据源已删除",
    });
  } catch (error) {
    console.error("[DataSource API] DELETE error:", error);
    return NextResponse.json(
      { success: false, error: "删除数据源失败" },
      { status: 500 }
    );
  }
}
