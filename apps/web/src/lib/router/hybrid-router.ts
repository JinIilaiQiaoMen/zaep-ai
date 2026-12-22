/**
 * 混合路由器
 * 
 * 结合关键词匹配和语义相似度的智能路由策略
 */

import type { 
  AgentRecommendation, 
  RoutingResult, 
  HybridRouterConfig,
  TaskComplexity,
  RoutingStrategy,
} from './types';
import { DEFAULT_HYBRID_CONFIG } from './types';
import { keywordRoute } from './keyword-router';
import { semanticRoute } from './semantic-router';
import { getCachedAgents } from './parser';

/**
 * 根据策略选择路由方法
 */
function selectStrategy(input: string, config: HybridRouterConfig): RoutingStrategy {
  if (config.strategy !== 'adaptive') {
    return config.strategy;
  }
  
  // 自适应策略：根据输入特征选择最佳方法
  const inputLength = input.length;
  const hasKeywords = /[技术|营销|财务|运营|人事|战略|决策|开发|设计]/.test(input);
  
  // 短输入 + 包含明确关键词 -> 关键词优先
  if (inputLength < 50 && hasKeywords) {
    return 'keyword-first';
  }
  
  // 长输入或描述性内容 -> 语义优先
  if (inputLength > 100) {
    return 'semantic-first';
  }
  
  // 默认使用混合策略
  return 'hybrid';
}

/**
 * 合并关键词和语义结果
 */
function mergeResults(
  keywordRecs: AgentRecommendation[],
  semanticRecs: AgentRecommendation[],
  config: HybridRouterConfig
): AgentRecommendation[] {
  const merged = new Map<string, AgentRecommendation>();
  
  // 添加关键词结果
  for (const rec of keywordRecs) {
    merged.set(rec.agent, {
      ...rec,
      confidence: rec.confidence * (1 - config.feedbackWeight),
    });
  }
  
  // 合并语义结果
  for (const rec of semanticRecs) {
    const existing = merged.get(rec.agent);
    if (existing) {
      // 加权合并
      existing.confidence = Math.max(
        existing.confidence,
        rec.confidence * (1 - config.feedbackWeight)
      );
      // 标记为混合匹配
      existing.matchSource = 'keyword';
    } else {
      merged.set(rec.agent, rec);
    }
  }
  
  // 转换为数组并排序
  const results = Array.from(merged.values());
  results.sort((a, b) => b.confidence - a.confidence);
  
  return results;
}

/**
 * 应用负载均衡
 */
function applyLoadBalancing(
  recommendations: AgentRecommendation[],
  config: HybridRouterConfig
): AgentRecommendation[] {
  if (!config.considerLoad) {
    return recommendations;
  }
  
  const agents = getCachedAgents();
  
  return recommendations.map(rec => {
    const agent = agents.get(rec.agent);
    if (!agent) return rec;
    
    const loadFactor = (agent.currentLoad || 0) / (agent.maxCapacity || 5);
    
    // 如果负载超过 80%，降低置信度
    if (loadFactor > 0.8) {
      rec.confidence *= (1 - loadFactor * 0.5);
    }
    
    rec.loadFactor = loadFactor;
    return rec;
  });
}

/**
 * 生成路由原因说明
 */
function generateReason(
  primary: AgentRecommendation,
  complexity: TaskComplexity,
  strategy: RoutingStrategy
): string {
  const parts: string[] = [];
  
  // 匹配来源
  if (primary.matchSource === 'keyword') {
    parts.push(`关键词精确匹配: ${primary.matchedKeywords?.join(', ') || '相关关键词'}`);
  } else if (primary.matchSource === 'semantic') {
    parts.push(`语义相似度匹配 (分数: ${primary.similarityScore?.toFixed(2) || 'N/A'})`);
  }
  
  // 置信度
  parts.push(`置信度: ${(primary.confidence * 100).toFixed(0)}%`);
  
  // 策略
  parts.push(`策略: ${strategy}`);
  
  return parts.join(' | ');
}

/**
 * 判断是否需要人工确认
 */
function needsConfirmation(
  primary: AgentRecommendation,
  alternatives: AgentRecommendation[],
  complexity: TaskComplexity,
  config: HybridRouterConfig
): boolean {
  // 置信度过低
  if (primary.confidence < config.confirmationThreshold) {
    return true;
  }
  
  // 复杂任务
  if (complexity === 'complex' || complexity === 'multi-step') {
    return true;
  }
  
  // 有多个相近的备选
  if (alternatives.length > 0) {
    const secondBest = alternatives[0];
    if (secondBest && (primary.confidence - secondBest.confidence) < 0.2) {
      return true;
    }
  }
  
  return false;
}

/**
 * 执行混合路由
 */
export async function hybridRoute(
  input: string,
  config: HybridRouterConfig = DEFAULT_HYBRID_CONFIG
): Promise<RoutingResult> {
  const strategy = selectStrategy(input, config);
  
  let recommendations: AgentRecommendation[] = [];
  let complexity: TaskComplexity = 'simple';
  
  switch (strategy) {
    case 'keyword-first': {
      const keywordResult = keywordRoute(input);
      recommendations = keywordResult.recommendations;
      complexity = keywordResult.complexity;
      
      // 如果关键词置信度不足，尝试语义匹配
      if (recommendations.length === 0 || recommendations[0].confidence < config.keywordThreshold) {
        const semanticResult = semanticRoute(input);
        recommendations = mergeResults(recommendations, semanticResult.recommendations, config);
      }
      break;
    }
    
    case 'semantic-first': {
      const semanticResult = semanticRoute(input);
      recommendations = semanticResult.recommendations;
      
      // 如果语义相似度不足，尝试关键词匹配
      if (recommendations.length === 0 || recommendations[0].confidence < config.semanticThreshold) {
        const keywordResult = keywordRoute(input);
        recommendations = mergeResults(keywordResult.recommendations, recommendations, config);
        complexity = keywordResult.complexity;
      }
      break;
    }
    
    case 'hybrid':
    default: {
      const keywordResult = keywordRoute(input);
      const semanticResult = semanticRoute(input);
      recommendations = mergeResults(
        keywordResult.recommendations,
        semanticResult.recommendations,
        config
      );
      complexity = keywordResult.complexity;
      break;
    }
  }
  
  // 应用负载均衡
  recommendations = applyLoadBalancing(recommendations, config);
  
  // 确保有结果
  if (recommendations.length === 0) {
    // 回退到 CEO
    recommendations.push({
      agent: 'ceo',
      confidence: 0.3,
      matchSource: 'fallback',
      loadFactor: 0,
    });
  }
  
  const primary = recommendations[0];
  const alternatives = recommendations.slice(1, config.maxAlternatives + 1);
  const requiresConfirmation = needsConfirmation(primary, alternatives, complexity, config);
  const reason = generateReason(primary, complexity, strategy);
  
  return {
    primary,
    alternatives,
    complexity,
    requiresConfirmation,
    reason,
    timestamp: new Date().toISOString(),
    strategy,
  };
}

/**
 * 获取智能体推荐列表
 */
export async function getAgentRecommendations(
  input: string,
  topK: number = 5,
  config: HybridRouterConfig = DEFAULT_HYBRID_CONFIG
): Promise<AgentRecommendation[]> {
  const result = await hybridRoute(input, config);
  return [result.primary, ...result.alternatives].slice(0, topK);
}

/**
 * 预热路由引擎
 */
export async function warmupRouter(): Promise<void> {
  // 执行一些示例路由以预热缓存
  const examples = [
    '帮我写一份营销方案',
    '设计系统架构',
    '制定年度预算',
    '优化运营流程',
    '招聘技术人才',
  ];
  
  for (const example of examples) {
    await hybridRoute(example);
  }
  
// // console.log('Router engine warmed up');
}

// 导出类型和常量
export type { HybridRouterConfig, RoutingResult, AgentRecommendation };
export { DEFAULT_HYBRID_CONFIG };
