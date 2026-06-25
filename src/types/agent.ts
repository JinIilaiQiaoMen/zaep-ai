/**
 * 智能体类型定义
 * 
 * 本文件整合了智能体相关的所有类型定义，避免在多个文件中重复定义
 */

// 从数据库 schema 重新导出基础类型
export type { 
  Agent, 
  InsertAgent, 
  UpdateAgent,
  AgentApiConfig,
} from '@/storage/database/shared/schema';

/**
 * 智能体状态
 */
export type AgentStatus = 'active' | 'inactive' | 'busy' | 'offline';

/**
 * 智能体级别
 */
export type AgentLevel = 'entry' | 'intermediate' | 'advanced' | 'expert';

/**
 * 前端智能体展示类型（包含 UI 计算字段）
 * 用于页面展示，包含统计信息
 */
export interface AgentWithStats {
  id: string;
  name: string;
  role: string;
  department: string;
  parentId: string | null;
  status: AgentStatus;
  capabilities: string[];
  knowledgeBaseId?: string;
  knowledgeBaseName?: string;
  description?: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  // 统计字段
  taskCount: number;
  successRate: number;
  lastActiveAt?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 智能体树节点（用于树形展示）
 */
export interface AgentTreeNode extends AgentWithStats {
  children?: AgentTreeNode[];
  level: number;
}

/**
 * 智能体摘要（用于列表展示）
 */
export interface AgentSummary {
  id: string;
  name: string;
  role: string;
  department: string;
  status: AgentStatus;
  taskCount: number;
}

/**
 * 智能体统计数据
 */
export interface AgentStats {
  total: number;
  active: number;
  inactive: number;
  busy: number;
  offline: number;
  totalTasks: number;
  avgSuccessRate: number;
}

/**
 * 智能体能力
 */
export interface AgentCapability {
  id: string;
  name: string;
  description: string;
  category: string;
}

/**
 * 智能体对话消息
 */
export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  agentId?: string;
  agentName?: string;
}

/**
 * 智能体对话请求
 */
export interface AgentChatRequest {
  agentId: string;
  message: string;
  conversationId?: string;
  stream?: boolean;
}

/**
 * 智能体对话响应
 */
export interface AgentChatResponse {
  success: boolean;
  message?: string;
  error?: string;
  conversationId?: string;
}
