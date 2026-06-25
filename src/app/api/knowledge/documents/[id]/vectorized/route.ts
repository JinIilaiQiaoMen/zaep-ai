import { NextRequest, NextResponse } from "next/server";
import { KnowledgeClient, Config } from "@/lib/coze-compat";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.env.COZE_WORKSPACE_PATH || "/workspace/projects", "data", "knowledge_documents.json");

// 获取文档的向量化chunks
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    // 读取文档记录
    let docRecord: any = null;
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      const documents = JSON.parse(data);
      docRecord = documents.find((d: any) => d.id === id);
    }

    if (!docRecord) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    // 使用文档ID作为查询来搜索相关的chunks
    const config = new Config();
    const client = new KnowledgeClient(config);

    // 尝试通过文档内容的前几个词来搜索相关chunks
    const searchContent = docRecord.content?.substring(0, 100) || docRecord.name;
    
// // console.log("[Vectorized Chunks] Searching for:", searchContent);
    
    const searchResponse = await client.search(
      searchContent,
      [docRecord.tableName || "coze_doc_knowledge"],
      10,  // topK
      0.0  // minScore
    );

    console.log("[Vectorized Chunks] Search response:", {
      code: searchResponse.code,
      chunksCount: searchResponse.chunks?.length,
    });

    if (searchResponse.code === 0) {
      // 过滤出属于该文档的chunks（通过doc_id匹配）
      const docChunks = (searchResponse.chunks || []).filter(
        (chunk: { doc_id?: string }) => chunk.doc_id === id
      );

      return NextResponse.json({
        success: true,
        document: {
          id: docRecord.id,
          name: docRecord.name,
          fileName: docRecord.fileName,
          originalContent: docRecord.content || "",
        },
        chunks: docChunks.length > 0 ? docChunks : (searchResponse.chunks || []),
        totalChunks: docChunks.length > 0 ? docChunks.length : (searchResponse.chunks?.length || 0),
      });
    } else {
      return NextResponse.json({
        success: false,
        error: searchResponse.msg || "获取向量化内容失败",
        document: {
          id: docRecord.id,
          name: docRecord.name,
          fileName: docRecord.fileName,
          originalContent: docRecord.content || "",
        },
        chunks: [],
      });
    }
  } catch (error) {
    console.error("[Vectorized Chunks] Error:", error);
    return NextResponse.json({ 
      error: "获取向量化内容失败",
      details: error instanceof Error ? error.message : "未知错误"
    }, { status: 500 });
  }
}
