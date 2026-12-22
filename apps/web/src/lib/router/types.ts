/**
 * 路由引擎类型定义
 * 
 * 定义智能体能力描述、路由结果、路由策略等核心类型
 */

// ==========================================
// 智能体能力描述类型 (基于 gstack SKILL.md 标准)
// ==========================================

/**
 * 智能体能力级别
 */
export type AgentLevel = 'entry' | 'intermediate' | 'advanced' | 'expert';

/**
 * 智能体状态
 */
export type AgentStatus = 'available' | 'busy' | 'offline';

/**
 * 智能体能力描述 (YAML frontmatter + Markdown 格式)
 */
export interface AgentSkill {
  // YAML frontmatter 字段
  name: string;
  version: string;
  role: string;
  level: AgentLevel;
  capabilities: string[];
  keywords: string[];
  description: string;
  
  // 扩展字段
  maxCapacity?: number;
  currentLoad?: number;
  status?: AgentStatus;
  
  // Markdown 内容
  detailedDescription?: string;
  examples?: string[];
  constraints?: string[];
}

/**
 * 解析后的智能体能力文档
 */
export interface ParsedAgentDocument {
  frontmatter: AgentSkill;
  content: string;
  raw: string;
}

// ==========================================
// 路由相关类型
// ==========================================

/**
 * 任务复杂度
 */
export type TaskComplexity = 'simple' | 'moderate' | 'complex' | 'multi-step';

/**
 * 路由策略
 */
export type RoutingStrategy = 
  | 'keyword-first'    // 优先关键词匹配
  | 'semantic-first'   // 优先语义相似度
  | 'hybrid'           // 混合策略
  | 'adaptive';        // 自适应策略

/**
 * 路由结果
 */
export interface RoutingResult {
  /** 主要推荐的智能体 */
  primary: AgentRecommendation;
  /** 备选智能体列表 */
  alternatives: AgentRecommendation[];
  /** 任务复杂度评估 */
  complexity: TaskComplexity;
  /** 是否需要人工确认 */
  requiresConfirmation: boolean;
  /** 路由原因说明 */
  reason: string;
  /** 时间戳 */
  timestamp: string;
  /** 使用的策略 */
  strategy: RoutingStrategy;
}

/**
 * 智能体推荐
 */
export interface AgentRecommendation {
  /** 智能体名称 */
  agent: string;
  /** 置信度 (0-1) */
  confidence: number;
  /** 匹配来源 */
  matchSource: 'keyword' | 'semantic' | 'fallback' | 'user-feedback';
  /** 匹配的关键词 */
  matchedKeywords?: string[];
  /** 相似度分数 */
  similarityScore?: number;
  /** 负载因子 */
  loadFactor?: number;
}

/**
 * 混合路由配置
 */
export interface HybridRouterConfig {
  /** 路由策略 */
  strategy: RoutingStrategy;
  /** 关键词置信度阈值 */
  keywordThreshold: number;
  /** 语义相似度阈值 */
  semanticThreshold: number;
  /** 是否需要确认的置信度阈值 */
  confirmationThreshold: number;
  /** 最大备选数量 */
  maxAlternatives: number;
  /** 是否考虑负载均衡 */
  considerLoad: boolean;
  /** 用户反馈权重 (0-1) */
  feedbackWeight: number;
}

/**
 * 默认混合路由配置
 */
export const DEFAULT_HYBRID_CONFIG: HybridRouterConfig = {
  strategy: 'adaptive',
  keywordThreshold: 0.7,
  semanticThreshold: 0.6,
  confirmationThreshold: 0.5,
  maxAlternatives: 3,
  considerLoad: true,
  feedbackWeight: 0.3,
};

// ==========================================
// 语义嵌入相关类型
// ==========================================

/**
 * 嵌入向量
 */
export type EmbeddingVector = number[];

/**
 * 缓存的嵌入数据
 */
export interface CachedEmbedding {
  agent: string;
  embedding: EmbeddingVector;
  lastUpdated: string;
}

// ==========================================
// 用户反馈相关类型
// ==========================================

/**
 * 反馈类型
 */
export type FeedbackType = 'positive' | 'negative' | 'correction';

/**
 * 用户反馈记录
 */
export interface UserFeedback {
  id: string;
  input: string;
  routedAgent: string;
  correctAgent?: string;
  feedbackType: FeedbackType;
  timestamp: string;
  sessionId?: string;
}

/**
 * 路由权重调整记录
 */
export interface WeightAdjustment {
  agent: string;
  keyword: string;
  oldWeight: number;
  newWeight: number;
  reason: string;
  timestamp: string;
}
