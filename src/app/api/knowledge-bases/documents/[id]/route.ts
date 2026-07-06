import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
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
    console.error("[KB Document Detail] Read JSON error:", error);
  }
  return [];
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: documentId } = await params;

    let doc: any = null;

    try {
      doc = await documentManager.getDocumentById(documentId);
    } catch (e) {
      // ignore
    }

    if (!doc) {
      const jsonDocs = readJSONDocuments();
      doc = jsonDocs.find((d: any) => d.id === documentId || d.docId === documentId);
    }

    if (!doc) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const result = {
      id: doc.id,
      fileName: doc.fileName || doc.name,
      name: doc.name || doc.fileName,
      fileType: doc.fileType,
      fileSize: doc.fileSize || doc.size,
      status: doc.status || "analyzed",
      content: doc.content || doc.fullContent || "",
      fullContent: doc.fullContent || doc.content || "",
      knowledgeBaseId: doc.knowledgeBaseId,
      uploadedBy: doc.uploadedBy,
      uploadedAt: doc.uploadedAt || doc.createdAt,
      createdAt: doc.createdAt || doc.uploadedAt,
      updatedAt: doc.updatedAt,
      totalChunks: doc.totalChunks || 0,
      vectorizedChunks: doc.vectorizedChunks || 0,
      metadata: doc.metadata || {},
    };

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error("Failed to get document detail:", error);
    return NextResponse.json(
      { error: "获取文档详情失败", details: error.message },
      { status: 500 }
    );
  }
}
