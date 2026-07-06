import { NextRequest } from "next/server";
import { knowledgeBaseManager } from "@/storage/database";
import { successResponse, errorResponse, withErrorHandler } from "@/lib/api-response";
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
    console.error("[KB Search] Read JSON error:", error);
  }
  return [];
}

interface SearchDocumentResult {
  id: string;
  fileName: string;
  fileType: string | null;
  fileSize: number | null;
  status: string;
  knowledgeBaseId: string;
  uploadedBy: string;
  uploadedAt: Date;
  content: string | null;
  metadata: Record<string, unknown> | null;
}

/**
 * POST /api/knowledge-bases/search - 全文搜索文档
 * 支持搜索文档名和内容
 */
export const POST = withErrorHandler(async (request: NextRequest) => {
  const { query, knowledgeBaseId, limit = 20, mode = "keyword" } = await request.json();

  if (!query || query.trim().length === 0) {
    return errorResponse("请输入搜索关键词", 400);
  }

  // 如果指定了知识库ID，验证知识库是否存在
  if (knowledgeBaseId) {
    const kb = await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId);
    if (!kb) {
      return errorResponse("知识库不存在", 404);
    }
  }

  let results: any[] = [];

  try {
    // 先从 JSON 文件读取（主要数据源）
    const jsonDocs = readJSONDocuments();
    const lowerQuery = query.toLowerCase();

    const filtered = jsonDocs.filter((doc: any) => {
      if (knowledgeBaseId && doc.knowledgeBaseId !== knowledgeBaseId) {
        return false;
      }
      const fileName = doc.fileName || doc.name || "";
      const content = doc.fullContent || doc.content || "";
      return (
        fileName.toLowerCase().includes(lowerQuery) ||
        content.toLowerCase().includes(lowerQuery)
      );
    });

    results = filtered.slice(0, limit).map((doc: any) => ({
      id: doc.id,
      fileName: doc.fileName || doc.name,
      fileType: doc.fileType || null,
      fileSize: doc.fileSize || doc.size || null,
      status: "analyzed",
      knowledgeBaseId: doc.knowledgeBaseId,
      uploadedBy: doc.uploadedBy || "user",
      uploadedAt: new Date(doc.createdAt || doc.uploadedAt),
      content: doc.fullContent || doc.content || null,
      metadata: doc.metadata || null,
      _score: calculateMatchScore(doc, query),
    }));

    results.sort((a: any, b: any) => (b._score || 0) - (a._score || 0));
  } catch (error) {
    console.error("[KB Search] JSON search error:", error);
  }

  // 高亮搜索关键词
  const resultsArray = Array.isArray(results) ? results : [];
  const highlightedResults = resultsArray.map((doc: any) => ({
    ...doc,
    fileName: highlightText(doc.fileName, query),
    contentPreview: doc.content
      ? highlightText(doc.content.substring(0, 500), query)
      : null,
    matchScore: doc._score || calculateMatchScore(doc, query),
  }));

  return successResponse(
    {
      query,
      count: resultsArray.length,
      data: highlightedResults,
    },
    "搜索成功"
  );
});

/**
 * 计算简单的匹配分数
 */
function calculateMatchScore(doc: any, query: string): number {
  const lowerQuery = query.toLowerCase();
  const fileName = (doc.fileName || doc.name || "").toLowerCase();
  const content = (doc.fullContent || doc.content || "").toLowerCase();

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

/**
 * 高亮文本中的关键词
 */
function highlightText(text: string, query: string): string {
  if (!text) return "";
  const regex = new RegExp(`(${query})`, "gi");
  return text.replace(regex, '<mark class="bg-yellow-200 dark:bg-yellow-800">$1</mark>');
}
