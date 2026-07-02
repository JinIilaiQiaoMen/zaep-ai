/**
 * 知识库管理界面 - 共享类型定义
 */

// 知识库列表项
export interface KnowledgeBaseItem {
  id: string;
  name: string;
  type: "common" | "individual";
  agentId?: string;
  description?: string;
  documentCount: number;
  isActive: boolean;
  modifiedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

// 文档列表项
export interface DocumentItem {
  id: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  status: "pending" | "parsing" | "analyzed" | "failed";
  knowledgeBaseId?: string;
  uploadedBy?: string;
  uploadedAt?: string;
  matchScore?: number;
  matchReason?: string;
  analysis?: string;
  recommendation?: string;
  docId?: string;
}

// 上传文件状态
export type UploadFileStatus = "queued" | "uploading" | "processing" | "completed" | "failed";

// 上传文件项
export interface UploadFileItem {
  id: string;
  file: File;
  status: UploadFileStatus;
  progress: number;
  error?: string;
}

// 检索模式
export type RetrievalMode = "vector" | "keyword" | "hybrid";

// 检索结果项
export interface RetrievalResultItem {
  id: string;
  documentName: string;
  score: number;
  content: string;
  chunkIndex?: number;
}

// 切块策略
export type ChunkStrategyUI = "fixed" | "semantic" | "structured";

// 知识库设置
export interface KnowledgeBaseSettings {
  name: string;
  description: string;
  chunkSize: number;
  chunkOverlap: number;
  chunkStrategy: ChunkStrategyUI;
  embeddingModel: string;
  defaultTopK: number;
  similarityThreshold: number;
}

// 文档状态 Badge 配色映射
export const documentStatusConfig: Record<
  DocumentItem["status"],
  { label: string; color: string; bgColor: string }
> = {
  pending: { label: "排队中", color: "text-yellow-600", bgColor: "bg-yellow-100 dark:bg-yellow-900/30" },
  parsing: { label: "处理中", color: "text-blue-600", bgColor: "bg-blue-100 dark:bg-blue-900/30" },
  analyzed: { label: "已完成", color: "text-green-600", bgColor: "bg-green-100 dark:bg-green-900/30" },
  failed: { label: "失败", color: "text-red-600", bgColor: "bg-red-100 dark:bg-red-900/30" },
};

// 上传状态配置
export const uploadStatusConfig: Record<
  UploadFileStatus,
  { label: string; color: string; bgColor: string }
> = {
  queued: { label: "排队中", color: "text-gray-600", bgColor: "bg-gray-100 dark:bg-gray-900/30" },
  uploading: { label: "上传中", color: "text-blue-600", bgColor: "bg-blue-100 dark:bg-blue-900/30" },
  processing: { label: "处理中", color: "text-purple-600", bgColor: "bg-purple-100 dark:bg-purple-900/30" },
  completed: { label: "完成", color: "text-green-600", bgColor: "bg-green-100 dark:bg-green-900/30" },
  failed: { label: "失败", color: "text-red-600", bgColor: "bg-red-100 dark:bg-red-900/30" },
};

// Embedding 模型选项
export const embeddingModels = [
  { value: "text-embedding-3-small", label: "OpenAI text-embedding-3-small" },
  { value: "text-embedding-3-large", label: "OpenAI text-embedding-3-large" },
  { value: "text-embedding-ada-002", label: "OpenAI ada-002" },
  { value: "bge-large-zh-v1.5", label: "BGE Large Chinese v1.5" },
  { value: "bge-small-zh-v1.5", label: "BGE Small Chinese v1.5" },
  { value: "m3e-base", label: "M3E Base" },
];
