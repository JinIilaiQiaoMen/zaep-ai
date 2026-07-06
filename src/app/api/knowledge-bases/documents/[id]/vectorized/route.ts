import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");
const VECTOR_STORE_FILE = path.join(process.cwd(), "data", "knowledge_vectors.json");

function readJSONFile(filePath: string): any[] {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[KB Vectorized] Read file error:", error);
  }
  return [];
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const documents = readJSONFile(DOCUMENTS_FILE);
    const docRecord = documents.find((d: any) => d.id === id);

    if (!docRecord) {
      return NextResponse.json({ error: "文档不存在" }, { status: 404 });
    }

    const vectorStore = readJSONFile(VECTOR_STORE_FILE);

    const docChunks = vectorStore.filter((v: any) =>
      v.documentId === id || v.docId === id || v.documentName === docRecord.fileName || v.documentName === docRecord.name
    );

    const chunks = docChunks.map((v: any, index: number) => ({
      doc_id: v.docId || v.documentId || id,
      content: v.content,
      score: 0,
      chunkIndex: v.chunkIndex ?? index,
      totalChunks: v.totalChunks ?? docChunks.length,
      embedding: v.embedding,
      metadata: v.metadata,
    }));

    return NextResponse.json({
      success: true,
      data: {
        document: {
          id: docRecord.id,
          name: docRecord.name,
          fileName: docRecord.fileName,
          originalContent: docRecord.content || docRecord.fullContent || "",
        },
        chunks,
        totalChunks: chunks.length,
      },
    });
  } catch (error: any) {
    console.error("[KB Vectorized] Error:", error);
    return NextResponse.json(
      { error: "获取向量化内容失败", details: error.message },
      { status: 500 }
    );
  }
}
