/**
 * 结果评审器
 *
 * 提供任务结果的自动评审功能，支持多维度评审和迭代改进
 */

// ==================== 类型定义 ====================

/**
 * 评审维度
 */
export type ReviewDimension = 'accuracy' | 'completeness' | 'quality' | 'format';

/**
 * 评审等级
 */
export type ReviewGrade = 'excellent' | 'good' | 'acceptable' | 'needs_improvement' | 'unacceptable';

/**
 * 单维度评审结果
 */
export interface DimensionReview {
  /** 评审维度 */
  dimension: ReviewDimension;
  /** 评分（0-100） */
  score: number;
  /** 评审等级 */
  grade: ReviewGrade;
  /** 评审意见 */
  comments: string;
  /** 具体问题列表 */
  issues?: string[];
  /** 改进建议 */
  suggestions?: string[];
}

/**
 * 评审结果
 */
export interface ReviewResult {
  /** 评审 ID */
  id: string;
  /** 被评审的任务 ID */
  taskId: string;
  /** 评审轮次 */
  round: number;
  /** 各维度评审结果 */
  dimensions: DimensionReview[];
  /** 综合评分 */
  overallScore: number;
  /** 综合等级 */
  overallGrade: ReviewGrade;
  /** 综合评审意见 */
  overallComments: string;
  /** 是否通过评审 */
  passed: boolean;
  /** 需要改进的维度 */
  needsImprovement: ReviewDimension[];
  /** 评审时间 */
  timestamp: string;
  /** 评审耗时（毫秒） */
  duration?: number;
}

/**
 * 评审配置
 */
export interface ReviewConfig {
  /** 各维度的权重 */
  weights: Record<ReviewDimension, number>;
  /** 通过阈值（综合评分） */
  passThreshold: number;
  /** 各维度的最低分数 */
  minDimensionScores: Record<ReviewDimension, number>;
  /** 最大迭代轮次 */
  maxIterations: number;
  /** 是否自动触发迭代改进 */
  autoIterate: boolean;
}

/**
 * 评审输入
 */
export interface ReviewInput {
  /** 任务 ID */
  taskId: string;
  /** 任务描述 */
  taskDescription: string;
  /** 任务输出内容 */
  content: string;
  /** 期望的输出格式描述 */
  expectedFormat?: string;
  /** 参考标准或要求 */
  criteria?: string[];
  /** 上下文信息 */
  context?: Record<string, unknown>;
}

// ==================== 新增：增强版类型定义 ====================

/**
 * 维度详情
 */
export interface ReviewDimensionDetail {
  /** 评分（0-100） */
  score: number;
  /** 问题列表 */
  issues: string[];
  /** 详细说明 */
  details: string;
}

/**
 * 评审反馈（结构化）
 */
export interface ReviewFeedback {
  /** 准确性维度 */
  accuracy: ReviewDimensionDetail;
  /** 完整性维度 */
  completeness: ReviewDimensionDetail;
  /** 质量维度 */
  quality: ReviewDimensionDetail;
  /** 格式维度 */
  format: ReviewDimensionDetail;
  /** 加权总分 */
  overallScore: number;
  /** 是否通过 */
  passed: boolean;
  /** 详细反馈（给执行Agent看的修改建议） */
  feedback: string;
  /** 改进建议列表 */
  suggestions: string[];
  /** 严重问题列表 */
  criticalIssues: string[];
}

/**
 * 快速评审结果
 */
export interface QuickReviewResult {
  /** 是否通过快速评审 */
  passed: boolean;
  /** 格式维度详情 */
  format: ReviewDimensionDetail;
  /** 完整性维度详情 */
  completeness: ReviewDimensionDetail;
  /** 综合得分 */
  overallScore: number;
  /** 快速评审反馈 */
  feedback: string;
  /** 严重问题列表 */
  criticalIssues: string[];
}

/**
 * 深度评审结果
 */
export interface DeepReviewResult extends ReviewFeedback {
  /** 评审 ID */
  id: string;
  /** 任务 ID */
  taskId: string;
  /** 评审时间 */
  timestamp: string;
  /** 评审耗时（毫秒） */
  duration?: number;
}

/**
 * 完整评审结果
 */
export interface FullReviewResult {
  /** 快速评审结果 */
  quickReview: QuickReviewResult;
  /** 深度评审结果（快速评审通过后才有） */
  deepReview?: DeepReviewResult;
  /** 最终是否通过 */
  passed: boolean;
  /** 最终反馈 */
  feedback: string;
}

/**
 * 迭代评审结果
 */
export interface IterationReviewResult {
  /** 任务 ID */
  taskId: string;
  /** 迭代轮次 */
  iterations: number;
  /** 最大迭代次数 */
  maxIterations: number;
  /** 最终是否通过 */
  passed: boolean;
  /** 状态：success | failed | max_iterations */
  status: 'success' | 'failed' | 'max_iterations';
  /** 最终内容 */
  finalContent: string;
  /** 最终评审结果 */
  finalReview: ReviewFeedback;
  /** 评审历史 */
  history: Array<{
    round: number;
    content: string;
    review: ReviewFeedback;
  }>;
}

/**
 * LLM 调用接口
 */
export interface LLMProvider {
  /**
   * 调用 LLM 生成回复
   */
  generate(messages: Array<{ role: string; content: string }>): Promise<string>;
}

/**
 * 增强版评审配置
 */
export interface EnhancedReviewConfig {
  /** 快速评审通过阈值 */
  quickPassThreshold: number;
  /** 深度评审通过阈值 */
  deepPassThreshold: number;
  /** 各维度权重 */
  weights: Record<ReviewDimension, number>;
  /** 最大迭代轮次 */
  maxIterations: number;
  /** 各维度最低分数（深度评审） */
  minDimensionScores: Record<ReviewDimension, number>;
}

// ==================== 评审 Prompt 模板 ====================

export const REVIEW_PROMPTS: Record<ReviewDimension, string> = {
  accuracy: `你是一个严谨的准确性评审专家。请从以下方面评估内容的准确性：

1. **事实准确性**：陈述的事实和数据是否正确？
2. **逻辑准确性**：推理和论证是否严谨，有无逻辑漏洞？
3. **引用准确性**：引用的来源和数据是否可靠？
4. **一致性**：内容前后是否一致，有无自相矛盾？

评分标准：
- 90-100：事实完全准确，逻辑严密，无可争议
- 70-89：基本准确，有少量可改进之处
- 50-69：有明显的准确性问题需要修正
- 0-49：存在严重的错误或误导

请给出：
1. 评分（0-100）
2. 等级（excellent/good/acceptable/needs_improvement/unacceptable）
3. 具体问题列表
4. 改进建议`,

  completeness: `你是一个完整性评审专家。请从以下方面评估内容的完整性：

1. **覆盖范围**：是否覆盖了任务要求的所有方面？
2. **必要元素**：是否包含了所有必要的信息和元素？
3. **深度充分**：各部分的论述深度是否足够？
4. **关联完整**：各部分之间的关联是否完整？

评分标准：
- 90-100：完全覆盖所有要求，深度充分
- 70-89：覆盖主要要求，个别细节缺失
- 50-69：覆盖不足，有重要遗漏
- 0-49：严重不完整，缺少核心内容

请给出：
1. 评分（0-100）
2. 等级
3. 缺失内容清单
4. 补充建议`,

  quality: `你是一个质量评审专家。请从以下方面评估内容的质量：

1. **表达质量**：语言是否清晰、准确、专业？
2. **结构质量**：组织结构是否合理、逻辑流畅？
3. **创新质量**：是否有独到见解或创新思路？
4. **实用质量**：内容是否具有实际应用价值？

评分标准：
- 90-100：表达精炼，结构优秀，有创新，实用性高
- 70-89：表达良好，结构合理，有一定实用性
- 50-69：表达一般，结构可改进，实用性有限
- 0-49：表达差，结构混乱，缺乏实用性

请给出：
1. 评分（0-100）
2. 等级
3. 质量问题列表
4. 提升建议`,

  format: `你是一个格式规范性评审专家。请从以下方面评估内容的格式：

1. **格式规范**：是否符合要求的输出格式？
2. **排版清晰**：标题、段落、列表等是否清晰？
3. **可读性**：阅读体验是否良好？
4. **一致性**：格式风格是否统一？

评分标准：
- 90-100：格式完全规范，排版清晰，可读性优秀
- 70-89：格式基本规范，排版可接受
- 50-69：格式有偏差，排版需要改进
- 0-49：格式严重不规范，难以阅读

请给出：
1. 评分（0-100）
2. 等级
3. 格式问题列表
4. 格式修正建议`,
};

// ==================== 新增：深度评审 Prompt ====================

export const DEEP_REVIEW_SYSTEM_PROMPT = `你是一位专业的内容评审专家，擅长从准确性、完整性、质量和格式四个维度对内容进行深度评审。

请严格按照以下要求进行评审：
1. 逐项对四个维度进行打分（0-100分）
2. 每个维度列出具体的问题，问题需指明大致位置
3. 针对每个问题给出具体的修改建议
4. 输出严格的 JSON 格式，不要包含任何额外的解释文字

严重问题判定标准（满足任一即为严重问题）：
- 事实性错误或数据造假
- 核心内容缺失超过30%
- 逻辑混乱无法理解
- 格式完全不符合要求`;

export const DEEP_REVIEW_USER_PROMPT_TEMPLATE = `请对以下任务结果进行深度评审。

## 任务描述
{{taskDescription}}

## 任务结果
\`\`\`
{{content}}
\`\`\`

{{#expectedFormat}}
## 期望格式
{{expectedFormat}}
{{/expectedFormat}}

{{#criteria}}
## 评审标准
{{#each criteria}}
- {{this}}
{{/each}}
{{/criteria}}

{{#context}}
## 附加上下文
{{{context}}}
{{/context}}

## 输出格式要求
请严格输出以下 JSON 结构，不要包含任何额外的 Markdown 标记或解释文字：

{
  "accuracy": {
    "score": 0到100的整数,
    "issues": [
      {
        "description": "问题描述",
        "location": "大致位置（如：第2段、第3点等）",
        "suggestion": "修改建议"
      }
    ],
    "details": "本维度的总体评价"
  },
  "completeness": {
    "score": 0到100的整数,
    "issues": [...],
    "details": "本维度的总体评价"
  },
  "quality": {
    "score": 0到100的整数,
    "issues": [...],
    "details": "本维度的总体评价"
  },
  "format": {
    "score": 0到100的整数,
    "issues": [...],
    "details": "本维度的总体评价"
  },
  "overallScore": 加权总分,
  "passed": 是否通过（true/false）,
  "feedback": "给执行Agent的详细修改建议，按优先级排序",
  "suggestions": ["改进建议1", "改进建议2", ...],
  "criticalIssues": ["严重问题1", "严重问题2", ...]
}

注意：
- 请确保 JSON 格式完全正确，可以被 JSON.parse 解析
- 每个维度的 issues 数组可以为空数组
- criticalIssues 只列出严重问题，没有则为空数组
- suggestions 列出所有维度的改进建议，按重要性排序`;

// ==================== 结果评审器 ====================

/**
 * 评审记录存储
 */
const reviewStore: Map<string, ReviewResult[]> = new Map();

/**
 * 默认评审配置
 */
const DEFAULT_CONFIG: ReviewConfig = {
  weights: {
    accuracy: 0.35,
    completeness: 0.25,
    quality: 0.25,
    format: 0.15,
  },
  passThreshold: 70,
  minDimensionScores: {
    accuracy: 50,
    completeness: 50,
    quality: 40,
    format: 40,
  },
  maxIterations: 3,
  autoIterate: true,
};

/**
 * 获取结果评审器实例
 */
export function getResultReviewer(config?: Partial<ReviewConfig>) {
  const reviewConfig: ReviewConfig = {
    ...DEFAULT_CONFIG,
    ...config,
    weights: { ...DEFAULT_CONFIG.weights, ...config?.weights },
    minDimensionScores: { ...DEFAULT_CONFIG.minDimensionScores, ...config?.minDimensionScores },
  };

  return {
    /**
     * 获取评审配置
     */
    getConfig(): ReviewConfig {
      return reviewConfig;
    },

    /**
     * 评审任务结果
     */
    async review(input: ReviewInput): Promise<ReviewResult> {
      const startTime = Date.now();

      // 查找历史评审记录以确定当前轮次
      const history = reviewStore.get(input.taskId) || [];
      const currentRound = history.length + 1;

      // 执行各维度评审
      const dimensionReviews: DimensionReview[] = await this.reviewAllDimensions(input);

      // 计算综合评分
      const overallScore = this.calculateOverallScore(dimensionReviews);
      const overallGrade = this.determineGrade(overallScore);
      const passed = this.isPassed(overallScore, dimensionReviews);
      const needsImprovement = dimensionReviews
        .filter(d => d.score < reviewConfig.minDimensionScores[d.dimension] || d.score < reviewConfig.passThreshold)
        .map(d => d.dimension);

      const result: ReviewResult = {
        id: `review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        taskId: input.taskId,
        round: currentRound,
        dimensions: dimensionReviews,
        overallScore,
        overallGrade,
        overallComments: this.generateOverallComments(dimensionReviews, overallScore, passed),
        passed,
        needsImprovement,
        timestamp: new Date().toISOString(),
        duration: Date.now() - startTime,
      };

      // 存储评审结果
      if (!reviewStore.has(input.taskId)) {
        reviewStore.set(input.taskId, []);
      }
      reviewStore.get(input.taskId)!.push(result);

      return result;
    },

    /**
     * 多轮迭代评审（自动改进循环）
     */
    async iterativeReview(
      input: ReviewInput,
      improvementFn: (input: ReviewInput, review: ReviewResult) => Promise<string>
    ): Promise<ReviewResult> {
      let currentContent = input.content;
      let lastReview: ReviewResult | null = null;

      for (let round = 0; round < reviewConfig.maxIterations; round++) {
        const reviewInput: ReviewInput = {
          ...input,
          content: currentContent,
        };

        lastReview = await this.review(reviewInput);

        // 如果通过评审，直接返回
        if (lastReview.passed) {
          return lastReview;
        }

        // 如果达到最大迭代轮次，返回最后一次评审结果
        if (round === reviewConfig.maxIterations - 1) {
          return lastReview;
        }

        // 根据评审结果改进内容
        currentContent = await improvementFn(reviewInput, lastReview);
      }

      return lastReview!;
    },

    // ==================== 维度评审 ====================

    /**
     * 执行所有维度的评审
     */
    async reviewAllDimensions(input: ReviewInput): Promise<DimensionReview[]> {
      const dimensions: ReviewDimension[] = ['accuracy', 'completeness', 'quality', 'format'];
      const reviews: DimensionReview[] = [];

      for (const dimension of dimensions) {
        const review = await this.reviewDimension(input, dimension);
        reviews.push(review);
      }

      return reviews;
    },

    /**
     * 执行单个维度评审
     */
    async reviewDimension(input: ReviewInput, dimension: ReviewDimension): Promise<DimensionReview> {
      const prompt = REVIEW_PROMPTS[dimension];

      // 构造评审上下文
      const contextStr = input.criteria
        ? `\n参考标准：\n${input.criteria.map(c => `- ${c}`).join('\n')}`
        : '';

      const formatStr = input.expectedFormat
        ? `\n期望格式：${input.expectedFormat}`
        : '';

      // 使用内置的评审逻辑（不依赖外部 LLM，可后续对接）
      const reviewResult = this.performLocalReview(input, dimension);

      return reviewResult;
    },

    /**
     * 本地评审逻辑（基于规则的初步评审）
     */
    performLocalReview(input: ReviewInput, dimension: ReviewDimension): DimensionReview {
      const content = input.content;
      const criteria = input.criteria || [];

      switch (dimension) {
        case 'accuracy':
          return this.reviewAccuracy(content, criteria);
        case 'completeness':
          return this.reviewCompleteness(content, input.taskDescription, criteria);
        case 'quality':
          return this.reviewQuality(content);
        case 'format':
          return this.reviewFormat(content, input.expectedFormat);
        default:
          return {
            dimension,
            score: 50,
            grade: 'acceptable',
            comments: '无法评审此维度',
          };
      }
    },

    /**
     * 准确性评审
     */
    reviewAccuracy(content: string, criteria: string[]): DimensionReview {
      const issues: string[] = [];
      const suggestions: string[] = [];

      // 检查数据引用格式
      const dataPatterns = content.match(/\d+[\.\d]*[%|元|万|亿]/g) || [];
      if (dataPatterns.length > 0 && !content.includes('来源') && !content.includes('根据')) {
        issues.push('包含数据引用但未标注来源');
        suggestions.push('为所有数据引用添加来源标注');
      }

      // 检查是否存在绝对化表述
      const absolutePatterns = ['绝对', '一定', '必然', '所有', '全部', '毫无'];
      const foundAbsolutes = absolutePatterns.filter(p => content.includes(p));
      if (foundAbsolutes.length > 0) {
        issues.push(`包含绝对化表述：${foundAbsolutes.join('、')}`);
        suggestions.push('将绝对化表述替换为更准确的限定表述');
      }

      // 基础评分
      let score = 80;
      score -= issues.length * 10;
      score = Math.max(0, Math.min(100, score));

      return {
        dimension: 'accuracy',
        score,
        grade: this.determineGrade(score),
        comments: issues.length === 0 ? '内容准确性良好' : `发现 ${issues.length} 个准确性问题`,
        issues,
        suggestions,
      };
    },

    /**
     * 完整性评审
     */
    reviewCompleteness(content: string, taskDescription: string, criteria: string[]): DimensionReview {
      const issues: string[] = [];
      const suggestions: string[] = [];

      // 检查内容长度
      if (content.length < 100) {
        issues.push('内容过于简短，可能不完整');
        suggestions.push('扩展内容，补充更多细节');
      }

      // 检查结构元素
      const hasTitle = content.includes('#') || content.includes('标题') || content.includes('##');
      const hasConclusion = content.includes('结论') || content.includes('总结') || content.includes('建议');
      const hasBody = content.length > 200;

      if (!hasTitle && content.length > 200) {
        issues.push('缺少标题/标题结构');
        suggestions.push('添加清晰的标题结构');
      }

      if (!hasConclusion && content.length > 300) {
        issues.push('缺少结论/总结部分');
        suggestions.push('添加结论或总结段落');
      }

      // 检查是否覆盖了标准要求
      if (criteria.length > 0) {
        const coveredCriteria = criteria.filter(c =>
          content.toLowerCase().includes(c.toLowerCase().substring(0, 10))
        );
        if (coveredCriteria.length < criteria.length) {
          const uncovered = criteria.filter(c =>
            !content.toLowerCase().includes(c.toLowerCase().substring(0, 10))
          );
          issues.push(`部分标准要求未被覆盖：${uncovered.join('、')}`);
          suggestions.push('补充未覆盖的标准要求相关内容');
        }
      }

      let score = 75;
      score -= issues.length * 8;
      score = Math.max(0, Math.min(100, score));

      return {
        dimension: 'completeness',
        score,
        grade: this.determineGrade(score),
        comments: issues.length === 0 ? '内容完整性良好' : `发现 ${issues.length} 个完整性问题`,
        issues,
        suggestions,
      };
    },

    /**
     * 质量评审
     */
    reviewQuality(content: string): DimensionReview {
      const issues: string[] = [];
      const suggestions: string[] = [];

      // 检查语言重复
      const sentences = content.split(/[。！？\n]/).filter(s => s.trim().length > 5);
      const duplicateCheck = new Map<string, number>();
      for (const sentence of sentences) {
        const key = sentence.trim().substring(0, 20);
        const count = duplicateCheck.get(key) || 0;
        duplicateCheck.set(key, count + 1);
      }
      const duplicates = Array.from(duplicateCheck.entries()).filter(([_, count]) => count > 1);
      if (duplicates.length > 2) {
        issues.push('存在较多重复表述');
        suggestions.push('精简重复内容，提高表达效率');
      }

      // 检查段落长度均衡性
      const paragraphs = content.split(/\n\n+/).filter(p => p.trim().length > 0);
      if (paragraphs.length > 0) {
        const avgLength = paragraphs.reduce((sum, p) => sum + p.length, 0) / paragraphs.length;
        const longParagraphs = paragraphs.filter(p => p.length > avgLength * 3);
        if (longParagraphs.length > 0) {
          issues.push('部分段落过长，影响阅读节奏');
          suggestions.push('将过长段落拆分为更小的段落');
        }
      }

      // 检查是否有具体案例支撑
      const hasExamples = content.includes('例如') || content.includes('案例') || content.includes('举例') || content.includes('比如');
      if (content.length > 500 && !hasExamples) {
        issues.push('缺少具体案例支撑');
        suggestions.push('添加具体案例和实例增强说服力');
      }

      let score = 70;
      score -= issues.length * 8;
      if (hasExamples) score += 5;
      score = Math.max(0, Math.min(100, score));

      return {
        dimension: 'quality',
        score,
        grade: this.determineGrade(score),
        comments: issues.length === 0 ? '内容质量良好' : `发现 ${issues.length} 个质量问题`,
        issues,
        suggestions,
      };
    },

    /**
     * 格式评审
     */
    reviewFormat(content: string, expectedFormat?: string): DimensionReview {
      const issues: string[] = [];
      const suggestions: string[] = [];

      // 检查 Markdown 格式元素
      const hasHeaders = /^#{1,6}\s/.test(content) || content.includes('\n#');
      const hasLists = content.includes('- ') || content.includes('* ') || content.includes('1. ');
      const hasCodeBlocks = content.includes('```');

      // 如果内容较长但缺少格式化元素
      if (content.length > 300 && !hasHeaders) {
        issues.push('缺少标题层级结构');
        suggestions.push('使用 Markdown 标题层级组织内容');
      }

      if (content.length > 500 && !hasLists) {
        issues.push('缺少列表结构，信息密集度较高');
        suggestions.push('使用列表结构提高可读性');
      }

      // 检查混合格式问题
      const mixedMarkers = (content.match(/^[*-]\s/gm) || []).length > 0 &&
                           (content.match(/^\d+\.?\s/gm) || []).length > 0;
      if (mixedMarkers && content.length > 200) {
        // 混用有序和无序列表是合理的，不标记为问题
      }

      // 检查期望格式
      if (expectedFormat) {
        const expectedKeywords = expectedFormat.toLowerCase().split(/[,\s、]+/).filter(k => k.length > 2);
        const missingKeywords = expectedKeywords.filter(k => !content.toLowerCase().includes(k));
        if (missingKeywords.length > 0 && missingKeywords.length < expectedKeywords.length) {
          issues.push(`部分期望格式要素缺失：${missingKeywords.slice(0, 3).join('、')}`);
          suggestions.push('按照期望格式补充缺失要素');
        }
      }

      let score = 80;
      score -= issues.length * 10;
      if (hasHeaders) score += 5;
      if (hasLists) score += 3;
      score = Math.max(0, Math.min(100, score));

      return {
        dimension: 'format',
        score,
        grade: this.determineGrade(score),
        comments: issues.length === 0 ? '格式规范性良好' : `发现 ${issues.length} 个格式问题`,
        issues,
        suggestions,
      };
    },

    // ==================== 评分计算 ====================

    /**
     * 计算综合评分
     */
    calculateOverallScore(dimensions: DimensionReview[]): number {
      let totalWeight = 0;
      let weightedSum = 0;

      for (const dim of dimensions) {
        const weight = reviewConfig.weights[dim.dimension];
        weightedSum += dim.score * weight;
        totalWeight += weight;
      }

      return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
    },

    /**
     * 确定评审等级
     */
    determineGrade(score: number): ReviewGrade {
      if (score >= 90) return 'excellent';
      if (score >= 75) return 'good';
      if (score >= 60) return 'acceptable';
      if (score >= 40) return 'needs_improvement';
      return 'unacceptable';
    },

    /**
     * 判断是否通过评审
     */
    isPassed(overallScore: number, dimensions: DimensionReview[]): boolean {
      if (overallScore < reviewConfig.passThreshold) {
        return false;
      }

      // 检查各维度是否满足最低分数
      for (const dim of dimensions) {
        const minScore = reviewConfig.minDimensionScores[dim.dimension];
        if (dim.score < minScore) {
          return false;
        }
      }

      return true;
    },

    /**
     * 生成综合评审意见
     */
    generateOverallComments(
      dimensions: DimensionReview[],
      overallScore: number,
      passed: boolean
    ): string {
      const parts: string[] = [];

      parts.push(`综合评分：${overallScore}/100`);
      parts.push(`评审结果：${passed ? '✅ 通过' : '❌ 未通过'}`);

      // 各维度摘要
      for (const dim of dimensions) {
        const gradeEmoji = {
          excellent: '🌟',
          good: '👍',
          acceptable: '👌',
          needs_improvement: '⚠️',
          unacceptable: '❌',
        };
        parts.push(`${gradeEmoji[dim.grade]} ${dim.dimension}：${dim.score}/100 - ${dim.comments}`);
      }

      // 改进建议汇总
      const allSuggestions = dimensions
        .filter(d => d.suggestions && d.suggestions.length > 0)
        .flatMap(d => d.suggestions!);

      if (allSuggestions.length > 0) {
        parts.push('\n改进建议：');
        allSuggestions.forEach((s, i) => parts.push(`${i + 1}. ${s}`));
      }

      return parts.join('\n');
    },

    // ==================== 评审记录查询 ====================

    /**
     * 获取任务的评审历史
     */
    getReviewHistory(taskId: string): ReviewResult[] {
      return reviewStore.get(taskId) || [];
    },

    /**
     * 获取最新评审结果
     */
    getLatestReview(taskId: string): ReviewResult | undefined {
      const history = reviewStore.get(taskId);
      if (!history || history.length === 0) return undefined;
      return history[history.length - 1];
    },

    /**
     * 格式化评审结果为 Markdown
     */
    formatReviewAsMarkdown(result: ReviewResult): string {
      const lines: string[] = [];

      lines.push(`## 📋 评审报告`);
      lines.push(``);
      lines.push(`- **任务 ID**：${result.taskId}`);
      lines.push(`- **评审轮次**：第 ${result.round} 轮`);
      lines.push(`- **综合评分**：${result.overallScore}/100`);
      lines.push(`- **综合等级**：${result.overallGrade}`);
      lines.push(`- **评审结果**：${result.passed ? '✅ 通过' : '❌ 未通过'}`);
      lines.push(`- **评审时间**：${result.timestamp}`);
      lines.push(``);

      lines.push(`### 各维度评分`);
      lines.push(``);
      lines.push(`| 维度 | 评分 | 等级 | 评语 |`);
      lines.push(`|------|------|------|------|`);
      for (const dim of result.dimensions) {
        lines.push(`| ${dim.dimension} | ${dim.score}/100 | ${dim.grade} | ${dim.comments} |`);
      }
      lines.push(``);

      if (result.needsImprovement.length > 0) {
        lines.push(`### 需改进维度`);
        lines.push(``);
        for (const dim of result.needsImprovement) {
          const dimReview = result.dimensions.find(d => d.dimension === dim);
          if (dimReview) {
            lines.push(`**${dim}**（${dimReview.score}/100）：`);
            if (dimReview.issues) {
              dimReview.issues.forEach(issue => lines.push(`- ❗ ${issue}`));
            }
            if (dimReview.suggestions) {
              dimReview.suggestions.forEach(s => lines.push(`- 💡 ${s}`));
            }
            lines.push(``);
          }
        }
      }

      lines.push(`### 综合评语`);
      lines.push(``);
      lines.push(result.overallComments);

      return lines.join('\n');
    },

    /**
     * 格式化评审结果为 JSON
     */
    formatReviewAsJson(result: ReviewResult): Record<string, unknown> {
      return {
        reviewId: result.id,
        taskId: result.taskId,
        round: result.round,
        overallScore: result.overallScore,
        overallGrade: result.overallGrade,
        passed: result.passed,
        dimensions: result.dimensions.map(d => ({
          dimension: d.dimension,
          score: d.score,
          grade: d.grade,
          comments: d.comments,
          issues: d.issues || [],
          suggestions: d.suggestions || [],
        })),
        needsImprovement: result.needsImprovement,
        overallComments: result.overallComments,
        timestamp: result.timestamp,
      };
    },
  };
}

// ==================== 新增：增强版双轨制评审器 ====================

/**
 * 默认增强版评审配置
 */
const DEFAULT_ENHANCED_CONFIG: EnhancedReviewConfig = {
  quickPassThreshold: 60,
  deepPassThreshold: 70,
  weights: {
    accuracy: 0.35,
    completeness: 0.25,
    quality: 0.25,
    format: 0.15,
  },
  maxIterations: 3,
  minDimensionScores: {
    accuracy: 50,
    completeness: 50,
    quality: 40,
    format: 40,
  },
};

/**
 * 增强版评审记录存储
 */
const enhancedReviewStore: Map<string, Array<{ round: number; review: ReviewFeedback; content: string }>> = new Map();

/**
 * 简单的模板渲染函数
 */
function renderTemplate(template: string, data: Record<string, unknown>): string {
  let result = template;

  // 处理 {{#key}}...{{/key}} 条件块
  const blockRegex = /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g;
  result = result.replace(blockRegex, (match, key, content) => {
    const value = data[key];
    if (Array.isArray(value)) {
      if (value.length === 0) return '';
      // 处理 {{#each array}}...{{/each}}
      const eachRegex = /\{\{#each\s+(\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g;
      return content.replace(eachRegex, (_eachMatch: string, eachKey: string, eachContent: string) => {
        const arr = data[eachKey] as unknown[];
        if (!Array.isArray(arr)) return '';
        return arr.map((item, index) => {
          return eachContent.replace(/\{\{this\}\}/g, String(item));
        }).join('');
      });
    }
    return value ? content : '';
  });

  // 处理 {{{key}}} 三花括号（不转义）
  result = result.replace(/\{\{\{(\w+)\}\}\}/g, (match, key) => {
    const value = data[key];
    return value !== undefined ? String(value) : '';
  });

  // 处理 {{key}} 变量替换
  result = result.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = data[key];
    return value !== undefined ? String(value) : '';
  });

  return result;
}

/**
 * 从 LLM 响应中提取 JSON
 */
function extractJsonFromResponse(response: string): unknown | null {
  // 尝试直接解析
  try {
    return JSON.parse(response.trim());
  } catch {
    // 忽略，继续尝试其他方法
  }

  // 尝试从 ```json ... ``` 中提取
  const jsonCodeBlock = response.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (jsonCodeBlock) {
    try {
      return JSON.parse(jsonCodeBlock[1].trim());
    } catch {
      // 忽略，继续尝试
    }
  }

  // 尝试提取第一个完整的 JSON 对象
  const firstBrace = response.indexOf('{');
  const lastBrace = response.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const potentialJson = response.substring(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(potentialJson.trim());
    } catch {
      // 忽略
    }
  }

  return null;
}

/**
 * 验证并规范化 ReviewFeedback
 */
function normalizeReviewFeedback(data: unknown, config: EnhancedReviewConfig): ReviewFeedback {
  const d = data as Record<string, unknown>;

  const normalizeDimension = (dimData: unknown, defaultScore: number): ReviewDimensionDetail => {
    const dd = dimData as Record<string, unknown>;
    const score = typeof dd?.score === 'number' ? Math.max(0, Math.min(100, Math.round(dd.score))) : defaultScore;
    const issues = Array.isArray(dd?.issues)
      ? dd.issues.map((issue: unknown) => {
          const i = issue as Record<string, unknown>;
          if (typeof i === 'string') return i;
          const desc = i?.description || '';
          const loc = i?.location ? `（${i.location}）` : '';
          const sug = i?.suggestion ? `，建议：${i.suggestion}` : '';
          return `${desc}${loc}${sug}`;
        })
      : [];
    const details = typeof dd?.details === 'string' ? dd.details : '';
    return { score, issues, details };
  };

  const accuracy = normalizeDimension(d.accuracy, 60);
  const completeness = normalizeDimension(d.completeness, 60);
  const quality = normalizeDimension(d.quality, 60);
  const format = normalizeDimension(d.format, 60);

  // 计算加权总分
  const dimensions: Record<ReviewDimension, ReviewDimensionDetail> = {
    accuracy,
    completeness,
    quality,
    format,
  };
  let totalWeight = 0;
  let weightedSum = 0;
  for (const [dim, detail] of Object.entries(dimensions)) {
    const weight = config.weights[dim as ReviewDimension];
    weightedSum += detail.score * weight;
    totalWeight += weight;
  }
  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

  // 检查各维度最低分
  let passed = overallScore >= config.deepPassThreshold;
  for (const [dim, detail] of Object.entries(dimensions)) {
    if (detail.score < config.minDimensionScores[dim as ReviewDimension]) {
      passed = false;
      break;
    }
  }

  const suggestions = Array.isArray(d.suggestions) ? d.suggestions.filter(Boolean) as string[] : [];
  const criticalIssues = Array.isArray(d.criticalIssues) ? d.criticalIssues.filter(Boolean) as string[] : [];
  const feedback = typeof d.feedback === 'string' ? d.feedback : '';

  return {
    accuracy,
    completeness,
    quality,
    format,
    overallScore,
    passed,
    feedback,
    suggestions,
    criticalIssues,
  };
}

/**
 * 获取增强版结果评审器（双轨制：规则快速评审 + LLM深度评审）
 */
export function getEnhancedResultReviewer(
  llmProvider: LLMProvider,
  config?: Partial<EnhancedReviewConfig>
) {
  const reviewConfig: EnhancedReviewConfig = {
    ...DEFAULT_ENHANCED_CONFIG,
    ...config,
    weights: { ...DEFAULT_ENHANCED_CONFIG.weights, ...config?.weights },
    minDimensionScores: { ...DEFAULT_ENHANCED_CONFIG.minDimensionScores, ...config?.minDimensionScores },
  };

  /**
   * 快速评审 - 格式检查
   */
  function quickReviewFormat(content: string, expectedFormat?: string): ReviewDimensionDetail {
    const issues: string[] = [];
    const detailsParts: string[] = [];

    // 1. 长度检查
    if (content.length < 50) {
      issues.push('内容长度过短（少于50字符），无法构成有效输出');
    } else if (content.length < 200) {
      issues.push('内容较短（少于200字符），可能缺乏足够细节');
    }

    // 2. 标题层级检查
    const hasHeaders = /^#{1,6}\s/m.test(content) || /\n#{1,6}\s/.test(content);
    if (content.length > 300 && !hasHeaders) {
      issues.push('缺少标题层级结构，长内容缺乏组织');
    }

    // 3. 列表结构检查
    const hasUnorderedList = /^[-*]\s/m.test(content);
    const hasOrderedList = /^\d+\.\s/m.test(content);
    const hasLists = hasUnorderedList || hasOrderedList;
    if (content.length > 500 && !hasLists) {
      issues.push('缺少列表结构，信息密度较高，可读性不佳');
    }

    // 4. 期望格式匹配检查
    if (expectedFormat) {
      const expectedKeywords = expectedFormat
        .toLowerCase()
        .split(/[,\s、，。；：:;]+/)
        .filter(k => k.length >= 2);
      
      const matched = expectedKeywords.filter(k => content.toLowerCase().includes(k));
      const matchRate = expectedKeywords.length > 0 ? matched.length / expectedKeywords.length : 1;
      
      if (matchRate < 0.5) {
        issues.push(`期望格式匹配度较低（${Math.round(matchRate * 100)}%），未识别到关键格式要素`);
      }
      
      detailsParts.push(`期望格式匹配度：${Math.round(matchRate * 100)}%`);
    }

    // 5. 基本可读性检查
    const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim().length > 0);
    if (content.length > 1000 && paragraphs.length < 2) {
      issues.push('内容过长但缺少段落分隔，阅读体验差');
    }

    // 计算分数
    let score = 100;
    score -= issues.length * 15;
    score = Math.max(0, Math.min(100, score));

    const details = detailsParts.length > 0
      ? `格式检查完成。${detailsParts.join('；')}。${issues.length > 0 ? `发现 ${issues.length} 个格式问题。` : '格式良好。'}`
      : issues.length > 0
        ? `发现 ${issues.length} 个格式问题，需要修正。`
        : '格式规范，结构清晰。';

    return { score, issues, details };
  }

  /**
   * 快速评审 - 完整性检查
   */
  function quickReviewCompleteness(
    content: string,
    taskDescription: string,
    criteria?: string[]
  ): ReviewDimensionDetail {
    const issues: string[] = [];
    const detailsParts: string[] = [];

    // 1. 内容长度检查
    if (content.length < 100) {
      issues.push('内容过于简短，可能缺少关键信息');
    }

    // 2. 任务关键词覆盖检查
    const taskKeywords = taskDescription
      .replace(/[，。、；：“”‘’（）【】《》！？,\.\+\*\/\[\]\(\)\{\}]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !['的', '了', '和', '是', '在', '有', '不', '这', '那', '你', '我', '他', '请', '进行'].includes(w))
      .slice(0, 10);

    if (taskKeywords.length > 0) {
      const coveredKeywords = taskKeywords.filter(k =>
        content.toLowerCase().includes(k.toLowerCase())
      );
      const coverage = coveredKeywords.length / taskKeywords.length;
      
      if (coverage < 0.4) {
        issues.push(`任务关键词覆盖率较低（${Math.round(coverage * 100)}%），可能偏离任务主题`);
      }
      
      detailsParts.push(`任务关键词覆盖率：${Math.round(coverage * 100)}%`);
    }

    // 3. 评审标准覆盖检查
    if (criteria && criteria.length > 0) {
      const coveredCriteria = criteria.filter(c => {
        const keyPhrase = c.substring(0, Math.min(10, c.length));
        return content.toLowerCase().includes(keyPhrase.toLowerCase());
      });
      const coverage = coveredCriteria.length / criteria.length;
      
      if (coverage < 0.6) {
        issues.push(`评审标准覆盖率不足（${Math.round(coverage * 100)}%），${criteria.length - coveredCriteria.length}项标准未涉及`);
      }
      
      detailsParts.push(`评审标准覆盖率：${Math.round(coverage * 100)}%`);
    }

    // 4. 必要结构元素检查
    const hasConclusion = /结论|总结|建议|综上|总而言之/.test(content);
    if (content.length > 500 && !hasConclusion) {
      issues.push('缺少结论/总结/建议部分，内容不完整');
    }

    // 计算分数
    let score = 100;
    score -= issues.length * 20;
    score = Math.max(0, Math.min(100, score));

    const details = detailsParts.length > 0
      ? `完整性检查完成。${detailsParts.join('；')}。${issues.length > 0 ? `发现 ${issues.length} 个完整性问题。` : '内容完整。'}`
      : issues.length > 0
        ? `发现 ${issues.length} 个完整性问题，需要补充。`
        : '内容完整，覆盖充分。';

    return { score, issues, details };
  }

  /**
   * 生成快速评审反馈
   */
  function generateQuickFeedback(
    formatResult: ReviewDimensionDetail,
    completenessResult: ReviewDimensionDetail,
    passed: boolean
  ): string {
    const allIssues = [
      ...formatResult.issues.map(i => `[格式] ${i}`),
      ...completenessResult.issues.map(i => `[完整性] ${i}`),
    ];

    if (allIssues.length === 0) {
      return '✅ 快速评审通过：格式规范，内容完整，可以进入深度评审。';
    }

    const lines: string[] = [];
    lines.push(passed ? '⚠️ 快速评审通过（有改进空间）：' : '❌ 快速评审未通过：');
    lines.push('');
    lines.push('发现以下问题需要修正：');
    allIssues.forEach((issue, index) => {
      lines.push(`${index + 1}. ${issue}`);
    });
    lines.push('');
    lines.push('请针对上述问题修改后重新提交。');

    return lines.join('\n');
  }

  return {
    /**
     * 获取增强版评审配置
     */
    getConfig(): EnhancedReviewConfig {
      return reviewConfig;
    },

    /**
     * 规则快速评审（格式/完整性初筛）
     * 
     * 基于规则对结果进行快速初筛，检查格式和完整性。
     * 不通过直接打回，不进入深度评审，节省 LLM 调用成本。
     */
    quickReview(
      result: string,
      task: { taskId: string; taskDescription: string; expectedFormat?: string; criteria?: string[] }
    ): QuickReviewResult {
      const formatResult = quickReviewFormat(result, task.expectedFormat);
      const completenessResult = quickReviewCompleteness(result, task.taskDescription, task.criteria);

      // 快速评审只看格式和完整性，各占50%权重
      const overallScore = Math.round((formatResult.score * 0.5) + (completenessResult.score * 0.5));
      const passed = overallScore >= reviewConfig.quickPassThreshold &&
                     formatResult.score >= 40 &&
                     completenessResult.score >= 40;

      const criticalIssues: string[] = [];
      if (formatResult.score < 40) {
        criticalIssues.push('格式严重不规范，无法阅读');
      }
      if (completenessResult.score < 40) {
        criticalIssues.push('内容严重不完整，缺少核心信息');
      }
      if (result.length < 20) {
        criticalIssues.push('内容几乎为空');
      }

      const feedback = generateQuickFeedback(formatResult, completenessResult, passed);

      return {
        passed,
        format: formatResult,
        completeness: completenessResult,
        overallScore,
        feedback,
        criticalIssues,
      };
    },

    /**
     * LLM 深度评审（准确性/质量/深度）
     * 
     * 调用 LLM 对内容进行深度评审，覆盖四个维度，输出结构化结果。
     */
    async deepReview(
      result: string,
      task: { taskId: string; taskDescription: string; expectedFormat?: string; criteria?: string[] },
      context?: Record<string, unknown>
    ): Promise<DeepReviewResult> {
      const startTime = Date.now();

      // 构造上下文字符串
      let contextStr = '';
      if (context && Object.keys(context).length > 0) {
        contextStr = Object.entries(context)
          .map(([key, value]) => `**${key}**: ${typeof value === 'object' ? JSON.stringify(value, null, 2) : value}`)
          .join('\n');
      }

      // 渲染用户提示词
      const userPrompt = renderTemplate(DEEP_REVIEW_USER_PROMPT_TEMPLATE, {
        taskDescription: task.taskDescription,
        content: result,
        expectedFormat: task.expectedFormat || '',
        criteria: task.criteria || [],
        context: contextStr,
      });

      // 调用 LLM
      const response = await llmProvider.generate([
        { role: 'system', content: DEEP_REVIEW_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ]);

      // 解析 JSON 响应
      const parsed = extractJsonFromResponse(response);
      const reviewFeedback = normalizeReviewFeedback(parsed || {}, reviewConfig);

      const endTime = Date.now();

      return {
        id: `deep-review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        taskId: task.taskId,
        ...reviewFeedback,
        timestamp: new Date().toISOString(),
        duration: endTime - startTime,
      };
    },

    /**
     * 完整评审（先快速评审，通过了再深度评审）
     * 
     * 双轨制评审入口：
     * 1. 第一轨：规则快速评审（低成本、毫秒级）
     * 2. 第二轨：LLM 深度评审（高质量、有成本）
     * 快速评审不通过则直接返回，不调用 LLM
     */
    async fullReview(
      result: string,
      task: { taskId: string; taskDescription: string; expectedFormat?: string; criteria?: string[] },
      context?: Record<string, unknown>
    ): Promise<FullReviewResult> {
      // 第一步：快速评审
      const quickResult = this.quickReview(result, task);

      // 快速评审不通过，直接返回
      if (!quickResult.passed) {
        return {
          quickReview: quickResult,
          passed: false,
          feedback: quickResult.feedback,
        };
      }

      // 第二步：深度评审
      const deepResult = await this.deepReview(result, task, context);

      // 存储评审记录
      if (!enhancedReviewStore.has(task.taskId)) {
        enhancedReviewStore.set(task.taskId, []);
      }
      enhancedReviewStore.get(task.taskId)!.push({
        round: enhancedReviewStore.get(task.taskId)!.length + 1,
        review: deepResult,
        content: result,
      });

      return {
        quickReview: quickResult,
        deepReview: deepResult,
        passed: deepResult.passed,
        feedback: deepResult.feedback || (deepResult.passed ? '✅ 深度评审通过' : '❌ 深度评审未通过'),
      };
    },

    /**
     * 带迭代的评审
     * 
     * 最多3轮迭代，每轮迭代附带前几轮的评审历史。
     * 第3轮仍不通过标记为 failed。
     */
    async reviewWithIteration(
      result: string,
      task: { taskId: string; taskDescription: string; expectedFormat?: string; criteria?: string[] },
      context: Record<string, unknown> | undefined,
      improvementFn: (content: string, review: ReviewFeedback, history: Array<{ round: number; content: string; review: ReviewFeedback }>) => Promise<string>,
      maxIterations: number = reviewConfig.maxIterations
    ): Promise<IterationReviewResult> {
      const history: Array<{ round: number; content: string; review: ReviewFeedback }> = [];
      let currentContent = result;
      let finalReview: ReviewFeedback | null = null;
      let status: 'success' | 'failed' | 'max_iterations' = 'max_iterations';

      // 清空历史记录（重新开始迭代）
      enhancedReviewStore.set(task.taskId, []);

      for (let round = 1; round <= maxIterations; round++) {
        // 执行完整评审
        const fullResult = await this.fullReview(currentContent, task, {
          ...context,
          iterationRound: round,
          totalIterations: maxIterations,
          previousReviews: history.map(h => ({
            round: h.round,
            issues: [...h.review.accuracy.issues, ...h.review.completeness.issues, ...h.review.quality.issues, ...h.review.format.issues],
            suggestions: h.review.suggestions,
          })),
        });

        const review = fullResult.deepReview || {
          accuracy: { score: 0, issues: [], details: '' },
          completeness: { score: 0, issues: [], details: '' },
          quality: { score: 0, issues: [], details: '' },
          format: { score: 0, issues: [], details: '' },
          overallScore: 0,
          passed: false,
          feedback: fullResult.feedback,
          suggestions: [],
          criticalIssues: fullResult.quickReview.criticalIssues,
        };

        finalReview = review;

        // 记录历史
        history.push({
          round,
          content: currentContent,
          review,
        });

        // 如果通过，直接返回成功
        if (fullResult.passed && fullResult.deepReview) {
          status = 'success';
          break;
        }

        // 如果是最后一轮，标记为失败
        if (round === maxIterations) {
          status = review.passed ? 'success' : 'max_iterations';
          if (!review.passed && review.criticalIssues.length > 0) {
            status = 'failed';
          }
          break;
        }

        // 调用改进函数生成新内容
        currentContent = await improvementFn(currentContent, review, history);
      }

      return {
        taskId: task.taskId,
        iterations: history.length,
        maxIterations,
        passed: status === 'success',
        status,
        finalContent: currentContent,
        finalReview: finalReview!,
        history,
      };
    },

    /**
     * 获取任务的增强版评审历史
     */
    getEnhancedReviewHistory(taskId: string): Array<{ round: number; review: ReviewFeedback; content: string }> {
      return enhancedReviewStore.get(taskId) || [];
    },
  };
}

export default {
  getResultReviewer,
  getEnhancedResultReviewer,
  REVIEW_PROMPTS,
  DEEP_REVIEW_SYSTEM_PROMPT,
  DEEP_REVIEW_USER_PROMPT_TEMPLATE,
};
