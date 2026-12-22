/**
 * AI 路由配置 API
 * 
 * GET /api/ai-hub/routing - 获取路由规则列表
 * POST /api/ai-hub/routing - 添加路由规则
 * PUT /api/ai-hub/routing - 更新路由规则
 * DELETE /api/ai-hub/routing - 删除路由规则
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';

// 路由规则类型
interface RoutingRule {
  id: string;
  name: string;
  description?: string;
  conditions: RoutingCondition[];
  targetModel: string;
  priority: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RoutingCondition {
  type: 'token_count' | 'keyword' | 'regex' | 'intent' | 'time' | 'cost';
  operator: 'lt' | 'gt' | 'eq' | 'contains' | 'matches';
  value: string | number;
}

// 默认路由规则
const defaultRules: RoutingRule[] = [
  {
    id: 'rule-simple-qa',
    name: '简单问答',
    description: 'token 数量小于 100 的简单请求',
    conditions: [
      { type: 'token_count', operator: 'lt', value: 100 },
    ],
    targetModel: 'model-doubao-lite',
    priority: 100,
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'rule-complex-reasoning',
    name: '复杂推理',
    description: '包含推理相关关键词的请求',
    conditions: [
      { type: 'keyword', operator: 'contains', value: '推理,分析,解释,为什么' },
    ],
    targetModel: 'model-doubao-pro',
    priority: 80,
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'rule-code-gen',
    name: '代码生成',
    description: '包含代码相关关键词的请求',
    conditions: [
      { type: 'keyword', operator: 'contains', value: '代码,编程,函数,算法,debug' },
    ],
    targetModel: 'model-deepseek',
    priority: 90,
    enabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'rule-long-context',
    name: '长文本处理',
    description: '需要长上下文的文档处理',
    conditions: [
      { type: 'keyword', operator: 'contains', value: '文档,分析,总结,长文本' },
    ],
    targetModel: 'model-kimi',
    priority: 70,
    enabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// 内存存储
const rulesStore: RoutingRule[] = [...defaultRules];

// 智能路由配置
interface SmartRoutingConfig {
  enabled: boolean;
  strategy: 'cost_first' | 'speed_first' | 'quality_first' | 'balanced';
  fallbackModel: string;
  cacheEnabled: boolean;
  cacheTTL: number;
}

let smartRoutingConfig: SmartRoutingConfig = {
  enabled: true,
  strategy: 'balanced',
  fallbackModel: 'model-doubao-pro',
  cacheEnabled: true,
  cacheTTL: 3600,
};

/**
 * GET /api/ai-hub/routing
 * 获取路由配置
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action');
  
  if (action === 'config') {
    return NextResponse.json({
      success: true,
      config: smartRoutingConfig,
    });
  }
  
  // 返回规则列表
  const sortedRules = [...rulesStore].sort((a, b) => b.priority - a.priority);
  
  return NextResponse.json({
    success: true,
    rules: sortedRules.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description,
      conditionSummary: r.conditions.map(c => {
        switch (c.type) {
          case 'token_count':
            return `token ${c.operator === 'lt' ? '<' : '>'} ${c.value}`;
          case 'keyword':
            return `包含关键词: ${c.value}`;
          default:
            return `${c.type}: ${c.value}`;
        }
      }).join(', '),
      targetModel: r.targetModel,
      priority: r.priority,
      enabled: r.enabled,
    })),
    config: smartRoutingConfig,
    stats: {
      totalRules: rulesStore.length,
      enabledRules: rulesStore.filter(r => r.enabled).length,
    },
  });
}

/**
 * POST /api/ai-hub/routing
 * 添加路由规则或更新配置
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, ...params } = body;
    
    if (action === 'update-config') {
      smartRoutingConfig = {
        ...smartRoutingConfig,
        ...params,
      };
      
      return NextResponse.json({
        success: true,
        config: smartRoutingConfig,
        message: '智能路由配置已更新',
      });
    }
    
    // 添加新规则
    const { name, description, conditions, targetModel, priority, enabled } = params;
    
    if (!name || !conditions || !targetModel) {
      return NextResponse.json(
        { success: false, error: '缺少必填字段: name, conditions, targetModel' },
        { status: 400 }
      );
    }
    
    const newRule: RoutingRule = {
      id: `rule-${Date.now()}`,
      name,
      description,
      conditions,
      targetModel,
      priority: priority || 50,
      enabled: enabled ?? true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    rulesStore.push(newRule);
    
    return NextResponse.json({
      success: true,
      rule: newRule,
      message: `路由规则 "${name}" 已添加`,
    });
  } catch (error) {
    console.error('Add routing rule error:', error);
    return NextResponse.json(
      { success: false, error: '操作失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/ai-hub/routing
 * 更新路由规则
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, ...updates } = body;
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少规则 ID' },
        { status: 400 }
      );
    }
    
    const index = rulesStore.findIndex(r => r.id === id);
    if (index === -1) {
      return NextResponse.json(
        { success: false, error: '规则不存在' },
        { status: 404 }
      );
    }
    
    rulesStore[index] = {
      ...rulesStore[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    
    return NextResponse.json({
      success: true,
      rule: rulesStore[index],
      message: '路由规则已更新',
    });
  } catch (error) {
    console.error('Update routing rule error:', error);
    return NextResponse.json(
      { success: false, error: '更新失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/ai-hub/routing
 * 删除路由规则
 */
export async function DELETE(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id } = body;
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少规则 ID' },
        { status: 400 }
      );
    }
    
    const index = rulesStore.findIndex(r => r.id === id);
    if (index === -1) {
      return NextResponse.json(
        { success: false, error: '规则不存在' },
        { status: 404 }
      );
    }
    
    const deleted = rulesStore.splice(index, 1)[0];
    
    return NextResponse.json({
      success: true,
      message: `路由规则 "${deleted.name}" 已删除`,
    });
  } catch (error) {
    console.error('Delete routing rule error:', error);
    return NextResponse.json(
      { success: false, error: '删除失败' },
      { status: 500 }
    );
  }
}
