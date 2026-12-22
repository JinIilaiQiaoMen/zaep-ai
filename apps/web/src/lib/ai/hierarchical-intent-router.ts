import { detectIntent as ruleDetectIntent, INTENT_PATTERNS } from './intent-engine';

export type MatchedLayer = 'rule' | 'semantic' | 'llm';

export type IntentCategory =
  | 'information'
  | 'task_management'
  | 'agent_management'
  | 'content_creation'
  | 'data_analysis'
  | 'collaboration'
  | 'knowledge'
  | 'other';

export interface HierarchicalIntentResult {
  intent: string;
  confidence: number;
  category: IntentCategory;
  entities: Record<string, any>;
  matchedLayer: MatchedLayer;
  skill?: string;
  action?: string;
}

export type ComplexityLevel = 'simple' | 'medium' | 'complex';

export interface ComplexityAssessment {
  level: ComplexityLevel;
  reasons: string[];
  suggestedApproach: string;
  estimatedSteps: number;
}

export interface DetectIntentOptions {
  enableSemantic?: boolean;
  enableLLM?: boolean;
  semanticThreshold?: number;
  llmThreshold?: number;
}

export interface SemanticRouterAdapter {
  embed(text: string): Promise<number[]>;
  similarity(vec1: number[], vec2: number[]): Promise<number>;
  intentEmbeddings?: Map<string, number[]>;
}

export interface LLMClassifierAdapter {
  classify(message: string, intents: string[]): Promise<{ intent: string; confidence: number }>;
}

const INTENT_CATEGORY_MAP: Record<string, IntentCategory> = {
  news: 'information',
  weather: 'information',
  search: 'information',
  translate: 'information',
  calculate: 'information',
  task_create: 'task_management',
  list_tasks: 'task_management',
  agent_create: 'agent_management',
  list_agents: 'agent_management',
  knowledge_query: 'knowledge',
  code_review: 'other',
  debug: 'other',
  planning: 'other',
  architecture: 'other',
  business_review: 'other',
  tech_review: 'other',
  testing: 'other',
  deployment: 'other',
  security: 'other',
  performance: 'other',
};

const COMPLEX_ACTION_KEYWORDS = [
  '全套', '完整方案', '团队协作', '分工', '多角色',
  '全面', '整体', '端到端', '一站式',
];

const SYSTEM_LEVEL_KEYWORDS = [
  '系统', '平台', '应用', '网站', '小程序', 'App',
  '界面', '登录页', '注册页', '首页', 'dashboard',
  '模块', '组件库', '架构', '框架',
];

const MEDIUM_TASK_DOMAINS = [
  '设计', '开发', '编程', '代码', '功能',
  '优化', '重构', '测试', '部署', '集成',
  '分析报告', '方案', '策划案', '营销策略',
];

const ACTION_VERBS = [
  '查', '找', '搜索', '创建', '生成', '写', '分析',
  '计算', '翻译', '设计', '规划', '测试', '部署',
  '审查', '调试', '优化', '整理', '汇总', '统计',
];

export class HierarchicalIntentRouter {
  private semanticRouter?: SemanticRouterAdapter;
  private llmClassifier?: LLMClassifierAdapter;

  constructor(options?: {
    semanticRouter?: SemanticRouterAdapter;
    llmClassifier?: LLMClassifierAdapter;
  }) {
    this.semanticRouter = options?.semanticRouter;
    this.llmClassifier = options?.llmClassifier;
  }

  async detectIntent(
    message: string,
    options: DetectIntentOptions = {}
  ): Promise<HierarchicalIntentResult> {
    const {
      enableSemantic = true,
      enableLLM = true,
      semanticThreshold = 0.7,
      llmThreshold = 0.5,
    } = options;

    const ruleResult = this.layer1RuleMatch(message);

    if (ruleResult.confidence >= 0.9) {
      return ruleResult;
    }

    if (ruleResult.confidence >= 0.7) {
      if (enableSemantic && this.semanticRouter) {
        const semanticResult = await this.layer2SemanticMatch(message, ruleResult);
        if (semanticResult.confidence >= semanticThreshold) {
          return semanticResult;
        }
      }
      return ruleResult;
    }

    if (enableSemantic && this.semanticRouter) {
      const semanticResult = await this.layer2SemanticMatch(message, ruleResult);
      if (semanticResult.confidence >= semanticThreshold) {
        return semanticResult;
      }

      if (enableLLM && this.llmClassifier) {
        const llmResult = await this.layer3LLMClassify(message);
        if (llmResult.confidence >= llmThreshold) {
          return llmResult;
        }
      }
    } else if (enableLLM && this.llmClassifier) {
      const llmResult = await this.layer3LLMClassify(message);
      if (llmResult.confidence >= llmThreshold) {
        return llmResult;
      }
    }

    return ruleResult;
  }

  private layer1RuleMatch(message: string): HierarchicalIntentResult {
    const result = ruleDetectIntent(message);
    const category = this.getIntentCategory(result.intent);

    return {
      intent: result.intent,
      confidence: result.confidence,
      category,
      entities: result.entities || {},
      matchedLayer: 'rule',
      skill: result.skill,
      action: result.action,
    };
  }

  private async layer2SemanticMatch(
    message: string,
    ruleResult: HierarchicalIntentResult
  ): Promise<HierarchicalIntentResult> {
    if (!this.semanticRouter) {
      return ruleResult;
    }

    try {
      const allIntents = INTENT_PATTERNS.map(p => p.intent);
      const messageEmbedding = await this.semanticRouter.embed(message);

      let bestIntent = ruleResult.intent;
      let bestSimilarity = 0;

      for (const intent of allIntents) {
        const pattern = INTENT_PATTERNS.find(p => p.intent === intent);
        if (!pattern) continue;

        const intentText = pattern.keywords.join(' ');
        const intentEmbedding = await this.semanticRouter.embed(intentText);
        const similarity = await this.semanticRouter.similarity(messageEmbedding, intentEmbedding);

        if (similarity > bestSimilarity) {
          bestSimilarity = similarity;
          bestIntent = intent;
        }
      }

      const combinedConfidence = Math.min(1, ruleResult.confidence * 0.6 + bestSimilarity * 0.4);
      const pattern = INTENT_PATTERNS.find(p => p.intent === bestIntent);

      return {
        intent: bestIntent,
        confidence: combinedConfidence,
        category: this.getIntentCategory(bestIntent),
        entities: ruleResult.entities,
        matchedLayer: 'semantic',
        skill: pattern?.skill,
        action: pattern?.action,
      };
    } catch {
      return ruleResult;
    }
  }

  private async layer3LLMClassify(message: string): Promise<HierarchicalIntentResult> {
    if (!this.llmClassifier) {
      return {
        intent: 'general',
        confidence: 0.3,
        category: 'other',
        entities: {},
        matchedLayer: 'llm',
      };
    }

    try {
      const allIntents = INTENT_PATTERNS.map(p => p.intent);
      const result = await this.llmClassifier.classify(message, allIntents);
      const pattern = INTENT_PATTERNS.find(p => p.intent === result.intent);

      return {
        intent: result.intent,
        confidence: result.confidence,
        category: this.getIntentCategory(result.intent),
        entities: {},
        matchedLayer: 'llm',
        skill: pattern?.skill,
        action: pattern?.action,
      };
    } catch {
      return {
        intent: 'general',
        confidence: 0.3,
        category: 'other',
        entities: {},
        matchedLayer: 'llm',
      };
    }
  }

  classifyComplexity(
    message: string,
    intentResult: HierarchicalIntentResult
  ): ComplexityAssessment {
    const reasons: string[] = [];
    let estimatedSteps = 1;
    let complexityScore = 0;

    for (const keyword of COMPLEX_ACTION_KEYWORDS) {
      if (message.includes(keyword)) {
        reasons.push(`包含复杂关键词"${keyword}"`);
        complexityScore += 3;
      }
    }

    let systemLevelKeyword = false;
    for (const keyword of SYSTEM_LEVEL_KEYWORDS) {
      if (message.toLowerCase().includes(keyword.toLowerCase())) {
        systemLevelKeyword = true;
        reasons.push(`涉及系统级产出："${keyword}"`);
        complexityScore += 2;
        break;
      }
    }

    let mediumDomainHit = false;
    for (const domain of MEDIUM_TASK_DOMAINS) {
      if (message.toLowerCase().includes(domain.toLowerCase())) {
        mediumDomainHit = true;
        reasons.push(`${domain}类任务通常需要多步处理`);
        complexityScore += 1;
        break;
      }
    }

    const actionCount = this.countActions(message);
    if (actionCount > 0) {
      reasons.push(`检测到 ${actionCount} 个动作`);
      estimatedSteps = Math.max(estimatedSteps, actionCount);
      complexityScore += Math.min(actionCount, 3);
    }

    const category = intentResult.category;
    if (category === 'data_analysis' || category === 'content_creation') {
      reasons.push(`${category} 类任务通常需要多步处理`);
      estimatedSteps = Math.max(estimatedSteps, 2);
      complexityScore += 1;
    }

    if (category === 'collaboration') {
      reasons.push('协作类任务需要多角色参与');
      estimatedSteps = Math.max(estimatedSteps, 3);
      complexityScore += 2;
    }

    let level: ComplexityLevel;
    let hasComplexKeyword = COMPLEX_ACTION_KEYWORDS.some(k => message.includes(k));

    if (hasComplexKeyword || complexityScore >= 4 || category === 'collaboration' || actionCount > 3) {
      level = 'complex';
      estimatedSteps = Math.max(estimatedSteps, 4);
    } else if (complexityScore >= 2 || mediumDomainHit || systemLevelKeyword || actionCount >= 2 ||
               category === 'data_analysis' || category === 'content_creation') {
      level = 'medium';
      estimatedSteps = Math.max(estimatedSteps, 2);
    } else {
      level = 'simple';
      estimatedSteps = 1;
    }

    const suggestedApproach = this.getSuggestedApproach(level, intentResult);

    if (reasons.length === 0) {
      reasons.push('单步简单任务');
    }

    return {
      level,
      reasons,
      suggestedApproach,
      estimatedSteps,
    };
  }

  private countActions(message: string): number {
    let count = 0;
    const lowerMessage = message.toLowerCase();

    for (const verb of ACTION_VERBS) {
      const regex = new RegExp(verb, 'gi');
      const matches = lowerMessage.match(regex);
      if (matches) {
        count += matches.length;
      }
    }

    const andMatches = message.match(/并|且|和|同时|然后|接着|再/g);
    if (andMatches) {
      count = Math.max(count, andMatches.length + 1);
    }

    return count;
  }

  private getSuggestedApproach(
    level: ComplexityLevel,
    intentResult: HierarchicalIntentResult
  ): string {
    switch (level) {
      case 'simple':
        return intentResult.skill || intentResult.action
          ? `直接调用 ${intentResult.skill || intentResult.action} 工具`
          : '单工具直接执行';
      case 'medium':
        return '单个 Agent 按步骤编排执行';
      case 'complex':
        return '多 Agent 协作，任务分解后并行/串行执行';
      default:
        return '直接执行';
    }
  }

  getIntentCategory(intent: string): IntentCategory {
    return INTENT_CATEGORY_MAP[intent] || 'other';
  }
}

export default HierarchicalIntentRouter;
