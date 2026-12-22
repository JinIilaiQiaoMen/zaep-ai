/**
 * 路由 API 端点
 * 
 * POST /api/router/route
 * 分析用户输入并返回推荐的路由结果
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { 
  hybridRoute, 
  warmupRouter, 
  getAgentRecommendations,
  DEFAULT_HYBRID_CONFIG,
  HybridRouterConfig,
} from '@/lib/router/hybrid-router';
import { getCachedAgents, loadAllAgents } from '@/lib/router/parser';

// 确保智能体能力描述已加载
loadAllAgents();

// 预热路由引擎（仅在首次调用时执行）
let warmedUp = false;
if (!warmedUp) {
  warmedUp = true;
  warmupRouter().catch(console.error);
}

/**
 * POST /api/router/route
 * 
 * 请求体:
 * {
 *   "input": "用户输入",
 *   "strategy": "keyword-first" | "semantic-first" | "hybrid" | "adaptive",
 *   "topK": 5
 * }
 * 
 * 响应:
 * {
 *   "success": true,
 *   "result": {
 *     "primary": { "agent": "cto", "confidence": 0.85, ... },
 *     "alternatives": [...],
 *     "complexity": "simple",
 *     "requiresConfirmation": false,
 *     "reason": "关键词精确匹配: 技术, 开发"
 *   }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { input, strategy = 'adaptive', topK = 5, config } = body;
    
    if (!input || typeof input !== 'string') {
      return NextResponse.json(
        { success: false, error: '输入不能为空' },
        { status: 400 }
      );
    }
    
    // 合并配置
    const routerConfig: HybridRouterConfig = {
      ...DEFAULT_HYBRID_CONFIG,
      strategy,
      ...config,
    };
    
    // 执行路由
    const result = await hybridRoute(input, routerConfig);
    
    return NextResponse.json({
      success: true,
      result: {
        primary: result.primary,
        alternatives: result.alternatives.slice(0, topK - 1),
        complexity: result.complexity,
        requiresConfirmation: result.requiresConfirmation,
        reason: result.reason,
        timestamp: result.timestamp,
      },
    });
  } catch (error) {
    console.error('Router API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : '路由失败',
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/router/route
 * 
 * 查询参数:
 * - input: 用户输入
 * - strategy: 路由策略 (可选)
 * 
 * 返回推荐列表
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const input = searchParams.get('input');
    const strategy = searchParams.get('strategy') as HybridRouterConfig['strategy'] || 'adaptive';
    const topK = parseInt(searchParams.get('topK') || '5', 10);
    
    if (!input) {
      // 返回所有可用的智能体
      const agents = getCachedAgents();
      const agentList = Array.from(agents.values()).map(agent => ({
        name: agent.name,
        role: agent.role,
        capabilities: agent.capabilities,
        keywords: agent.keywords,
      }));
      
      return NextResponse.json({
        success: true,
        agents: agentList,
        total: agentList.length,
      });
    }
    
    // 执行路由并返回推荐列表
    const recommendations = await getAgentRecommendations(input, topK, {
      ...DEFAULT_HYBRID_CONFIG,
      strategy,
    });
    
    return NextResponse.json({
      success: true,
      input,
      recommendations,
    });
  } catch (error) {
    console.error('Router API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : '路由失败',
      },
      { status: 500 }
    );
  }
}
