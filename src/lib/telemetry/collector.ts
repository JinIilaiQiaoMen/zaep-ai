/**
 * 遥测数据收集器
 * 
 * 收集、存储和查询遥测事件
 */

import type {
  TelemetryEvent,
  TelemetryEventType,
  TelemetryFilter,
  MetricValue,
  MetricType,
  FeedbackRecord,
  FeedbackType,
} from './types';

// ==========================================
// 事件存储
// ==========================================

const eventStore: TelemetryEvent[] = [];
const feedbackStore: FeedbackRecord[] = [];
const metricsStore: MetricValue[] = [];

// 配置
const MAX_EVENTS = 10000;
const MAX_FEEDBACK = 5000;
const MAX_METRICS = 10000;

/**
 * 生成唯一 ID
 */
function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// ==========================================
// 遥测收集器
// ==========================================

/**
 * 获取遥测收集器
 */
export function getTelemetryCollector() {
  return {
    /**
     * 记录事件
     */
    recordEvent(
      type: TelemetryEventType,
      name: string,
      source: string,
      data: Record<string, unknown>,
      metadata?: TelemetryEvent['metadata']
    ): TelemetryEvent {
      const event: TelemetryEvent = {
        id: generateId('evt'),
        type,
        name,
        timestamp: new Date().toISOString(),
        source,
        data,
        metadata,
      };
      
      eventStore.push(event);
      
      // 清理旧事件
      if (eventStore.length > MAX_EVENTS) {
        eventStore.splice(0, eventStore.length - MAX_EVENTS);
      }
      
      return event;
    },
    
    /**
     * 记录路由事件
     */
    recordRoutingEvent(
      input: string,
      routedAgent: string,
      confidence: number,
      strategy: string,
      success: boolean,
      sessionId?: string
    ): TelemetryEvent {
      return this.recordEvent(
        'routing',
        'agent_routing',
        'router',
        { input, routedAgent, confidence, strategy },
        { sessionId, success }
      );
    },
    
    /**
     * 记录工作流事件
     */
    recordWorkflowEvent(
      workflowId: string,
      stepName: string,
      status: string,
      duration?: number,
      error?: string
    ): TelemetryEvent {
      return this.recordEvent(
        status === 'completed' ? 'workflow_end' : 
        status === 'started' ? 'workflow_start' : 'workflow_step',
        `workflow_${status}`,
        'workflow',
        { workflowId, stepName, status },
        { workflowId, duration, success: !error, errorMessage: error }
      );
    },
    
    /**
     * 记录智能体任务事件
     */
    recordAgentTask(
      agentName: string,
      taskType: string,
      input: unknown,
      output: unknown,
      duration: number,
      success: boolean,
      error?: string
    ): TelemetryEvent {
      return this.recordEvent(
        'agent_task',
        'agent_task_execution',
        agentName,
        { taskType, input, output },
        { agentName, duration, success, errorMessage: error }
      );
    },
    
    /**
     * 记录错误事件
     */
    recordError(
      source: string,
      error: Error,
      context?: Record<string, unknown>
    ): TelemetryEvent {
      return this.recordEvent(
        'error',
        'error_occurred',
        source,
        { 
          error: error.message, 
          stack: error.stack,
          ...context 
        },
        { success: false, errorMessage: error.message }
      );
    },
    
    /**
     * 查询事件
     */
    queryEvents(filter: TelemetryFilter): TelemetryEvent[] {
      let results = [...eventStore];
      
      // 按类型过滤
      if (filter.types && filter.types.length > 0) {
        results = results.filter(e => filter.types!.includes(e.type));
      }
      
      // 按时间过滤
      if (filter.startTime) {
        const start = new Date(filter.startTime).getTime();
        results = results.filter(e => new Date(e.timestamp).getTime() >= start);
      }
      
      if (filter.endTime) {
        const end = new Date(filter.endTime).getTime();
        results = results.filter(e => new Date(e.timestamp).getTime() <= end);
      }
      
      // 按来源过滤
      if (filter.source) {
        results = results.filter(e => e.source === filter.source);
      }
      
      // 按会话过滤
      if (filter.sessionId) {
        results = results.filter(e => e.metadata?.sessionId === filter.sessionId);
      }
      
      // 按智能体过滤
      if (filter.agentName) {
        results = results.filter(e => e.metadata?.agentName === filter.agentName);
      }
      
      // 按成功状态过滤
      if (filter.success !== undefined) {
        results = results.filter(e => e.metadata?.success === filter.success);
      }
      
      return results;
    },
    
    /**
     * 获取事件统计
     */
    getEventStatistics(timeWindow: number = 3600000): {
      total: number;
      byType: Record<TelemetryEventType, number>;
      errorRate: number;
    } {
      const cutoff = Date.now() - timeWindow;
      const recentEvents = eventStore.filter(
        e => new Date(e.timestamp).getTime() > cutoff
      );
      
      const byType: Record<string, number> = {};
      let errorCount = 0;
      
      for (const event of recentEvents) {
        byType[event.type] = (byType[event.type] || 0) + 1;
        if (!event.metadata?.success) {
          errorCount++;
        }
      }
      
      return {
        total: recentEvents.length,
        byType: byType as Record<TelemetryEventType, number>,
        errorRate: recentEvents.length > 0 ? errorCount / recentEvents.length : 0,
      };
    },
  };
}

// ==========================================
// 反馈收集器
// ==========================================

/**
 * 获取反馈收集器
 */
export function getFeedbackCollector() {
  return {
    /**
     * 记录反馈
     */
    recordFeedback(
      type: FeedbackType,
      userInput: string,
      routedAgent: string,
      options?: {
        correctAgent?: string;
        rating?: number;
        comment?: string;
        sessionId?: string;
        userId?: string;
        eventId?: string;
      }
    ): FeedbackRecord {
      const feedback: FeedbackRecord = {
        id: generateId('fb'),
        type,
        eventId: options?.eventId,
        userInput,
        routedAgent,
        correctAgent: options?.correctAgent,
        rating: options?.rating,
        comment: options?.comment,
        timestamp: new Date().toISOString(),
        sessionId: options?.sessionId,
        userId: options?.userId,
      };
      
      feedbackStore.push(feedback);
      
      // 清理旧反馈
      if (feedbackStore.length > MAX_FEEDBACK) {
        feedbackStore.splice(0, feedbackStore.length - MAX_FEEDBACK);
      }
      
      return feedback;
    },
    
    /**
     * 获取反馈列表
     */
    getFeedback(limit: number = 100): FeedbackRecord[] {
      return feedbackStore.slice(-limit);
    },
    
    /**
     * 获取反馈统计
     */
    getFeedbackStatistics(timeWindow: number = 86400000): {
      total: number;
      positive: number;
      negative: number;
      corrections: number;
      averageRating: number;
      byAgent: Record<string, { total: number; positive: number; negative: number; accuracy: number }>;
    } {
      const cutoff = Date.now() - timeWindow;
      const recentFeedback = feedbackStore.filter(
        f => new Date(f.timestamp).getTime() > cutoff
      );
      
      let positive = 0;
      let negative = 0;
      let corrections = 0;
      let totalRating = 0;
      let ratingCount = 0;
      const byAgent: Record<string, { total: number; positive: number; negative: number; correct: number }> = {};
      
      for (const feedback of recentFeedback) {
        if (feedback.type === 'positive') {
          positive++;
        } else if (feedback.type === 'negative') {
          negative++;
        } else if (feedback.type === 'correction') {
          corrections++;
        }
        
        if (feedback.rating) {
          totalRating += feedback.rating;
          ratingCount++;
        }
        
        if (!byAgent[feedback.routedAgent]) {
          byAgent[feedback.routedAgent] = { total: 0, positive: 0, negative: 0, correct: 0 };
        }
        byAgent[feedback.routedAgent].total++;
        if (feedback.type === 'positive') {
          byAgent[feedback.routedAgent].positive++;
          byAgent[feedback.routedAgent].correct++;
        } else if (feedback.type === 'negative') {
          byAgent[feedback.routedAgent].negative++;
        } else if (feedback.type === 'correction' && feedback.correctAgent === feedback.routedAgent) {
          byAgent[feedback.routedAgent].correct++;
        }
      }
      
      // 计算准确率
      const byAgentWithAccuracy: Record<string, { total: number; positive: number; negative: number; accuracy: number }> = {};
      for (const [agent, stats] of Object.entries(byAgent)) {
        byAgentWithAccuracy[agent] = {
          ...stats,
          accuracy: stats.total > 0 ? stats.correct / stats.total : 0,
        };
      }
      
      return {
        total: recentFeedback.length,
        positive,
        negative,
        corrections,
        averageRating: ratingCount > 0 ? totalRating / ratingCount : 0,
        byAgent: byAgentWithAccuracy,
      };
    },
  };
}

// ==========================================
// 指标收集器
// ==========================================

/**
 * 获取指标收集器
 */
export function getMetricsCollector() {
  return {
    /**
     * 记录指标
     */
    recordMetric(
      name: string,
      type: MetricType,
      value: number,
      labels?: Record<string, string>
    ): MetricValue {
      const metric: MetricValue = {
        name,
        type,
        value,
        labels,
        timestamp: new Date().toISOString(),
      };
      
      metricsStore.push(metric);
      
      // 清理旧指标
      if (metricsStore.length > MAX_METRICS) {
        metricsStore.splice(0, metricsStore.length - MAX_METRICS);
      }
      
      return metric;
    },
    
    /**
     * 增加计数器
     */
    incrementCounter(name: string, labels?: Record<string, string>): void {
      const existing = metricsStore.find(
        m => m.name === name && 
        m.type === 'counter' &&
        JSON.stringify(m.labels) === JSON.stringify(labels)
      );
      
      if (existing) {
        existing.value++;
        existing.timestamp = new Date().toISOString();
      } else {
        this.recordMetric(name, 'counter', 1, labels);
      }
    },
    
    /**
     * 获取指标
     */
    getMetrics(name?: string, limit: number = 100): MetricValue[] {
      let results = metricsStore;
      
      if (name) {
        results = results.filter(m => m.name === name);
      }
      
      return results.slice(-limit);
    },
    
    /**
     * 聚合指标
     */
    aggregateMetrics(
      name: string,
      aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count',
      timeWindow: number = 3600000
    ): number {
      const cutoff = Date.now() - timeWindow;
      const relevantMetrics = metricsStore.filter(
        m => m.name === name && new Date(m.timestamp).getTime() > cutoff
      );
      
      if (relevantMetrics.length === 0) return 0;
      
      const values = relevantMetrics.map(m => m.value);
      
      switch (aggregation) {
        case 'sum':
          return values.reduce((a, b) => a + b, 0);
        case 'avg':
          return values.reduce((a, b) => a + b, 0) / values.length;
        case 'min':
          return Math.min(...values);
        case 'max':
          return Math.max(...values);
        case 'count':
          return values.length;
        default:
          return 0;
      }
    },
  };
}
