import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const DOCUMENTS_FILE = path.join(process.cwd(), "data", "knowledge_documents.json");
const VECTOR_STORE_FILE = path.join(process.cwd(), "data", "knowledge_vectors.json");

function ensureDataDir() {
  const dataDir = path.dirname(DOCUMENTS_FILE);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

function saveDocumentRecord(doc: any) {
  try {
    ensureDataDir();
    let documents: any[] = [];
    if (fs.existsSync(DOCUMENTS_FILE)) {
      const data = fs.readFileSync(DOCUMENTS_FILE, "utf-8");
      documents = JSON.parse(data);
    }
    documents.unshift(doc);
    fs.writeFileSync(DOCUMENTS_FILE, JSON.stringify(documents, null, 2));
  } catch (error) {
    console.error("[Knowledge] Save document record error:", error);
  }
}

function saveVectorStore(vectors: any[]) {
  try {
    ensureDataDir();
    fs.writeFileSync(VECTOR_STORE_FILE, JSON.stringify(vectors, null, 2));
  } catch (error) {
    console.error("[Knowledge] Save vector store error:", error);
  }
}

function loadVectorStore(): any[] {
  try {
    if (fs.existsSync(VECTOR_STORE_FILE)) {
      const data = fs.readFileSync(VECTOR_STORE_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("[Knowledge] Load vector store error:", error);
  }
  return [];
}

async function getEmbedding(text: string): Promise<number[] | null> {
  const embeddingApiUrl = process.env.EMBEDDING_API_URL || "http://localhost:11434";
  const embeddingModel = process.env.EMBEDDING_MODEL || "nomic-embed-text";
  
  try {
    const response = await fetch(`${embeddingApiUrl}/api/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: embeddingModel,
        prompt: text,
      }),
    });
    
    if (response.ok) {
      const data = await response.json();
      return data.embedding || null;
    } else {
      console.error("[Knowledge] Embedding API error:", response.status);
      return null;
    }
  } catch (error) {
    console.error("[Knowledge] Get embedding error:", error);
    return null;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  if (normA === 0 || normB === 0) return 0;
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// GET: 搜索知识库
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const topK = parseInt(searchParams.get("topK") || "5");
    const minScore = parseFloat(searchParams.get("minScore") || "0.0");

    if (!query) {
      return NextResponse.json(
        { error: "请提供搜索查询" },
        { status: 400 }
      );
    }

    const queryEmbedding = await getEmbedding(query);
    
    if (!queryEmbedding) {
      return NextResponse.json(
        { error: "向量化服务暂不可用，请检查 Ollama 是否运行" },
        { status: 503 }
      );
    }
    
    const vectorStore = loadVectorStore();
    
    const results = vectorStore
      .map((item) => {
        const similarity = cosineSimilarity(queryEmbedding, item.vector);
        return { ...item, score: similarity };
      })
      .filter((item) => item.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    console.log("[Knowledge] Search results count:", results.length);

    return NextResponse.json({
      success: true,
      results: results.map((item) => ({
        id: item.docId,
        content: item.content,
        score: item.score,
        documentName: item.documentName,
      })),
    });
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json({ error: "搜索失败" }, { status: 500 });
  }
}

// POST: 添加文档到知识库
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, content, url, documents, documentName } = body;

    if (!content && !url && !documents) {
      return NextResponse.json(
        { error: "请提供内容、URL或文档列表" },
        { status: 400 }
      );
    }

    const vectorStore = loadVectorStore();
    const newVectors: any[] = [];

    async function processContent(text: string, name: string) {
      const chunks = splitTextIntoChunks(text, 2000);
      
      for (const chunk of chunks) {
        const embedding = await getEmbedding(chunk);
        if (embedding) {
          const docId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
          newVectors.push({
            docId,
            content: chunk,
            documentName: name,
            vector: embedding,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    if (content) {
      await processContent(content, documentName || "文本文档");
    }

    if (documents) {
      for (const doc of documents) {
        if (doc.content) {
          await processContent(doc.content, doc.name || "文档");
        }
      }
    }

    if (url) {
      try {
        const response = await fetch(url);
        const text = await response.text();
        await processContent(text, documentName || url);
      } catch (error) {
        console.error("[Knowledge] Fetch URL error:", error);
        return NextResponse.json(
          { error: "无法获取 URL 内容" },
          { status: 500 }
        );
      }
    }

    if (newVectors.length > 0) {
      vectorStore.push(...newVectors);
      saveVectorStore(vectorStore);
      
      const docRecord = {
        id: Date.now().toString(),
        name: documentName || "知识库文档",
        fileName: url || "",
        fileType: url ? "url" : "text",
        size: content?.length || 0,
        createdAt: new Date().toISOString(),
        content: content || "",
        chunkCount: newVectors.length,
      };
      saveDocumentRecord(docRecord);
      
      return NextResponse.json({
        success: true,
        docIds: newVectors.map(v => v.docId),
        document: docRecord,
        message: `成功添加 ${newVectors.length} 个文档片段到知识库`,
      });
    }

    return NextResponse.json(
      { error: "未能处理任何内容" },
      { status: 500 }
    );
  } catch (error) {
    console.error("Knowledge API error:", error);
    return NextResponse.json({ error: "服务器错误" }, { status: 500 });
  }
}

function splitTextIntoChunks(text: string, maxTokens: number): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?。！？])\s+/);
  
  let currentChunk = "";
  for (const sentence of sentences) {
    if (currentChunk.length + sentence.length <= maxTokens) {
      currentChunk += (currentChunk ? " " : "") + sentence;
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }
      currentChunk = sentence;
    }
  }
  
  if (currentChunk) {
    chunks.push(currentChunk);
  }
  
  return chunks;
}

// DELETE: 删除文档
export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const { docId } = body;

    if (!docId) {
      return NextResponse.json(
        { error: "请提供文档 ID" },
        { status: 400 }
      );
    }

    let vectorStore = loadVectorStore();
    vectorStore = vectorStore.filter(v => v.docId !== docId);
    saveVectorStore(vectorStore);

    return NextResponse.json({
      success: true,
      message: "文档已删除",
    });
  } catch (error) {
    console.error("Delete document error:", error);
    return NextResponse.json({ error: "删除失败" }, { status: 500 });
  }
}