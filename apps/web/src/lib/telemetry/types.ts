/**
 * 遥测系统类型定义
 * 
 * 定义遥测事件、指标、反馈和学习相关的类型
 */

// ==========================================
// 遥测事件类型
// ==========================================

/**
 * 遥测事件类型
 */
export type TelemetryEventType = 
  | 'routing'           // 路由事件
  | 'workflow_start'    // 工作流开始
  | 'workflow_end'      // 工作流结束
  | 'workflow_step'     // 工作流步骤
  | 'agent_task'        // 智能体任务
  | 'collaboration'     // 协作事件
  | 'user_feedback'     // 用户反馈
  | 'system'            // 系统事件
  | 'error';            // 错误事件

/**
 * 遥测事件
 */
export interface TelemetryEvent {
  /** 事件 ID */
  id: string;
  /** 事件类型 */
  type: TelemetryEventType;
  /** 事件名称 */
  name: string;
  /** 时间戳 */
  timestamp: string;
  /** 来源 */
  source: string;
  /** 事件数据 */
  data: Record<string, unknown>;
  /** 元数据 */
  metadata?: {
    sessionId?: string;
    userId?: string;
    workflowId?: string;
    agentName?: string;
    duration?: number;
    success?: boolean;
    errorMessage?: string;
  };
}

/**
 * 遥测事件过滤器
 */
export interface TelemetryFilter {
  /** 事件类型 */
  types?: TelemetryEventType[];
  /** 开始时间 */
  startTime?: string;
  /** 结束时间 */
  endTime?: string;
  /** 来源 */
  source?: string;
  /** 会话 ID */
  sessionId?: string;
  /** 智能体名称 */
  agentName?: string;
  /** 是否成功 */
  success?: boolean;
}

// ==========================================
// 指标类型
// ==========================================

/**
 * 指标类型
 */
export type MetricType = 
  | 'counter'    // 计数器
  | 'gauge'      // 仪表盘
  | 'histogram'  // 直方图
  | 'summary';   // 摘要

/**
 * 指标值
 */
export interface MetricValue {
  /** 指标名称 */
  name: string;
  /** 指标类型 */
  type: MetricType;
  /** 值 */
  value: number;
  /** 标签 */
  labels?: Record<string, string>;
  /** 时间戳 */
  timestamp: string;
}

/**
 * 指标聚合结果
 */
export interface MetricAggregation {
  /** 指标名称 */
  name: string;
  /** 聚合类型 */
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count';
  /** 时间窗口 */
  timeWindow: string;
  /** 结果 */
  result: number;
  /** 数据点数量 */
  dataPoints: number;
}

// ==========================================
// 反馈类型
// ==========================================

/**
 * 反馈类型
 */
export type FeedbackType = 
  | 'positive'   // 正面反馈
  | 'negative'   // 负面反馈
  | 'correction' // 纠正反馈
  | 'suggestion'; // 建议

/**
 * 反馈记录
 */
export interface FeedbackRecord {
  /** 反馈 ID */
  id: string;
  /** 反馈类型 */
  type: FeedbackType;
  /** 相关事件 ID */
  eventId?: string;
  /** 用户输入 */
  userInput: string;
  /** 路由到的智能体 */
  routedAgent: string;
  /** 正确的智能体 (纠正时填写) */
  correctAgent?: string;
  /** 评分 (1-5) */
  rating?: number;
  /** 反馈内容 */
  comment?: string;
  /** 时间戳 */
  timestamp: string;
  /** 会话 ID */
  sessionId?: string;
  /** 用户 ID */
  userId?: string;
}

/**
 * 反馈统计
 */
export interface FeedbackStatistics {
  /** 总反馈数 */
  total: number;
  /** 正面反馈数 */
  positive: number;
  /** 负面反馈数 */
  negative: number;
  /** 纠正数 */
  corrections: number;
  /** 平均评分 */
  averageRating: number;
  /** 按智能体统计 */
  byAgent: Record<string, {
    total: number;
    positive: number;
    negative: number;
    accuracy: number;
  }>;
}

// ==========================================
// 学习类型
// ==========================================

/**
 * 学习规则
 */
export interface LearningRule {
  /** 规则 ID */
  id: string;
  /** 规则名称 */
  name: string;
  /** 规则类型 */
  type: 'keyword_boost' | 'keyword_penalty' | 'agent_preference' | 'context_rule';
  /** 条件 */
  condition: {
    keywords?: string[];
    context?: string;
    inputPattern?: string;
  };
  /** 动作 */
  action: {
    targetAgent: string;
    weightAdjustment: number;
    priority?: number;
  };
  /** 置信度 */
  confidence: number;
  /** 来源 */
  source: 'user_feedback' | 'system_learning' | 'manual';
  /** 创建时间 */
  createdAt: string;
  /** 最后应用时间 */
  lastApplied?: string;
  /** 应用次数 */
  applicationCount: number;
}

/**
 * 学习统计
 */
export interface LearningStatistics {
  /** 总规则数 */
  totalRules: number;
  /** 活跃规则数 */
  activeRules: number;
  /** 从反馈学习的规则数 */
  feedbackDerivedRules: number;
  /** 平均规则置信度 */
  averageConfidence: number;
  /** 最近学习时间 */
  lastLearningTime?: string;
}

// ==========================================
// 看板类型
// ==========================================

/**
 * 看板指标
 */
export interface DashboardMetrics {
  /** 路由统计 */
  routing: {
    total: number;
    success: number;
    failed: number;
    averageConfidence: number;
  };
  /** 智能体统计 */
  agents: Record<string, {
    taskCount: number;
    successRate: number;
    averageDuration: number;
    currentLoad: number;
  }>;
  /** 反馈统计 */
  feedback: FeedbackStatistics;
  /** 系统健康 */
  system: {
    uptime: number;
    memoryUsage: number;
    eventQueueSize: number;
  };
}

/**
 * 时间序列数据点
 */
export interface TimeSeriesDataPoint {
  timestamp: string;
  value: number;
}

/**
 * 时间序列
 */
export interface TimeSeries {
  name: string;
  data: TimeSeriesDataPoint[];
}
