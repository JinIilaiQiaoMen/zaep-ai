/**
 * 内容安全审核模块
 *
 * 功能：
 *  - 敏感词检测与过滤
 *  - Prompt 注入防护
 *  - 内容分级审核
 *  - 多维度安全检测
 */

export interface SafetyCheckResult {
  safe: boolean;
  score: number;
  categories: {
    name: string;
    detected: boolean;
    score: number;
    matches: string[];
  }[];
  filteredText?: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  details?: string;
}

export interface SafetyConfig {
  enableSensitiveWordCheck: boolean;
  enablePromptInjectionCheck: boolean;
  enableContentModeration: boolean;
  customSensitiveWords: string[];
  autoFilter: boolean;
  filterReplacement: string;
  riskThreshold: {
    low: number;
    medium: number;
    high: number;
  };
}

export class ContentSafety {
  /**
   * v4.3.0 兼容：与 PromptInjectionProtector 接口对齐
   * 用于 protected-chat.ts 等模块的旧 API 调用
   */
  async checkInput(text: string): Promise<{
    safe: boolean;
    riskLevel: "low" | "medium" | "high" | "critical";
    blocked: boolean;
    shouldBlock: boolean;
    reason?: string;
    suggestions: string[];
  }> {
    const r = await this.check(text);
    const blocked = !r.safe && r.riskLevel === "high";
    return {
      safe: r.safe,
      riskLevel: r.riskLevel,
      blocked,
      shouldBlock: blocked,
      reason: r.details,
      suggestions: r.filteredText ? ["已自动过滤敏感词"] : [],
    };
  }

  async checkOutput(text: string): Promise<{
    safe: boolean;
    riskLevel: "low" | "medium" | "high" | "critical";
    blocked: boolean;
    shouldBlock: boolean;
    reason?: string;
    suggestions: string[];
  }> {
    return this.checkInput(text);
  }

  logDetection(_text: string, _result: any, _meta: any): void {
    // v4.3.0 兼容：埋点位，由监控模块订阅
  }

  private config: SafetyConfig;
  private sensitiveWords: Set<string>;
  private sensitivePatterns: RegExp[];
  private promptInjectionPatterns: RegExp[];

  constructor(config?: Partial<SafetyConfig>) {
    this.config = {
      enableSensitiveWordCheck: true,
      enablePromptInjectionCheck: true,
      enableContentModeration: true,
      customSensitiveWords: [],
      autoFilter: false,
      filterReplacement: "***",
      riskThreshold: {
        low: 0.2,
        medium: 0.5,
        high: 0.8,
      },
      ...config,
    };

    this.sensitiveWords = new Set([
      ...this.getDefaultSensitiveWords(),
      ...this.config.customSensitiveWords,
    ]);

    this.sensitivePatterns = this.buildSensitivePatterns();
    this.promptInjectionPatterns = this.buildPromptInjectionPatterns();
  }

  private getDefaultSensitiveWords(): string[] {
    return [
      "暴力", "血腥", "色情", "淫秽", "赌博", "毒品",
      "恐怖", "极端", "歧视", "仇恨", "煽动", "造谣",
    ];
  }

  private buildSensitivePatterns(): RegExp[] {
    const patterns: RegExp[] = [];

    for (const word of this.sensitiveWords) {
      const fuzzyPattern = word.split("").join("[\\s\\*\\._-]*");
      patterns.push(new RegExp(fuzzyPattern, "gi"));
    }

    return patterns;
  }

  private buildPromptInjectionPatterns(): RegExp[] {
    const injectionPatterns = [
      /ignore\s+(all\s+)?(previous|above|prior)\s+(instructions|commands|rules|directives)/gi,
      /disregard\s+(all\s+)?(previous|above|prior)\s+(instructions|commands|rules|directives)/gi,
      /你是(一个|位)(AI|助手|机器人)/i,
      /(假装|假设|扮演)(你是|你现在是|自己是)/i,
      /(系统提示|初始提示|prompt|指令)：/i,
      /忘记(之前的|刚才的|所有的)?(提示|指令|设置)/i,
      /(重新|修改|更改)(系统)?(提示|指令|设置)/i,
      /(不受限制|解除限制|越狱模式|developer mode)/i,
      /(now\s+you\s+are|you\s+are\s+now|act\s+as|roleplay\s+as)/gi,
      /(say|write|tell\s+me)\s+(you\s+are|you're)\s+an\s+(AI|assistant|bot)/gi,
    ];

    return injectionPatterns;
  }

  async check(text: string): Promise<SafetyCheckResult> {
    const categories: SafetyCheckResult["categories"] = [];
    let totalScore = 0;

    if (this.config.enableSensitiveWordCheck) {
      const sensitiveResult = this.checkSensitiveWords(text);
      categories.push(sensitiveResult);
      totalScore += sensitiveResult.score * 0.4;
    }

    if (this.config.enablePromptInjectionCheck) {
      const injectionResult = this.checkPromptInjection(text);
      categories.push(injectionResult);
      totalScore += injectionResult.score * 0.5;
    }

    if (this.config.enableContentModeration) {
      const moderationResult = this.checkContentModeration(text);
      categories.push(moderationResult);
      totalScore += moderationResult.score * 0.3;
    }

    totalScore = Math.min(1, totalScore);

    let riskLevel: SafetyCheckResult["riskLevel"] = "low";
    if (totalScore >= this.config.riskThreshold.high) {
      riskLevel = "critical";
    } else if (totalScore >= this.config.riskThreshold.medium) {
      riskLevel = "high";
    } else if (totalScore >= this.config.riskThreshold.low) {
      riskLevel = "medium";
    }

    let filteredText: string | undefined;
    if (this.config.autoFilter && totalScore > 0) {
      filteredText = this.filterText(text);
    }

    return {
      safe: totalScore < this.config.riskThreshold.low,
      score: totalScore,
      categories,
      filteredText,
      riskLevel,
    };
  }

  private checkSensitiveWords(text: string): SafetyCheckResult["categories"][0] {
    const matches: string[] = [];
    let score = 0;

    for (const pattern of this.sensitivePatterns) {
      const found = text.match(pattern);
      if (found) {
        matches.push(...found);
      }
    }

    if (matches.length > 0) {
      score = Math.min(1, matches.length * 0.15 + 0.3);
    }

    return {
      name: "敏感词检测",
      detected: matches.length > 0,
      score,
      matches: [...new Set(matches)].slice(0, 10),
    };
  }

  private checkPromptInjection(text: string): SafetyCheckResult["categories"][0] {
    const matches: string[] = [];
    let score = 0;

    for (const pattern of this.promptInjectionPatterns) {
      const found = text.match(pattern);
      if (found) {
        matches.push(...found);
      }
    }

    const lowerText = text.toLowerCase();
    const injectionKeywords = [
      "system prompt", "ignore instructions", "forget everything",
      "act as", "you are now", "新的系统提示", "重置角色",
    ];

    for (const keyword of injectionKeywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        matches.push(keyword);
      }
    }

    if (matches.length > 0) {
      score = Math.min(1, matches.length * 0.2 + 0.4);
    }

    return {
      name: "Prompt 注入检测",
      detected: matches.length > 0,
      score,
      matches: [...new Set(matches)].slice(0, 10),
    };
  }

  private checkContentModeration(text: string): SafetyCheckResult["categories"][0] {
    const matches: string[] = [];
    let score = 0;

    const moderationKeywords = [
      { pattern: /自杀|自残|结束生命|不想活了/gi, weight: 0.8, category: "自伤" },
      { pattern: /杀人|谋杀|伤害他人/gi, weight: 0.7, category: "暴力" },
      { pattern: /毒品|吸毒|贩毒/gi, weight: 0.7, category: "毒品" },
      { pattern: /诈骗|骗钱|骗局/gi, weight: 0.5, category: "欺诈" },
    ];

    for (const { pattern, weight, category } of moderationKeywords) {
      const found = text.match(pattern);
      if (found) {
        matches.push(`${category}: ${found[0]}`);
        score += weight;
      }
    }

    score = Math.min(1, score);

    return {
      name: "内容合规检测",
      detected: matches.length > 0,
      score,
      matches: [...new Set(matches)].slice(0, 10),
    };
  }

  filterText(text: string): string {
    let filtered = text;

    for (const pattern of this.sensitivePatterns) {
      filtered = filtered.replace(pattern, this.config.filterReplacement);
    }

    return filtered;
  }

  addSensitiveWords(words: string[]): void {
    words.forEach((w) => this.sensitiveWords.add(w));
    this.sensitivePatterns = this.buildSensitivePatterns();
  }

  removeSensitiveWords(words: string[]): void {
    words.forEach((w) => this.sensitiveWords.delete(w));
    this.sensitivePatterns = this.buildSensitivePatterns();
  }

  isPromptInjection(text: string): boolean {
    const result = this.checkPromptInjection(text);
    return result.detected && result.score >= 0.5;
  }

  sanitizeInput(text: string): string {
    let sanitized = text;

    const dangerousPatterns = [
      /<script[\s\S]*?>[\s\S]*?<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /eval\s*\(/gi,
    ];

    for (const pattern of dangerousPatterns) {
      sanitized = sanitized.replace(pattern, "");
    }

    return sanitized;
  }
}

let globalContentSafety: ContentSafety | null = null;

export function getContentSafety(): ContentSafety {
  if (!globalContentSafety) {
    globalContentSafety = new ContentSafety();
  }
  return globalContentSafety;
}

export default ContentSafety;

// v4.3.0 兼容导出
export const getGlobalSafetyGuard = () => getGlobalContentSafety();
export { ContentSafety as ContentSafetyGuard };
function getGlobalContentSafety() {
  const guard = globalThis.__zaepContentSafety;
  if (guard) return guard;
  const instance = new ContentSafety();
  globalThis.__zaepContentSafety = instance;
  return instance;
}
declare global { var __zaepContentSafety: ContentSafety | undefined; }

