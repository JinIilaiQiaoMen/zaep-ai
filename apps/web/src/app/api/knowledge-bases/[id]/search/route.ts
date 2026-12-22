import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";

/**
 * POST /api/knowledge-bases/[id]/search - 知识库内搜索
 * 迁移后只读 PostgreSQL documents 表，不再读 data/knowledge_documents.json。
 */

function calcSimilarity(text: string, query: string): number {
  if (!text || !query) return 0;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();

  if (lowerText.includes(lowerQuery)) {
    return 0.9;
  }

  const queryWords = lowerQuery.split(/\s+/).filter((word) => word.length > 0);
  if (queryWords.length === 0) return 0;

  let matchCount = 0;
  for (const word of queryWords) {
    if (lowerText.includes(word)) {
      matchCount++;
    }
  }

  return (matchCount / queryWords.length) * 0.7;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { query, limit = 10 } = await parseBody(request);
    const { id: kbId } = await params;

    if (!query || String(query).trim().length === 0) {
      return NextResponse.json(
        { success: false, error: "请输入搜索关键词" },
        { status: 400 },
      );
    }

    const documents = await documentManager.getDocumentsByKnowledgeBaseId(kbId);
    const maxResults = Number(limit) > 0 ? Number(limit) : 10;
    const searchQuery = String(query);

    const results = documents
      .map((document) => {
        const content = document.content || "";
        const title = document.fileName || "未命名文档";
        const similarity = Math.max(
          calcSimilarity(title, searchQuery),
          calcSimilarity(content, searchQuery),
        );

        let contentPreview = "";
        if (content) {
          const lowerContent = content.toLowerCase();
          const lowerQuery = searchQuery.toLowerCase();
          const index = lowerContent.indexOf(lowerQuery);
          if (index >= 0) {
            const start = Math.max(0, index - 50);
            const end = Math.min(content.length, index + searchQuery.length + 100);
            contentPreview = content.substring(start, end);
            if (start > 0) contentPreview = "..." + contentPreview;
            if (end < content.length) contentPreview = contentPreview + "...";
          } else {
            contentPreview = content.substring(0, 200);
          }
        }

        return {
          id: document.id,
          title,
          content: contentPreview || content,
          similarity,
          fileName: document.fileName,
          fileType: document.fileType,
        };
      })
      .filter((result) => result.similarity > 0.1)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, maxResults);

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error("知识库搜索失败:", error);
    return NextResponse.json(
      { success: false, error: "知识库搜索失败" },
      { status: 500 },
    );
  }
}
