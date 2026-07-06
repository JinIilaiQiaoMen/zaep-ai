import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

function readJSONFile(filePath: string): any {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(content);
    }
  } catch (e) {
    console.error(`读取文件失败 ${filePath}:`, e);
  }
  return [];
}

function calcSimilarity(text: string, query: string): number {
  if (!text || !query) return 0;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  
  if (lowerText.includes(lowerQuery)) {
    return 0.9;
  }
  
  const queryWords = lowerQuery.split(/\s+/).filter(w => w.length > 0);
  if (queryWords.length === 0) return 0;
  
  let matchCount = 0;
  for (const word of queryWords) {
    if (lowerText.includes(word)) {
      matchCount++;
    }
  }
  
  return matchCount / queryWords.length * 0.7;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { query, limit = 10 } = await request.json();
    const { id: kbId } = await params;

    if (!query || query.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: "请输入搜索关键词" },
        { status: 400 }
      );
    }

    const docsFile = path.join(process.cwd(), "data", "knowledge_documents.json");
    const allDocs = readJSONFile(docsFile);
    
    const kbDocs = Array.isArray(allDocs)
      ? allDocs.filter((doc: any) => 
          doc.knowledgeBaseId === kbId || 
          doc.tableName === kbId ||
          doc.kbId === kbId
        )
      : [];

    const results = kbDocs
      .map((doc: any) => {
        const content = doc.fullContent || doc.content || "";
        const title = doc.name || doc.fileName || "未命名文档";
        const similarity = Math.max(
          calcSimilarity(title, query),
          calcSimilarity(content, query)
        );
        
        let contentPreview = "";
        if (content) {
          const lowerContent = content.toLowerCase();
          const lowerQuery = query.toLowerCase();
          const idx = lowerContent.indexOf(lowerQuery);
          if (idx >= 0) {
            const start = Math.max(0, idx - 50);
            const end = Math.min(content.length, idx + query.length + 100);
            contentPreview = content.substring(start, end);
            if (start > 0) contentPreview = "..." + contentPreview;
            if (end < content.length) contentPreview = contentPreview + "...";
          } else {
            contentPreview = content.substring(0, 200);
          }
        }
        
        return {
          id: doc.id,
          title,
          content: contentPreview || content,
          similarity,
          fileName: doc.fileName,
          fileType: doc.fileType,
        };
      })
      .filter((r: any) => r.similarity > 0.1)
      .sort((a: any, b: any) => b.similarity - a.similarity)
      .slice(0, limit);

    return NextResponse.json({
      success: true,
      results,
    });
  } catch (error) {
    console.error("知识库搜索失败:", error);
    return NextResponse.json(
      { success: false, error: "知识库搜索失败" },
      { status: 500 }
    );
  }
}
