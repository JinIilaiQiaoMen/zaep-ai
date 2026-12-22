import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { documentManager, knowledgeBaseManager, type Document } from "@/storage/database";
import { successResponse, errorResponse, withErrorHandler } from "@/lib/api-response";

/**
 * POST /api/knowledge-bases/search - 全文搜索文档
 *
 * 迁移后文档只从 PostgreSQL documents 表读取，不再读 data/knowledge_documents.json。
 */

interface SearchDocumentResult {
  id: string;
  fileName: string;
  fileType: string | null;
  fileSize: number | null;
  status: string;
  knowledgeBaseId: string | null;
  uploadedBy: string;
  uploadedAt: Date;
  content: string | null;
  metadata: Record<string, unknown> | null;
}

function calculateMatchScore(document: Document, query: string): number {
  const lowerQuery = query.toLowerCase();
  const fileName = document.fileName.toLowerCase();
  const content = (document.content || "").toLowerCase();

  let score = 0;
  if (fileName.includes(lowerQuery)) {
    score += 50;
  }
  if (content.includes(lowerQuery)) {
    const occurrences = content.split(lowerQuery).length - 1;
    score += Math.min(occurrences * 10, 50);
  }
  return score;
}

function highlightText(text: string, query: string): string {
  if (!text) return "";
  const regex = new RegExp("(" + query.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&") + ")", "gi");
  return text.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-800">$1</mark>');
}

export const POST = withErrorHandler(async (request: NextRequest) => {
  const { query, knowledgeBaseId, limit = 20 } = await parseBody(request);

  if (!query || String(query).trim().length === 0) {
    return errorResponse("请输入搜索关键词", 400);
  }

  if (knowledgeBaseId) {
    const kb = await knowledgeBaseManager.getKnowledgeBaseById(String(knowledgeBaseId));
    if (!kb) {
      return errorResponse("知识库不存在", 404);
    }
  }

  const documents = knowledgeBaseId
    ? await documentManager.getDocumentsByKnowledgeBaseId(String(knowledgeBaseId))
    : await documentManager.getAllDocuments();

  const lowerQuery = String(query).toLowerCase();
  const filtered = documents.filter((document) => {
    const fileName = document.fileName || "";
    const content = document.content || "";
    return (
      fileName.toLowerCase().includes(lowerQuery) ||
      content.toLowerCase().includes(lowerQuery)
    );
  });

  const maxResults = Number(limit) > 0 ? Number(limit) : 20;
  const results: SearchDocumentResult[] = filtered.slice(0, maxResults).map((document) => ({
    id: document.id,
    fileName: document.fileName,
    fileType: document.fileType || null,
    fileSize: document.fileSize || null,
    status: document.status,
    knowledgeBaseId: document.knowledgeBaseId,
    uploadedBy: document.uploadedBy,
    uploadedAt: document.uploadedAt,
    content: document.content || null,
    metadata: (document.metadata as Record<string, unknown> | null) ?? null,
  }));

  results.sort(
    (left, right) =>
      calculateMatchScore(
        documents.find((item) => item.id === right.id) as Document,
        String(query),
      ) -
      calculateMatchScore(
        documents.find((item) => item.id === left.id) as Document,
        String(query),
      ),
  );

  const highlightedResults = results.map((document) => ({
    ...document,
    fileName: highlightText(document.fileName, String(query)),
    contentPreview: document.content
      ? highlightText(document.content.substring(0, 500), String(query))
      : null,
    matchScore: calculateMatchScore(
      documents.find((item) => item.id === document.id) as Document,
      String(query),
    ),
  }));

  return successResponse(
    {
      query,
      count: results.length,
      data: highlightedResults,
    },
    "搜索成功",
  );
});
