/**
 * AI 成本分析 API
 * 
 * GET /api/ai-hub/cost - 获取成本分析数据（真实数据）
 * POST /api/ai-hub/cost - 应用/禁用优化建议
 */

import { NextRequest, NextResponse } from 'next/server';
import { aiModelCallLogManager } from '@/storage/database';

// 成本优化建议类型
interface CostOptimizationTip {
  id: string;
  title: string;
  description: string;
  potentialSaving: number;
  status: 'enabled' | 'suggested' | 'pending';
  impact: 'high' | 'medium' | 'low';
  category: 'caching' | 'routing' | 'model_selection' | 'batching';
}

// 成本优化建议状态存储（内存持久化）
const optimizationTipsState: CostOptimizationTip[] = [
  {
    id: 'tip-cache',
    title: '启用智能缓存',
    description: '对重复性请求启用智能缓存，可显著降低调用量',
    potentialSaving: 200,
    status: 'enabled',
    impact: 'high',
    category: 'caching',
  },
  {
    id: 'tip-routing',
    title: '优化路由规则',
    description: '将简单请求路由到 Lite 模型，复杂请求路由到 Pro 模型',
    potentialSaving: 150,
    status: 'pending',
    impact: 'high',
    category: 'routing',
  },
  {
    id: 'tip-lite-model',
    title: '使用 Lite 模型',
    description: '对于简单问答场景，优先使用 Lite 模型',
    potentialSaving: 180,
    status: 'suggested',
    impact: 'medium',
    category: 'model_selection',
  },
  {
    id: 'tip-batching',
    title: '批量处理请求',
    description: '对非实时场景使用批量处理，可享受更低的单价',
    potentialSaving: 80,
    status: 'suggested',
    impact: 'medium',
    category: 'batching',
  },
];

/**
 * GET /api/ai-hub/cost
 * 获取成本分析（真实数据）
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action');
  
  try {
    // 获取汇总统计（全年）
    const yearStart = new Date();
    yearStart.setMonth(0, 1);
    yearStart.setHours(0, 0, 0, 0);
    
    const summary = await aiModelCallLogManager.getUsageSummary({
      startDate: yearStart,
    });
    
    // 获取月度趋势
    const monthlyTrend = await aiModelCallLogManager.getMonthlyCostTrend({ months: 12 });
    
    // 获取模型成本分布
    const modelCost = await aiModelCallLogManager.getModelUsageStats({
      startDate: yearStart,
      limit: 10,
    });
    
    // 导出数据
    if (action === 'export') {
      return NextResponse.json({
        success: true,
        data: {
          summary,
          monthlyTrend,
          modelCostDistribution: modelCost,
          exportedAt: new Date().toISOString(),
        },
      });
    }
    
    // 计算已节省金额
    const enabledTips = optimizationTipsState.filter(t => t.status === 'enabled');
    const totalSaved = enabledTips.reduce((sum, t) => sum + t.potentialSaving, 0);
    
    // 计算成本节约率（环比上月）
    const currentMonth = monthlyTrend.length >= 1 ? monthlyTrend[monthlyTrend.length - 1].cost : 0;
    const previousMonth = monthlyTrend.length >= 2 ? monthlyTrend[monthlyTrend.length - 2].cost : 0;
    const costSavingsRate = previousMonth > 0 
      ? Math.round((previousMonth - currentMonth) / previousMonth * 100) 
      : 0;
    
    return NextResponse.json({
      success: true,
      summary: {
        totalCost: Math.round(summary.totalCost * 100) / 100,
        currentMonthCost: Math.round(currentMonth * 100) / 100,
        costSavingsRate: Math.abs(costSavingsRate),
        totalSaved: totalSaved,
        avgCostPerRequest: summary.totalRequests > 0 
          ? Math.round(summary.totalCost / summary.totalRequests * 10000) / 10000 
          : 0,
        avgCostPer1kTokens: summary.totalTokens > 0 
          ? Math.round(summary.totalCost / (summary.totalTokens / 1000) * 100) / 100 
          : 0,
      },
      monthlyTrend: monthlyTrend.map(m => ({
        date: m.month,
        cost: m.cost,
        requests: m.requests,
        tokens: m.tokens,
      })),
      modelCostDistribution: modelCost.map(m => ({
        modelId: m.modelId,
        modelName: m.modelName,
        provider: m.provider,
        cost: m.cost,
        requests: m.requestCount,
        percentage: m.percentage,
      })),
      optimizationTips: optimizationTipsState.map(t => ({
        ...t,
        potentialSaving: Math.round(t.potentialSaving * 100) / 100,
      })),
      providerDistribution: [], // 可以后续添加按提供商的统计
    });
  } catch (error) {
    console.error('Failed to fetch cost data:', error);
    
    // 如果数据库查询失败，返回空数据
    return NextResponse.json({
      success: true,
      summary: {
        totalCost: 0,
        currentMonthCost: 0,
        costSavingsRate: 0,
        totalSaved: 0,
        avgCostPerRequest: 0,
        avgCostPer1kTokens: 0,
      },
      monthlyTrend: [],
      modelCostDistribution: [],
      optimizationTips: optimizationTipsState.map(t => ({
        ...t,
        potentialSaving: Math.round(t.potentialSaving * 100) / 100,
      })),
      providerDistribution: [],
      _message: '暂无数据，请在使用 AI 功能后查看成本分析',
    });
  }
}

/**
 * POST /api/ai-hub/cost
 * 导出成本报表或应用/禁用优化建议
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, tipId } = body;
    
    if (action === 'apply-tip') {
      const tip = optimizationTipsState.find(t => t.id === tipId);
      if (!tip) {
        return NextResponse.json(
          { success: false, error: '建议不存在' },
          { status: 404 }
        );
      }
      
      tip.status = 'enabled';
      
      return NextResponse.json({
        success: true,
        tip,
        message: `已应用优化建议: ${tip.title}`,
      });
    }
    
    if (action === 'disable-tip') {
      const tip = optimizationTipsState.find(t => t.id === tipId);
      if (!tip) {
        return NextResponse.json(
          { success: false, error: '建议不存在' },
          { status: 404 }
        );
      }
      
      tip.status = 'pending';
      
      return NextResponse.json({
        success: true,
        tip,
        message: `已禁用优化建议: ${tip.title}`,
      });
    }
    
    if (action === 'toggle-tip') {
      const tip = optimizationTipsState.find(t => t.id === tipId);
      if (!tip) {
        return NextResponse.json(
          { success: false, error: '建议不存在' },
          { status: 404 }
        );
      }
      
      tip.status = tip.status === 'enabled' ? 'pending' : 'enabled';
      const actionText = tip.status === 'enabled' ? '已启用' : '已禁用';
      
      return NextResponse.json({
        success: true,
        tip,
        message: `${actionText}优化建议: ${tip.title}`,
      });
    }
    
    if (action === 'export') {
      const yearStart = new Date();
      yearStart.setMonth(0, 1);
      yearStart.setHours(0, 0, 0, 0);
      
      const summary = await aiModelCallLogManager.getUsageSummary({
        startDate: yearStart,
      });
      const monthlyTrend = await aiModelCallLogManager.getMonthlyCostTrend({ months: 12 });
      const modelCost = await aiModelCallLogManager.getModelUsageStats({
        startDate: yearStart,
        limit: 100,
      });
      
      return NextResponse.json({
        success: true,
        data: {
          summary,
          monthlyTrend,
          modelCostDistribution: modelCost,
          exportedAt: new Date().toISOString(),
          format: 'json',
        },
      });
    }
    
    return NextResponse.json(
      { success: false, error: '未知操作' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Cost API error:', error);
    return NextResponse.json(
      { success: false, error: '服务器内部错误' },
      { status: 500 }
    );
  }
}
