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

// 文档标签
export interface DocumentTag {
  id: string;
  name: string;
  color: string;
}

// 文档处理进度步骤
export type ProcessingStepStatus = "pending" | "running" | "completed" | "failed" | "skipped";

export interface ProcessingStep {
  id: string;
  label: string;
  description?: string;
  status: ProcessingStepStatus;
  progress: number;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

// 文档结构树节点
export interface DocumentTreeNode {
  id: string;
  title: string;
  level: number;
  startIndex: number;
  endIndex?: number;
  children: DocumentTreeNode[];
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
  tags?: DocumentTag[];
  processingSteps?: ProcessingStep[];
  totalChunks?: number;
  vectorizedChunks?: number;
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
  documentId?: string;
  knowledgeBaseId?: string;
  metadata?: Record<string, any>;
}

// 检索结果分布（热力图数据）
export interface RetrievalScoreDistribution {
  ranges: { min: number; max: number; label: string; count: number }[];
  byDocument: { documentName: string; count: number; avgScore: number }[];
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

// 处理步骤状态配置
export const processingStepStatusConfig: Record<
  ProcessingStepStatus,
  { label: string; color: string; iconColor: string }
> = {
  pending: { label: "待处理", color: "text-gray-600", iconColor: "text-gray-400" },
  running: { label: "处理中", color: "text-blue-600", iconColor: "text-blue-500" },
  completed: { label: "已完成", color: "text-green-600", iconColor: "text-green-500" },
  failed: { label: "失败", color: "text-red-600", iconColor: "text-red-500" },
  skipped: { label: "已跳过", color: "text-orange-600", iconColor: "text-orange-500" },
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

// 预置文档标签颜色
export const tagColorOptions = [
  { color: "#3b82f6", bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-700 dark:text-blue-300" },
  { color: "#10b981", bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-700 dark:text-green-300" },
  { color: "#f59e0b", bg: "bg-yellow-100 dark:bg-yellow-900/30", text: "text-yellow-700 dark:text-yellow-300" },
  { color: "#ef4444", bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-700 dark:text-red-300" },
  { color: "#8b5cf6", bg: "bg-purple-100 dark:bg-purple-900/30", text: "text-purple-700 dark:text-purple-300" },
  { color: "#ec4899", bg: "bg-pink-100 dark:bg-pink-900/30", text: "text-pink-700 dark:text-pink-300" },
  { color: "#06b6d4", bg: "bg-cyan-100 dark:bg-cyan-900/30", text: "text-cyan-700 dark:text-cyan-300" },
  { color: "#6366f1", bg: "bg-indigo-100 dark:bg-indigo-900/30", text: "text-indigo-700 dark:text-indigo-300" },
];
