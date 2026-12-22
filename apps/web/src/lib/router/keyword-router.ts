/**
 * 关键词路由器
 * 
 * 基于关键词精确匹配的路由策略
 */

import type { AgentSkill, AgentRecommendation, TaskComplexity } from './types';
import { getCachedAgents } from './parser';

/**
 * 计算关键词匹配分数
 */
function calculateKeywordScore(input: string, agent: AgentSkill): {
  score: number;
  matchedKeywords: string[];
} {
  const lowerInput = input.toLowerCase();
  const matchedKeywords: string[] = [];
  let totalWeight = 0;
  
  for (const keyword of agent.keywords) {
    const lowerKeyword = keyword.toLowerCase();
    
    // 完全匹配
    if (lowerInput.includes(lowerKeyword)) {
      matchedKeywords.push(keyword);
      // 根据关键词长度计算权重
      totalWeight += keyword.length / 2 + 1;
    }
  }
  
  // 归一化分数 (0-1)
  const maxPossibleScore = agent.keywords.length * 5; // 假设每个关键词最大权重为 5
  const score = Math.min(totalWeight / maxPossibleScore, 1);
  
  return { score, matchedKeywords };
}

/**
 * 评估任务复杂度
 */
function assessComplexity(input: string, matchedAgents: number): TaskComplexity {
  const indicators = {
    multiStep: ['然后', '接着', '之后', '第一步', '第二步', '最后', '完成'],
    complex: ['详细', '完整', '全面', '深入', '分析', '规划', '设计'],
    moderate: ['比较', '评估', '选择', '优化', '改进', '整合'],
  };
  
  const lowerInput = input.toLowerCase();
  
  // 检查多步骤指示词
  if (indicators.multiStep.some(ind => lowerInput.includes(ind))) {
    return 'multi-step';
  }
  
  // 检查复杂任务指示词
  if (indicators.complex.some(ind => lowerInput.includes(ind))) {
    return 'complex';
  }
  
  // 检查中等复杂度指示词
  if (indicators.moderate.some(ind => lowerInput.includes(ind))) {
    return 'moderate';
  }
  
  // 根据匹配的智能体数量判断
  if (matchedAgents > 3) {
    return 'complex';
  } else if (matchedAgents > 1) {
    return 'moderate';
  }
  
  return 'simple';
}

/**
 * 关键词路由结果
 */
export interface KeywordRouteResult {
  recommendations: AgentRecommendation[];
  complexity: TaskComplexity;
  matchedAgentCount: number;
}

/**
 * 执行关键词路由
 */
export function keywordRoute(input: string): KeywordRouteResult {
  const agents = getCachedAgents();
  const recommendations: AgentRecommendation[] = [];
  
  for (const [name, agent] of agents) {
    const { score, matchedKeywords } = calculateKeywordScore(input, agent);
    
    if (score > 0) {
      recommendations.push({
        agent: name,
        confidence: score,
        matchSource: 'keyword',
        matchedKeywords,
        loadFactor: (agent.currentLoad || 0) / (agent.maxCapacity || 5),
      });
    }
  }
  
  // 按置信度降序排序
  recommendations.sort((a, b) => b.confidence - a.confidence);
  
  const complexity = assessComplexity(input, recommendations.length);
  
  return {
    recommendations,
    complexity,
    matchedAgentCount: recommendations.length,
  };
}

/**
 * 获取精确匹配的智能体
 */
export function getExactMatch(input: string, threshold = 0.7): AgentRecommendation | null {
  const result = keywordRoute(input);
  
  if (result.recommendations.length === 0) {
    return null;
  }
  
  const top = result.recommendations[0];
  if (top.confidence >= threshold) {
    return top;
  }
  
  return null;
}

/**
 * 批量关键词路由
 */
export function batchKeywordRoute(inputs: string[]): Map<string, KeywordRouteResult> {
  const results = new Map<string, KeywordRouteResult>();
  
  for (const input of inputs) {
    results.set(input, keywordRoute(input));
  }
  
  return results;
}

/**
 * 提取输入中的关键实体
 */
export function extractEntities(input: string): {
  agents: string[];
  actions: string[];
  topics: string[];
} {
  const agents = getCachedAgents();
  const lowerInput = input.toLowerCase();
  
  const result = {
    agents: [] as string[],
    actions: [] as string[],
    topics: [] as string[],
  };
  
  // 提取提到的智能体
  for (const [name, agent] of agents) {
    if (lowerInput.includes(name.toLowerCase()) || 
        lowerInput.includes(agent.role.toLowerCase())) {
      result.agents.push(name);
    }
  }
  
  // 动作动词
  const actionVerbs = ['写', '创建', '生成', '分析', '设计', '优化', '修复', '审核', '规划', '制定'];
  for (const verb of actionVerbs) {
    if (lowerInput.includes(verb)) {
      result.actions.push(verb);
    }
  }
  
  // 主题关键词
  const topicKeywords = ['方案', '报告', '文档', '代码', '架构', '策略', '计划', '流程'];
  for (const topic of topicKeywords) {
    if (lowerInput.includes(topic)) {
      result.topics.push(topic);
    }
  }
  
  return result;
}
