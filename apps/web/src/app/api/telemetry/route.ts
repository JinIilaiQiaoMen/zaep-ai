/**
 * 遥测 API 端点
 * 
 * GET /api/telemetry - 获取遥测数据
 * POST /api/telemetry - 记录遥测事件
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { 
  getTelemetryCollector, 
  getFeedbackCollector, 
  getMetricsCollector 
} from '@/lib/telemetry/collector';
import { getLearningEngine } from '@/lib/telemetry/learning';
import type { TelemetryEventType, FeedbackType } from '@/lib/telemetry/types';

/**
 * GET /api/telemetry
 * 获取遥测数据
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const type = searchParams.get('type') || 'all';
  const timeWindow = parseInt(searchParams.get('timeWindow') || '3600000', 10);
  
  const telemetryCollector = getTelemetryCollector();
  const feedbackCollector = getFeedbackCollector();
  const metricsCollector = getMetricsCollector();
  const learningEngine = getLearningEngine();
  
  switch (type) {
    case 'events': {
      const types = searchParams.get('types')?.split(',') as TelemetryEventType[] | undefined;
      const events = telemetryCollector.queryEvents({
        types,
        startTime: new Date(Date.now() - timeWindow).toISOString(),
      });
      
      return NextResponse.json({
        success: true,
        events: events.slice(-100),
        total: events.length,
      });
    }
    
    case 'feedback': {
      const feedback = feedbackCollector.getFeedback(100);
      const stats = feedbackCollector.getFeedbackStatistics(timeWindow);
      
      return NextResponse.json({
        success: true,
        feedback,
        statistics: stats,
      });
    }
    
    case 'metrics': {
      const name = searchParams.get('name') || undefined;
      const metrics = metricsCollector.getMetrics(name, 100);
      const stats = telemetryCollector.getEventStatistics(timeWindow);
      
      return NextResponse.json({
        success: true,
        metrics,
        statistics: stats,
      });
    }
    
    case 'rules': {
      const rules = learningEngine.getRules();
      const stats = learningEngine.getStatistics();
      
      return NextResponse.json({
        success: true,
        rules,
        statistics: stats,
      });
    }
    
    case 'dashboard': {
      // 综合仪表板数据
      const eventStats = telemetryCollector.getEventStatistics(timeWindow);
      const feedbackStats = feedbackCollector.getFeedbackStatistics(timeWindow);
      const learningStats = learningEngine.getStatistics();
      const activeInstances = 0; // 从工作流执行器获取
      
      return NextResponse.json({
        success: true,
        dashboard: {
          routing: {
            total: eventStats.byType['routing'] || 0,
            successRate: 1 - eventStats.errorRate,
            averageConfidence: 0.85, // 模拟数据
          },
          feedback: feedbackStats,
          learning: learningStats,
          system: {
            uptime: process.uptime(),
            memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
            eventCount: eventStats.total,
          },
          activeWorkflows: activeInstances,
        },
        timestamp: new Date().toISOString(),
      });
    }
    
    default: {
      // 返回所有数据概览
      const eventStats = telemetryCollector.getEventStatistics(timeWindow);
      const feedbackStats = feedbackCollector.getFeedbackStatistics(timeWindow);
      const learningStats = learningEngine.getStatistics();
      
      return NextResponse.json({
        success: true,
        overview: {
          events: eventStats,
          feedback: feedbackStats,
          learning: learningStats,
        },
        timestamp: new Date().toISOString(),
      });
    }
  }
}

/**
 * POST /api/telemetry
 * 记录遥测事件或反馈
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, ...params } = body;
    
    const telemetryCollector = getTelemetryCollector();
    const feedbackCollector = getFeedbackCollector();
    const metricsCollector = getMetricsCollector();
    const learningEngine = getLearningEngine();
    
    switch (action) {
      case 'record-event': {
        const { type, name, source, data, metadata } = params;
        
        if (!type || !name || !source) {
          return NextResponse.json(
            { success: false, error: 'Missing required fields: type, name, source' },
            { status: 400 }
          );
        }
        
        const event = telemetryCollector.recordEvent(
          type as TelemetryEventType,
          name,
          source,
          data || {},
          metadata
        );
        
        return NextResponse.json({
          success: true,
          eventId: event.id,
        });
      }
      
      case 'record-feedback': {
        const { type, userInput, routedAgent, correctAgent, rating, comment, sessionId } = params;
        
        if (!type || !userInput || !routedAgent) {
          return NextResponse.json(
            { success: false, error: 'Missing required fields: type, userInput, routedAgent' },
            { status: 400 }
          );
        }
        
        const feedback = feedbackCollector.recordFeedback(
          type as FeedbackType,
          userInput,
          routedAgent,
          { correctAgent, rating, comment, sessionId }
        );
        
        // 如果是纠正反馈，触发学习
        if (type === 'correction' && correctAgent) {
          await learningEngine.learnFromFeedback(feedback);
        }
        
        return NextResponse.json({
          success: true,
          feedbackId: feedback.id,
        });
      }
      
      case 'record-metric': {
        const { name, metricType, value, labels } = params;
        
        if (!name || !metricType || value === undefined) {
          return NextResponse.json(
            { success: false, error: 'Missing required fields: name, metricType, value' },
            { status: 400 }
          );
        }
        
        const metric = metricsCollector.recordMetric(name, metricType, value, labels);
        
        return NextResponse.json({
          success: true,
          metric,
        });
      }
      
      case 'batch-learn': {
        const result = await learningEngine.batchLearn();
        
        return NextResponse.json({
          success: true,
          result,
        });
      }
      
      case 'add-rule': {
        const { name, type: ruleType, condition, action: ruleAction, confidence } = params;
        
        if (!name || !ruleType || !condition || !ruleAction) {
          return NextResponse.json(
            { success: false, error: 'Missing required fields for rule' },
            { status: 400 }
          );
        }
        
        const rule = learningEngine.addRule({
          name,
          type: ruleType,
          condition,
          action: ruleAction,
          confidence: confidence || 0.7,
          source: 'manual',
        });
        
        return NextResponse.json({
          success: true,
          rule,
        });
      }
      
      case 'delete-rule': {
        const { ruleId } = params;
        
        if (!ruleId) {
          return NextResponse.json(
            { success: false, error: 'ruleId is required' },
            { status: 400 }
          );
        }
        
        const success = learningEngine.deleteRule(ruleId);
        
        return NextResponse.json({
          success,
          ruleId,
        });
      }
      
      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Telemetry API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Telemetry operation failed' 
      },
      { status: 500 }
    );
  }
}
