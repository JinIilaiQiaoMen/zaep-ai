import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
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

function isEmbeddingFailure(error: unknown): boolean {
  return error instanceof EmbeddingUnavailableError;
}

function embeddingUnavailableResponse(): NextResponse {
  return NextResponse.json(
    { error: "向量化服务暂不可用，请检查 Ollama 是否运行" },
    { status: 503 },
  );
}

// GET: 搜索知识库（PostgreSQL rag_vectors，collection = knowledge）
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const topK = parseInt(searchParams.get("topK") || "5", 10);
    const minScore = parseFloat(searchParams.get("minScore") || "0.0");
    const knowledgeBaseId = searchParams.get("knowledgeBaseId") || undefined;

    if (!query) {
      return NextResponse.json({ error: "请提供搜索查询" }, { status: 400 });
    }

    let queryEmbedding: number[];
    try {
      queryEmbedding = await embedText(query);
    } catch (error) {
      if (isEmbeddingFailure(error)) return embeddingUnavailableResponse();
      throw error;
    }

    const vectorStore = createKnowledgeVectorStore();
    const results = await vectorStore.search(
      queryEmbedding,
      Number.isFinite(topK) && topK > 0 ? topK : 5,
      Number.isFinite(minScore) ? minScore : 0,
      knowledgeBaseId ? { knowledgeBaseId } : undefined,
    );

    return NextResponse.json({
      success: true,
      results: results.map((item) => ({
        id: item.chunk.metadata.documentId,
        content: item.chunk.content,
        score: item.score,
        documentName: item.chunk.metadata.documentName,
      })),
    });
  } catch (error) {
    console.error("[Knowledge] 搜索失败:", error);
    return NextResponse.json({ error: "搜索失败" }, { status: 500 });
  }
}

interface KnowledgeSource {
  text: string;
  name: string;
  sourceType: "text" | "url";
  sourceUrl?: string;
}

// POST: 添加文档到知识库（文档记录 + 向量均以 PostgreSQL 为权威来源）
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { content, url, documents, documentName, knowledgeBaseId, uploadedBy } = body;

    if (!content && !url && !documents) {
      return NextResponse.json({ error: "请提供内容、URL或文档列表" }, { status: 400 });
    }

    const sources: KnowledgeSource[] = [];

    if (content) {
      sources.push({ text: String(content), name: documentName || "文本文档", sourceType: "text" });
    }

    if (Array.isArray(documents)) {
      for (const doc of documents) {
        if (doc && doc.content) {
          sources.push({
            text: String(doc.content),
            name: doc.name || "文档",
            sourceType: "text",
          });
        }
      }
    }

    if (url) {
      let response: Response;
      try {
        response = await fetch(String(url), { signal: AbortSignal.timeout(30000) });
      } catch (error) {
        console.error("[Knowledge] 获取 URL 内容失败:", error);
        return NextResponse.json({ error: "无法获取 URL 内容" }, { status: 502 });
      }
      if (!response.ok) {
        return NextResponse.json(
          { error: "无法获取 URL 内容（HTTP " + String(response.status) + "）" },
          { status: 502 },
        );
      }
      sources.push({
        text: await response.text(),
        name: documentName || String(url),
        sourceType: "url",
        sourceUrl: String(url),
      });
    }

    if (sources.length === 0) {
      return NextResponse.json({ error: "未能处理任何内容" }, { status: 400 });
    }

    const primary = sources[0];

    // 1. 先写业务记录：任何后续失败都会补偿删除，避免半截记录
    const document = await documentManager.createDocument({
      fileName: primary.name,
      filePath: primary.sourceType === "url" ? "knowledge://url" : "knowledge://text",
      fileType: primary.sourceType,
      fileSize: Buffer.byteLength(primary.text, "utf8"),
      content: primary.text,
      status: "analyzed",
      knowledgeBaseId: knowledgeBaseId || undefined,
      uploadedBy: uploadedBy || "user",
      metadata: {
        name: primary.name,
        sourceType: primary.sourceType,
        sourceUrl: primary.sourceUrl,
        vectorCollection: "knowledge",
      },
    });

    // 2. 向量化并写入 PostgreSQL；失败则回滚业务记录
    const vectorStore = createKnowledgeVectorStore();
    const vectors = [];
    try {
      for (const source of sources) {
        const chunks = splitKnowledgeTextIntoChunks(source.text);
        for (let index = 0; index < chunks.length; index++) {
          const chunk = chunks[index];
          const values = await embedText(chunk);
          vectors.push(
            createKnowledgeVector({
              id: buildKnowledgeVectorId(document.id, vectors.length),
              content: chunk,
              values,
              documentId: document.id,
              documentName: source.name,
              chunkIndex: index,
              totalChunks: chunks.length,
              knowledgeBaseId,
              extraMetadata: {
                sourceType: source.sourceType,
                sourceUrl: source.sourceUrl,
                createdAt: new Date().toISOString(),
              },
            }),
          );
        }
      }

      if (vectors.length === 0) {
        throw new Error("未能处理任何内容");
      }
      await vectorStore.addAll(vectors);
    } catch (error) {
      await vectorStore.deleteByDocumentId(document.id).catch((cleanupError) => {
        console.error("[Knowledge] 补偿删除向量失败:", cleanupError);
      });
      await documentManager.deleteDocument(document.id).catch((cleanupError) => {
        console.error("[Knowledge] 补偿删除文档记录失败:", cleanupError);
      });
      if (isEmbeddingFailure(error)) return embeddingUnavailableResponse();
      throw error;
    }

    return NextResponse.json({
      success: true,
      docIds: vectors.map((vector) => vector.id),
      document,
      message: "成功添加 " + String(vectors.length) + " 个文档片段到知识库",
    });
  } catch (error) {
    if (isEmbeddingFailure(error)) return embeddingUnavailableResponse();
    console.error("[Knowledge] 添加文档失败:", error);
    return NextResponse.json({ error: "服务器错误" }, { status: 500 });
  }
}

// DELETE: 删除文档（同时清理向量与文档记录）
export async function DELETE(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { docId } = body;

    if (!docId) {
      return NextResponse.json({ error: "请提供文档 ID" }, { status: 400 });
    }

    const vectorStore = createKnowledgeVectorStore();
    await vectorStore.deleteByDocumentId(String(docId));
    await documentManager.deleteDocument(String(docId));

    return NextResponse.json({ success: true, message: "文档已删除" });
  } catch (error) {
    console.error("[Knowledge] 删除文档失败:", error);
    return NextResponse.json({ error: "删除失败" }, { status: 500 });
  }
}
