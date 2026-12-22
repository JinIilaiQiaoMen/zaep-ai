/**
 * 知识库文档的旧前端视图映射
 *
 * PostgreSQL documents 行 -> 旧 JSON 形态（data/knowledge_documents.json 的字段）。
 * 只做只读投影，不读写任何本地文件。
 */

import type { Document } from "@/storage/database";

export function documentMetadata(document: Document): Record<string, any> {
  const metadata = document.metadata;
  return metadata && typeof metadata === "object" ? (metadata as Record<string, any>) : {};
}

export function toLegacyDocument(document: Document): Record<string, any> {
  const metadata = documentMetadata(document);
  const createdAt = document.uploadedAt ?? document.createdAt;
  return {
    id: document.id,
    name: metadata.name || document.fileName.replace(/\.[^/.]+$/, ""),
    fileName: document.fileName,
    filePath: document.filePath,
    fileType: document.fileType,
    fileSize: document.fileSize,
    size: document.fileSize,
    tableName: metadata.tableName || "coze_doc_knowledge",
    knowledgeBaseId: document.knowledgeBaseId,
    content: document.content || "",
    contentPreview: (document.content || "").substring(0, 1000),
    totalChunks: metadata.totalChunks ?? metadata.chunkCount ?? 0,
    vectorizedChunks: metadata.vectorizedChunks ?? 0,
    uploadedBy: document.uploadedBy,
    status: document.status,
    createdAt: createdAt ? createdAt.toISOString() : new Date().toISOString(),
    updatedAt: createdAt ? createdAt.toISOString() : undefined,
  };
}
