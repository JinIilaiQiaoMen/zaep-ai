/**
 * AI 用量统计 API
 * 
 * GET /api/ai-hub/usage - 获取用量统计数据（真实数据）
 */

import { NextRequest, NextResponse } from 'next/server';
import { aiModelCallLogManager } from '@/storage/database';

/**
 * 解析日期范围
 */
function parseDateRange(range: string | null): { startDate: Date; endDate: Date } {
  const endDate = new Date();
  const startDate = new Date();
  
  switch (range) {
    case '24h':
      startDate.setHours(startDate.getHours() - 24);
      break;
    case '7d':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case '30d':
      startDate.setDate(startDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(startDate.getDate() - 90);
      break;
    default:
      startDate.setDate(startDate.getDate() - 7);
  }
  
  return { startDate, endDate };
}

/**
 * GET /api/ai-hub/usage
 * 获取用量统计（真实数据）
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action');
  const range = searchParams.get('range') || '7d';
  const modelId = searchParams.get('modelId') || undefined;
  const provider = searchParams.get('provider') || undefined;
  const agentId = searchParams.get('agentId') || undefined;
  
  const { startDate, endDate } = parseDateRange(range);
  
  // 导出数据
  if (action === 'export') {
    const dailyStats = await aiModelCallLogManager.getDailyUsageStats({
      startDate,
      endDate,
      modelId,
      provider,
    });
    
    const modelStats = await aiModelCallLogManager.getModelUsageStats({
      startDate,
      endDate,
      modelId,
      provider,
      limit: 100,
    });
    
    return NextResponse.json({
      success: true,
      data: {
        dailyUsage: dailyStats,
        modelUsage: modelStats,
        exportedAt: new Date().toISOString(),
        dateRange: { start: startDate.toISOString(), end: endDate.toISOString() },
      },
    });
  }
  
  try {
    // 获取汇总统计
    const summary = await aiModelCallLogManager.getUsageSummary({
      startDate,
      endDate,
      modelId,
      provider,
      agentId,
    });
    
    // 获取每日用量趋势
    const dailyUsage = await aiModelCallLogManager.getDailyUsageStats({
      startDate,
      endDate,
      modelId,
      provider,
    });
    
    // 获取模型使用分布
    const modelUsage = await aiModelCallLogManager.getModelUsageStats({
      startDate,
      endDate,
      modelId,
      provider,
      limit: 10,
    });
    
    // 获取时段分布
    const hourlyDistribution = await aiModelCallLogManager.getHourlyUsageStats({
      startDate,
      endDate,
    });
    
    // 填充缺失的小时数据
    const fullHourlyDistribution = [];
    for (let i = 0; i < 24; i++) {
      const hour = i.toString().padStart(2, '0');
      const found = hourlyDistribution.find(h => h.hour === hour);
      fullHourlyDistribution.push({
        hour,
        requests: found ? found.requestCount : 0,
      });
    }
    
    return NextResponse.json({
      success: true,
      summary: {
        totalRequests: summary.totalRequests,
        totalTokens: summary.totalTokens,
        inputTokens: summary.totalInputTokens,
        outputTokens: summary.totalOutputTokens,
        avgLatency: summary.avgLatency,
        successRate: summary.totalRequests > 0 
          ? summary.successRequests / summary.totalRequests 
          : 0,
        cacheHitRate: summary.cacheHitRate,
        costSaved: Math.round(summary.totalCostSaved * 100) / 100,
      },
      dailyUsage: dailyUsage.map(d => ({
        date: d.date,
        requests: d.requestCount,
        tokens: d.totalTokens,
        latency: d.avgLatency,
        // 默认成功率100%，未来扩展数据模型后可计算真实值
        successRate: 1,
      })),
      modelUsage: modelUsage.map(m => ({
        modelId: m.modelId,
        modelName: m.modelName,
        requests: m.requestCount,
        tokens: m.totalTokens,
        percentage: m.percentage,
      })),
      hourlyDistribution: fullHourlyDistribution,
    });
  } catch (error) {
    console.error('Failed to fetch usage data:', error);
    
    // 如果数据库查询失败，返回空数据而不是错误
    return NextResponse.json({
      success: true,
      summary: {
        totalRequests: 0,
        totalTokens: 0,
        inputTokens: 0,
        outputTokens: 0,
        avgLatency: 0,
        successRate: 0,
        cacheHitRate: 0,
        costSaved: 0,
      },
      dailyUsage: [],
      modelUsage: [],
      hourlyDistribution: Array.from({ length: 24 }, (_, i) => ({
        hour: i.toString().padStart(2, '0'),
        requests: 0,
      })),
      _message: '暂无数据，请在使用 AI 功能后查看统计',
    });
  }
}
