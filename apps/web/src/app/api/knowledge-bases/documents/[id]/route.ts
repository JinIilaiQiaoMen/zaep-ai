import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: documentId } = await params;

    // 文档只以 PostgreSQL 为权威来源，查询失败必须抛错（由外层返回 500），不再回退本地 JSON
    const doc: any = await documentManager.getDocumentById(documentId);

    if (!doc) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const result = {
      id: doc.id,
      fileName: doc.fileName || doc.name,
      name: doc.name || doc.fileName,
      fileType: doc.fileType,
      fileSize: doc.fileSize || doc.size,
      status: doc.status || "analyzed",
      content: doc.content || doc.fullContent || "",
      fullContent: doc.fullContent || doc.content || "",
      knowledgeBaseId: doc.knowledgeBaseId,
      uploadedBy: doc.uploadedBy,
      uploadedAt: doc.uploadedAt || doc.createdAt,
      createdAt: doc.createdAt || doc.uploadedAt,
      updatedAt: doc.updatedAt,
      totalChunks: doc.totalChunks || 0,
      vectorizedChunks: doc.vectorizedChunks || 0,
      metadata: doc.metadata || {},
    };

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error("Failed to get document detail:", error);
    return NextResponse.json(
      { error: "获取文档详情失败", details: error.message },
      { status: 500 }
    );
  }
}
