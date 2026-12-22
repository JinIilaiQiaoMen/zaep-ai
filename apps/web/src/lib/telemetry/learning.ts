/**
 * 学习引擎
 * 
 * 从反馈中学习，优化路由权重和规则
 */

import type { LearningRule, LearningStatistics, FeedbackRecord } from './types';
import { getFeedbackCollector } from './collector';

// ==========================================
// 学习规则存储
// ==========================================

const rulesStore: LearningRule[] = [];

// 初始化一些默认规则
const defaultRules: LearningRule[] = [
  {
    id: 'rule-keyword-tech',
    name: '技术关键词路由到CTO',
    type: 'keyword_boost',
    condition: { keywords: ['技术', '开发', '代码', '架构', 'API'] },
    action: { targetAgent: 'cto', weightAdjustment: 0.3, priority: 1 },
    confidence: 0.9,
    source: 'manual',
    createdAt: new Date().toISOString(),
    applicationCount: 0,
  },
  {
    id: 'rule-keyword-marketing',
    name: '营销关键词路由到CMO',
    type: 'keyword_boost',
    condition: { keywords: ['营销', '推广', '品牌', '市场', '广告'] },
    action: { targetAgent: 'cmo', weightAdjustment: 0.3, priority: 1 },
    confidence: 0.9,
    source: 'manual',
    createdAt: new Date().toISOString(),
    applicationCount: 0,
  },
  {
    id: 'rule-keyword-finance',
    name: '财务关键词路由到CFO',
    type: 'keyword_boost',
    condition: { keywords: ['财务', '预算', '成本', '投资', '资金'] },
    action: { targetAgent: 'cfo', weightAdjustment: 0.3, priority: 1 },
    confidence: 0.9,
    source: 'manual',
    createdAt: new Date().toISOString(),
    applicationCount: 0,
  },
  {
    id: 'rule-keyword-operation',
    name: '运营关键词路由到COO',
    type: 'keyword_boost',
    condition: { keywords: ['运营', '流程', '质量', '供应链', '效率'] },
    action: { targetAgent: 'coo', weightAdjustment: 0.3, priority: 1 },
    confidence: 0.9,
    source: 'manual',
    createdAt: new Date().toISOString(),
    applicationCount: 0,
  },
  {
    id: 'rule-keyword-hr',
    name: '人事关键词路由到HR',
    type: 'keyword_boost',
    condition: { keywords: ['招聘', '培训', '绩效', '员工', '人事'] },
    action: { targetAgent: 'hr', weightAdjustment: 0.3, priority: 1 },
    confidence: 0.9,
    source: 'manual',
    createdAt: new Date().toISOString(),
    applicationCount: 0,
  },
];

// 初始化规则
rulesStore.push(...defaultRules);

// ==========================================
// 学习引擎
// ==========================================

/**
 * 获取学习引擎
 */
export function getLearningEngine() {
  return {
    /**
     * 从反馈中学习
     */
    async learnFromFeedback(feedback: FeedbackRecord): Promise<LearningRule | null> {
      // 只有纠正类型的反馈才生成新规则
      if (feedback.type !== 'correction' || !feedback.correctAgent) {
        return null;
      }
      
      // 检查是否已有类似规则
      const existingRule = rulesStore.find(
        r => r.type === 'keyword_boost' &&
             r.action.targetAgent === feedback.correctAgent &&
             r.condition.keywords?.some(kw => feedback.userInput.includes(kw))
      );
      
      if (existingRule) {
        // 增强现有规则的置信度
        existingRule.confidence = Math.min(existingRule.confidence + 0.05, 1.0);
        existingRule.applicationCount++;
        return existingRule;
      }
      
      // 提取关键词
      const keywords = extractKeywords(feedback.userInput);
      
      // 创建新规则
      const newRule: LearningRule = {
        id: `rule-feedback-${Date.now()}`,
        name: `从反馈学习: ${feedback.correctAgent}`,
        type: 'keyword_boost',
        condition: { keywords },
        action: {
          targetAgent: feedback.correctAgent,
          weightAdjustment: 0.2,
          priority: 2,
        },
        confidence: 0.6,
        source: 'user_feedback',
        createdAt: new Date().toISOString(),
        applicationCount: 0,
      };
      
      rulesStore.push(newRule);
      
      return newRule;
    },
    
    /**
     * 批量学习
     */
    async batchLearn(): Promise<{
      processed: number;
      newRules: number;
      updatedRules: number;
    }> {
      const feedbackCollector = getFeedbackCollector();
      const recentFeedback = feedbackCollector.getFeedback(100);
      
      let processed = 0;
      let newRules = 0;
      let updatedRules = 0;
      
      for (const feedback of recentFeedback) {
        if (feedback.type === 'correction') {
          processed++;
          const result = await this.learnFromFeedback(feedback);
          if (result) {
            if (result.source === 'user_feedback') {
              newRules++;
            } else {
              updatedRules++;
            }
          }
        }
      }
      
      return { processed, newRules, updatedRules };
    },
    
    /**
     * 获取适用的规则
     */
    getApplicableRules(input: string): LearningRule[] {
      const lowerInput = input.toLowerCase();
      
      return rulesStore
        .filter(rule => {
          // 检查关键词条件
          if (rule.condition.keywords) {
            return rule.condition.keywords.some(kw => 
              lowerInput.includes(kw.toLowerCase())
            );
          }
          return false;
        })
        .sort((a, b) => (b.action.priority || 0) - (a.action.priority || 0));
    },
    
    /**
     * 应用规则调整权重
     */
    applyRules(
      input: string,
      baseScores: Map<string, number>
    ): Map<string, number> {
      const applicableRules = this.getApplicableRules(input);
      const adjustedScores = new Map(baseScores);
      
      for (const rule of applicableRules) {
        const targetAgent = rule.action.targetAgent;
        const currentScore = adjustedScores.get(targetAgent) || 0;
        
        // 根据规则类型调整
        if (rule.type === 'keyword_boost') {
          adjustedScores.set(
            targetAgent,
            currentScore + rule.action.weightAdjustment * rule.confidence
          );
        } else if (rule.type === 'keyword_penalty') {
          adjustedScores.set(
            targetAgent,
            Math.max(0, currentScore - rule.action.weightAdjustment * rule.confidence)
          );
        }
        
        // 更新应用次数
        rule.applicationCount++;
        rule.lastApplied = new Date().toISOString();
      }
      
      return adjustedScores;
    },
    
    /**
     * 获取所有规则
     */
    getRules(): LearningRule[] {
      return [...rulesStore];
    },
    
    /**
     * 获取规则
     */
    getRule(ruleId: string): LearningRule | undefined {
      return rulesStore.find(r => r.id === ruleId);
    },
    
    /**
     * 添加规则
     */
    addRule(rule: Omit<LearningRule, 'id' | 'createdAt' | 'applicationCount'>): LearningRule {
      const newRule: LearningRule = {
        ...rule,
        id: `rule-${Date.now()}`,
        createdAt: new Date().toISOString(),
        applicationCount: 0,
      };
      
      rulesStore.push(newRule);
      return newRule;
    },
    
    /**
     * 删除规则
     */
    deleteRule(ruleId: string): boolean {
      const index = rulesStore.findIndex(r => r.id === ruleId);
      if (index >= 0) {
        rulesStore.splice(index, 1);
        return true;
      }
      return false;
    },
    
    /**
     * 获取学习统计
     */
    getStatistics(): LearningStatistics {
      const activeRules = rulesStore.filter(r => r.confidence >= 0.5);
      const feedbackDerivedRules = rulesStore.filter(r => r.source === 'user_feedback');
      
      const totalConfidence = rulesStore.reduce((sum, r) => sum + r.confidence, 0);
      
      return {
        totalRules: rulesStore.length,
        activeRules: activeRules.length,
        feedbackDerivedRules: feedbackDerivedRules.length,
        averageConfidence: rulesStore.length > 0 ? totalConfidence / rulesStore.length : 0,
        lastLearningTime: feedbackDerivedRules.length > 0
          ? feedbackDerivedRules[feedbackDerivedRules.length - 1].createdAt
          : undefined,
      };
    },
  };
}

/**
 * 从输入中提取关键词
 */
function extractKeywords(input: string): string[] {
  // 简单的关键词提取
  // 移除常见停用词
  const stopWords = new Set([
    '的', '了', '是', '在', '有', '和', '与', '或', '等', '这', '那', '我', '你', '他',
    '她', '它', '们', '帮', '帮我', '请', '要', '想', '需要', '可以', '能', '会', '应该',
  ]);
  
  // 分词 (简单实现)
  const segments: string[] = [];
  let current = '';
  
  for (const char of input) {
    if (/[\u4e00-\u9fa5]/.test(char)) {
      current += char;
    } else {
      if (current.length > 1 && !stopWords.has(current)) {
        segments.push(current);
      }
      current = '';
    }
  }
  
  if (current.length > 1 && !stopWords.has(current)) {
    segments.push(current);
  }
  
  // 返回前3个最长的片段
  return segments
    .sort((a, b) => b.length - a.length)
    .slice(0, 3);
}

/**
 * 初始化学习引擎
 */
export function initializeLearningEngine(): void {
// // console.log('Learning engine initialized with', defaultRules.length, 'default rules');
}
