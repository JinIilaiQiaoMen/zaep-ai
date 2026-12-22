import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
import { createKnowledgeVectorStore } from "@/lib/rag/knowledge-store";
import { documentMetadata, toLegacyDocument } from "@/lib/rag/knowledge-document-view";

// GET: 获取单个文档详情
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
    return NextResponse.json({ success: true, document: toLegacyDocument(document) });
  } catch (error) {
    console.error("[Knowledge Document] GET 失败:", error);
    return NextResponse.json({ success: false, error: "获取文档失败" }, { status: 500 });
  }
}

// PUT: 更新文档内容
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await parseBody(request);
    const { name, content } = body;
    // fileName 可单独指定：修复历史迁移把 fileName 写成 "true" 的脏数据时，
    // 需要保留原扩展名，而 name 只用于展示标题
    const fileName = body.fileName ? String(body.fileName) : undefined;

    const document = await documentManager.getDocumentById(id);
    if (!document) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const metadata = documentMetadata(document);
    const updated = await documentManager.updateDocument(id, {
      ...(fileName
        ? { fileName }
        : name
          ? { fileName: String(name) }
          : {}),
      ...(content !== undefined
        ? {
            content: String(content),
            fileSize: Buffer.byteLength(String(content), "utf8"),
          }
        : {}),
      metadata: {
        ...metadata,
        ...(name ? { name: String(name) } : {}),
      },
    });

    if (!updated) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: "文档已更新",
      document: toLegacyDocument(updated),
    });
  } catch (error) {
    console.error("[Knowledge Document] PUT 失败:", error);
    return NextResponse.json({ success: false, error: "更新文档失败" }, { status: 500 });
  }
}

// DELETE: 删除文档（同时清理向量）
export async function DELETE(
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
    await vectorStore.deleteByDocumentId(id);
    await documentManager.deleteDocument(id);

    return NextResponse.json({ success: true, message: "文档已删除" });
  } catch (error) {
    console.error("[Knowledge Document] DELETE 失败:", error);
    return NextResponse.json({ success: false, error: "删除文档失败" }, { status: 500 });
  }
}
