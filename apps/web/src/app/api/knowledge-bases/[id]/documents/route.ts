import { NextRequest, NextResponse } from "next/server";
import { documentManager, knowledgeBaseManager } from "@/storage/database";

/**
 * GET /api/knowledge-bases/[id]/documents - 获取知识库的文档列表
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: knowledgeBaseId } = await params;

    // 验证知识库是否存在（宽松处理：不存在时返回空列表而非404）
    const kb = await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId);
    if (!kb) {
      return NextResponse.json({
        success: true,
        data: [],
        warning: "知识库不存在，返回空文档列表",
      });
    }

    // 文档只以 PostgreSQL 为权威来源，查询失败必须抛错（由外层返回 500），不再回退本地 JSON
    const documents = await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId);

    return NextResponse.json({
      success: true,
      data: documents.map((doc: any) => ({
        id: doc.id,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        status: doc.status,
        uploadedBy: doc.uploadedBy,
        uploadedAt: doc.uploadedAt,
        tags: (doc.metadata as any)?.tags || [],
        matchScore: (doc.metadata as any)?.matchScore,
        matchReason: (doc.metadata as any)?.matchReason,
        analysis: (doc.metadata as any)?.analysis,
        recommendation: (doc.metadata as any)?.recommendation,
        docId: (doc.metadata as any)?.docId,
        totalChunks: (doc.metadata as any)?.totalChunks,
        vectorizedChunks: (doc.metadata as any)?.vectorizedChunks,
      })),
    });
  } catch (error: any) {
    console.error("Failed to fetch documents:", error);
    return NextResponse.json(
      { error: "获取文档列表失败", details: error.message },
      { status: 500 }
    );
  }
}
