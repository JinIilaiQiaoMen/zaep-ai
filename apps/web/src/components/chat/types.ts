export interface ToolCall {
  toolName: string;
  status: "pending" | "success" | "error";
  result?: any;
  params?: Record<string, unknown> | string;
  thought?: string;
  duration?: number;
  error?: string;
}

export interface Citation {
  id: number;
  title: string;
  page?: number;
  similarity: number;
  snippet: string;
}

export interface ThinkingStep {
  content: string;
  time?: string;
}

export interface CollaborationSubTask {
  id: string;
  title: string;
  status: string;
  progress: number;
  description?: string;
}

export interface CollaborationDeliverable {
  id: string;
  name: string;
  type: string;
  content?: string;
  size?: string;
  url?: string;
}

export interface CollaborationTask {
  id: string;
  title: string;
  status: string;
  role: string;
  progress: number;
  description?: string;
  subTasks?: CollaborationSubTask[];
  deliverables?: CollaborationDeliverable[];
}

export interface CollaborationData {
  sessionId: string;
  mode: 'simple' | 'medium' | 'complex';
  status: 'analyzing' | 'planning' | 'executing' | 'reviewing' | 'completed' | 'error';
  tasks?: CollaborationTask[];
  team?: Array<{id: string, name: string, role: string, status: string}>;
  events?: Array<{type: string, data: any, timestamp: number}>;
  result?: string;
  progress: number;
}

export interface Message {
  id: string;
  content: string;
  timestamp: Date;
  role: "user" | "assistant";
  toolResults?: any[];
  attachments?: Attachment[];
  thinking?: string;
  thinkingSteps?: ThinkingStep[];
  toolCalls?: ToolCall[];
  citations?: Citation[];
  isStreaming?: boolean;
  isError?: boolean;
  collaboration?: CollaborationData;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  size: number;
  url?: string;
}

export interface Conversation {
  id: string;
  title: string;
  agentId: string;
  agentName: string;
  lastMessage: string;
  timestamp: Date;
  messageCount: number;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  status: "online" | "busy" | "offline";
  department?: string;
  avatar?: string;
}

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
}

export interface SearchResult {
  id: string;
  title: string;
  snippet: string;
  url: string;
  siteName: string;
  publishTime?: string;
}

export interface KnowledgeResult {
  id: string;
  title: string;
  content: string;
  similarity: number;
}

export interface OfficeContext {
  activeAgents: number;
  pendingTasks: number;
  knowledgeBases: number;
}

export interface ModelInfo {
  name: string;
  provider: string;
  tokenUsage?: {
    prompt: number;
    completion: number;
    total: number;
  };
}

export interface AutoInvokeResult {
  skill?: string;
  intent?: string;
  message: string;
}

export const defaultAgents: Agent[] = [
  { id: "ceo", name: "CEO Agent", role: "首席执行官", status: "online", department: "管理层" },
  { id: "cto", name: "CTO Agent", role: "技术总监", status: "online", department: "技术部" },
  { id: "product", name: "产品经理", role: "产品规划", status: "online", department: "产品部" },
  { id: "sales", name: "销售总监", role: "销售支持", status: "busy", department: "销售部" },
  { id: "support", name: "客服助手", role: "客户服务", status: "online", department: "客服部" },
];
