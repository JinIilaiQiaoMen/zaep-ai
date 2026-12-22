import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
import { createKnowledgeVectorStore } from "@/lib/rag/knowledge-store";

/**
 * 知识库文档向量化内容（/api/knowledge-bases/documents/[id]/vectorized）
 * 文档元数据读 PostgreSQL documents，chunk 读 rag_vectors（collection = knowledge）。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const document = await documentManager.getDocumentById(id);
    if (!document) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const vectorStore = createKnowledgeVectorStore();
    const allVectors = await vectorStore.getAll();
    const documentVectors = allVectors.filter((vector) => {
      const metadata = vector.metadata as Record<string, any>;
      return (
        metadata.documentId === id ||
        (metadata.documentName && metadata.documentName === document.fileName)
      );
    });

    const chunks = documentVectors
      .slice()
      .sort((left, right) => {
        const leftIndex = Number((left.metadata as Record<string, any>).chunkIndex ?? 0);
        const rightIndex = Number((right.metadata as Record<string, any>).chunkIndex ?? 0);
        return leftIndex - rightIndex;
      })
      .map((vector, index) => {
        const metadata = vector.metadata as Record<string, any>;
        return {
          doc_id: metadata.documentId || id,
          content: vector.content,
          score: 0,
          chunkIndex: metadata.chunkIndex ?? index,
          totalChunks: metadata.totalChunks ?? documentVectors.length,
          metadata,
        };
      });

    return NextResponse.json({
      success: true,
      data: {
        document: {
          id: document.id,
          name: document.fileName.replace(/\.[^/.]+$/, ""),
          fileName: document.fileName,
          originalContent: document.content || "",
        },
        chunks,
        totalChunks: chunks.length,
      },
    });
  } catch (error: any) {
    console.error("[KB Vectorized] 失败:", error);
    return NextResponse.json(
      { error: "获取向量化内容失败", details: error?.message },
      { status: 500 },
    );
  }
}
