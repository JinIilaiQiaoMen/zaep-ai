import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { knowledgeBaseManager, documentManager } from "@/storage/database";
import { EmbeddingUnavailableError, embedText } from "@/lib/rag/embedding-service";
import {
  buildKnowledgeVectorId,
  createKnowledgeVector,
  createKnowledgeVectorStore,
  splitKnowledgeTextIntoChunks,
} from "@/lib/rag/knowledge-store";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * POST /api/knowledge-bases/add-document - 添加文档到知识库
 *
 * 迁移后不再调用内部 HTTP 客户端：文本/URL 直接向量化写 PostgreSQL
 * rag_vectors，文档记录写 documents 表；embedding 不可用返回 503。
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { knowledgeBaseId, type, content, uploadedBy } = body;

    if (!knowledgeBaseId || !type || !content) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    if (type !== "text" && type !== "url") {
      return NextResponse.json(
        { error: "不支持的文档类型，仅支持 text 和 url" },
        { status: 400 },
      );
    }

    const kb = await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId);
    if (!kb) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    let text = String(content);
    let fileName = "文本文档";
    if (type === "url") {
      fileName = String(content);
      let fetched: Response;
      try {
        fetched = await fetch(String(content), { signal: AbortSignal.timeout(30000) });
      } catch (error) {
        return NextResponse.json(
          { error: "无法获取 URL 内容", details: errorMessage(error) },
          { status: 502 },
        );
      }
      if (!fetched.ok) {
        return NextResponse.json(
          { error: "无法获取 URL 内容（HTTP " + String(fetched.status) + "）" },
          { status: 502 },
        );
      }
      text = await fetched.text();
    }

    if (!text.trim()) {
      return NextResponse.json({ error: "文档内容为空" }, { status: 400 });
    }

    // 1. 业务记录先落库（PG 权威来源），后续失败补偿删除
    const document = await documentManager.createDocument({
      fileName,
      filePath: type === "url" ? "knowledge://url" : "knowledge://text",
      fileType: type,
      fileSize: Buffer.byteLength(text, "utf8"),
      content: text.substring(0, 5000),
      status: "analyzed",
      knowledgeBaseId,
      uploadedBy: uploadedBy || "CEO",
      metadata: { sourceType: type, vectorCollection: "knowledge" },
    });

    // 2. 向量化 + 写 PostgreSQL
    const vectorStore = createKnowledgeVectorStore();
    const vectors = [];
    try {
      const chunks = splitKnowledgeTextIntoChunks(text);
      for (let index = 0; index < chunks.length; index++) {
        const values = await embedText(chunks[index]);
        vectors.push(
          createKnowledgeVector({
            id: buildKnowledgeVectorId(document.id, index),
            content: chunks[index],
            values,
            documentId: document.id,
            documentName: fileName,
            chunkIndex: index,
            totalChunks: chunks.length,
            knowledgeBaseId,
            extraMetadata: { sourceType: type, createdAt: new Date().toISOString() },
          }),
        );
      }
      if (vectors.length === 0) {
        throw new Error("未能生成任何向量");
      }
      await vectorStore.addAll(vectors);
    } catch (error) {
      await vectorStore.deleteByDocumentId(document.id).catch(() => undefined);
      await documentManager.deleteDocument(document.id).catch(() => undefined);
      if (error instanceof EmbeddingUnavailableError) {
        return NextResponse.json(
          { error: "向量化服务暂不可用，请检查 Ollama 是否运行" },
          { status: 503 },
        );
      }
      throw error;
    }

    // 3. AI 匹配度分析属于旁路能力：失败只记录日志，不影响已落库的文档/向量
    let matchData = {
      matchScore: 50,
      matchReason: "未进行分析",
      analysis: "",
      recommendation: "不确定",
    };
    try {
      const analyzeResponse = await fetch(
        request.nextUrl.origin + "/api/knowledge-bases/analyze-match",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            knowledgeBaseId,
            documentContent: text,
            documentType: type,
            documentTitle: type === "url" ? String(content) : "文本文档",
          }),
        },
      );
      if (analyzeResponse.ok) {
        const analyzeResult = await analyzeResponse.json();
        if (analyzeResult.success && analyzeResult.data) {
          matchData = {
            matchScore: analyzeResult.data.matchScore || 50,
            matchReason: analyzeResult.data.matchReason || "未提供说明",
            analysis: analyzeResult.data.analysis || "",
            recommendation: analyzeResult.data.recommendation || "不确定",
          };
        }
      }
    } catch (analyzeError) {
      console.error("Failed to analyze document match:", analyzeError);
    }

    await knowledgeBaseManager.updateDocumentCount(knowledgeBaseId, 1);

    return NextResponse.json({
      success: true,
      docIds: vectors.map((vector) => vector.id),
      matchAnalysis: matchData,
    });
  } catch (error: any) {
    if (error instanceof EmbeddingUnavailableError) {
      return NextResponse.json(
        { error: "向量化服务暂不可用，请检查 Ollama 是否运行" },
        { status: 503 },
      );
    }
    console.error("Failed to add document:", error);
    return NextResponse.json(
      { success: false, error: "添加文档失败", details: errorMessage(error) },
      { status: 500 },
    );
  }
}
