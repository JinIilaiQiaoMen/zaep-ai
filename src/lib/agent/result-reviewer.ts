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

export default {
  getResultReviewer,
  REVIEW_PROMPTS,
};
