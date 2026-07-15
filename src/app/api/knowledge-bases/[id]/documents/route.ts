import { NextRequest, NextResponse } from "next/server";
import { documentManager, knowledgeBaseManager } from "@/storage/database";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");

function readJSONDocuments(): any[] {
  try {
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[KB Documents List] Read JSON error:", error);
  }
  return [];
}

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

    // 获取文档列表
    let documents = await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId);

    // 如果数据库为空，从 JSON 文件兜底加载
    if (!documents || documents.length === 0) {
      const jsonDocs = readJSONDocuments();
      documents = jsonDocs
        .filter((d: any) => d.knowledgeBaseId === knowledgeBaseId)
        .map((d: any) => ({
          id: d.id,
          fileName: d.fileName || d.name,
          fileType: d.fileType,
          fileSize: d.fileSize || d.size,
          status: "analyzed",
          uploadedBy: d.uploadedBy,
          uploadedAt: d.createdAt || d.uploadedAt,
          metadata: {
            matchScore: d.matchScore,
            totalChunks: d.totalChunks,
            vectorizedChunks: d.vectorizedChunks,
          },
        }));
    }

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
