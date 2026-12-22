import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
import { createKnowledgeVectorStore } from "@/lib/rag/knowledge-store";
import { documentMetadata, toLegacyDocument } from "@/lib/rag/knowledge-document-view";

/**
 * 知识库文档清单（/api/knowledge/documents）
 *
 * PostgreSQL documents 表是唯一权威来源；不再读写 data/knowledge_documents.json。
 * 查询/写入失败必须返回 5xx，禁止回退本地 JSON 或返回空列表冒充成功。
 */

// GET: 获取文档列表
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tableName = searchParams.get("tableName");
    const knowledgeBaseId = searchParams.get("knowledgeBaseId");

    const documents = knowledgeBaseId
      ? await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId)
      : await documentManager.getAllDocuments();

    let filtered = documents;
    if (tableName) {
      filtered = filtered.filter((document) => {
        const metadata = documentMetadata(document);
        return (metadata.tableName || "coze_doc_knowledge") === tableName;
      });
    }

    const result = filtered.map(toLegacyDocument);
    return NextResponse.json({
      success: true,
      documents: result,
      total: result.length,
    });
  } catch (error) {
    console.error("[Knowledge Documents] GET 失败:", error);
    return NextResponse.json({ success: false, error: "获取文档列表失败" }, { status: 500 });
  }
}

// POST: 添加文档记录
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { name, fileName, fileType, size, tableName, knowledgeBaseId, content } = body;

    if (!name || !fileName) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    const document = await documentManager.createDocument({
      fileName: String(fileName),
      filePath: body.filePath ? String(body.filePath) : "knowledge://documents",
      fileType: String(fileType || "unknown").substring(0, 20),
      fileSize: Number(size) || 0,
      content: content ? String(content) : "",
      status: "analyzed",
      knowledgeBaseId: knowledgeBaseId ? String(knowledgeBaseId) : undefined,
      uploadedBy: body.uploadedBy ? String(body.uploadedBy) : "user",
      metadata: {
        name: String(name),
        tableName: tableName ? String(tableName) : "coze_doc_knowledge",
        vectorCollection: "knowledge",
      },
    });

    return NextResponse.json({ success: true, document: toLegacyDocument(document) });
  } catch (error) {
    console.error("[Knowledge Documents] POST 失败:", error);
    return NextResponse.json({ success: false, error: "添加文档记录失败" }, { status: 500 });
  }
}

// DELETE: 删除文档记录（同时清理该文档的向量）
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const docId = searchParams.get("id");

    if (!docId) {
      return NextResponse.json({ error: "缺少文档ID" }, { status: 400 });
    }

    const document = await documentManager.getDocumentById(docId);
    if (!document) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const vectorStore = createKnowledgeVectorStore();
    await vectorStore.deleteByDocumentId(docId);
    await documentManager.deleteDocument(docId);

    return NextResponse.json({ success: true, message: "文档记录已删除" });
  } catch (error) {
    console.error("[Knowledge Documents] DELETE 失败:", error);
    return NextResponse.json({ success: false, error: "删除文档记录失败" }, { status: 500 });
  }
}