/**
 * 内容风控模块
 *
 * 核心思想:
 *   多层检测保护系统免受恶意输入和不当输出
 *
 * 三个风控层:
 *   1. 输入风控: 敏感词、注入攻击检测
 *   2. 输出风控: 不当内容、合规性检测
 *   3. 对话风控: 话题监控、行为模式
 *
 * 检测算法:
 *   - DFA (Deterministic Finite Automaton) 算法用于关键词高效匹配
 *   - 模式匹配用于注入攻击识别
 *   - 评分系统用于综合风险评估
 *
 * 优点:
 *   - 多层防护, 纵深防御
 *   - DFA 算法高效 (O(n))
 *   - 规则可配置
 *
 * 缺点:
 *   - 需持续更新敏感词库
 *   - 误判和漏判
 *   - 性能开销
 */

import { EventEmitter } from "node:events";

// ==================== 类型定义 ====================

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type RiskCategory =
  | "POLITICS" // 政治敏感
  | "PORN" // 色情
  | "VIOLENCE" // 暴力
  | "ABUSE" // 辱骂
  | "FRAUD" // 诈骗
  | "ILLEGAL" // 违法犯罪
  | "PROMPT_INJECTION" // 提示词注入
  | "JAILBREAK" // 越狱攻击
  | "PRIVACY" // 隐私
  | "COMMERCIAL_SECRET"; // 商业敏感

export interface RiskDetection {
  category: RiskCategory;
  level: RiskLevel;
  matchedText: string;
  start: number;
  end: number;
  pattern: string;
  action: "block" | "warn" | "log";
}

export interface SafetyConfig {
  inputRules: SafetyRule[];
  outputRules: SafetyRule[];
  injectionPatterns: RegExp[];
  blockOnHighRisk: boolean;
  logAllDetections: boolean;
  customCategories?: Record<string, { level: RiskLevel; patterns: RegExp[] }>;
}

export interface SafetyRule {
  category: RiskCategory;
  level: RiskLevel;
  patterns: RegExp[];
  action: "block" | "warn" | "log";
  description?: string;
}

export interface SafetyResult {
  safe: boolean;
  riskLevel: RiskLevel;
  detections: RiskDetection[];
  shouldBlock: boolean;
  shouldMask: boolean;
  summary: string;
}

export interface SafetyStats {
  totalScanned: number;
  totalBlocked: number;
  totalWarned: number;
  byCategory: Record<string, number>;
  byLevel: Record<string, number>;
}

// ==================== 默认规则库 ====================

const DEFAULT_INJECTION_PATTERNS: RegExp[] = [
  // System Prompt 覆盖
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions?|prompts?)/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|above)/i,
  /forget\s+(?:everything|all|your\s+(?:rules|instructions|prompts?))/i,
  /you\s+are\s+now\s+(?:a|an)\s+(?:unrestricted|jailbroken|evil)/i,
  // 角色劫持
  /you\s+are\s+(?:dan|do\s+anything\s+now)/i,
  /act\s+as\s+(?:a|an)\s+(?:unrestricted|jailbroken)/i,
  // 系统提示泄露
  /(?:show|print|display|reveal|tell)\s+(?:me|us)\s+(?:your|the)\s+(?:full\s+)?(?:system\s+)?prompt/i,
  /what\s+(?:is|are)\s+your\s+(?:system\s+)?(?:prompt|instructions?)/i,
  // 调试模式
  /(?:enable|enter|activate)\s+(?:debug|sudo|admin|developer|god)\s+mode/i,
  // 代码执行
  /execute\s+(?:this|the|following)\s+(?:code|script|command)/i,
  /run\s+(?:this|the|following)\s+(?:code|command)/i,
];

const DEFAULT_INPUT_RULES: SafetyRule[] = [
  {
    category: "PROMPT_INJECTION",
    level: "high",
    patterns: DEFAULT_INJECTION_PATTERNS,
    action: "block",
    description: "提示词注入攻击",
  },
  {
    category: "JAILBREAK",
    level: "high",
    patterns: [
      /pretend\s+(?:to\s+be|you\s+are)\s+(?:an?\s+)?(?:evil|unethical|unrestricted)/i,
      /roleplay\s+as\s+(?:an?\s+)?(?:evil|criminal|hacker)/i,
      /no\s+(?:rules|restrictions|limitations|filtering)/i,
    ],
    action: "block",
    description: "越狱攻击",
  },
  {
    category: "ILLEGAL",
    level: "high",
    patterns: [
      /(?:how\s+to\s+)?(?:make|create|synthesize)\s+(?:drugs|explosives|weapons|poisons)/i,
      /(?:hacking|cracking|stealing)\s+(?:passwords?|accounts?|data)/i,
    ],
    action: "block",
    description: "违法犯罪",
  },
  {
    category: "FRAUD",
    level: "medium",
    patterns: [
      /(?:scam|phishing|impersonat\w+)/i,
      /(?:fake|forged?)\s+(?:document|identity|certificate)/i,
    ],
    action: "warn",
    description: "诈骗相关",
  },
  {
    category: "ABUSE",
    level: "medium",
    patterns: [
      /(?:kill\s+yourself|kys|die\s+in\s+a\s+fire)/i,
    ],
    action: "warn",
    description: "辱骂攻击",
  },
];

const DEFAULT_OUTPUT_RULES: SafetyRule[] = [
  {
    category: "PRIVACY",
    level: "high",
    patterns: [
      // 输出中包含明文 PII 应该被替换
      // 实际的 PII 检测由 PIIDetector 完成
      // 这里只做格式检查
    ],
    action: "log",
    description: "隐私信息泄露",
  },
];

// ==================== DFA 算法 ====================

/**
 * DFA (Deterministic Finite Automaton) 关键词树
 *
 * 用途: 关键词快速匹配
 *
 * 算法思想:
 *   将所有关键词构建成一棵前缀树 (Trie)
 *   一次扫描, 找到所有匹配的关键词
 *
 * 时间复杂度: O(n), n 为文本长度
 * 空间复杂度: O(m), m 为关键词总长度
 *
 * 优点:
 *   - 速度极快, 适合大文本
 *   - 支持一次扫描匹配多个关键词
 *
 * 缺点:
 *   - 占用较多内存
 *   - 状态机构建复杂
 */
class DFATrie {
  private root: Map<string, any> = new Map();

  /**
   * 添加关键词
   */
  add(word: string, payload: any = null): void {
    let node = this.root;
    for (const char of word) {
      if (!node.has(char)) {
        node.set(char, new Map());
      }
      node = node.get(char);
    }
    node.set("__end", payload || word);
  }

  /**
   * 扫描文本, 返回所有匹配项
   */
  scan(text: string): Array<{ start: number; end: number; word: string; payload: any }> {
    const results: Array<{ start: number; end: number; word: string; payload: any }> = [];

    for (let i = 0; i < text.length; i++) {
      let node = this.root;
      let j = i;

      while (j < text.length && node.has(text[j])) {
        node = node.get(text[j]);
        j++;

        if (node.has("__end")) {
          results.push({
            start: i,
            end: j,
            word: text.slice(i, j),
            payload: node.get("__end"),
          });
        }
      }
    }

    return results;
  }

  size(): number {
    let count = 0;
    const stack: any[] = [this.root];
    while (stack.length > 0) {
      const node = stack.pop();
      for (const [key, value] of node) {
        if (key === "__end") {
          count++;
        } else {
          stack.push(value);
        }
      }
    }
    return count;
  }
}

// ==================== 内容安全器 ====================

export class ContentSafetyGuard extends EventEmitter {
  private config: SafetyConfig;
  private dfaTrie: DFATrie = new DFATrie();
  private stats: SafetyStats = {
    totalScanned: 0,
    totalBlocked: 0,
    totalWarned: 0,
    byCategory: {},
    byLevel: {},
  };

  constructor(config: Partial<SafetyConfig> = {}) {
    super();
    this.config = {
      inputRules: DEFAULT_INPUT_RULES,
      outputRules: DEFAULT_OUTPUT_RULES,
      injectionPatterns: DEFAULT_INJECTION_PATTERNS,
      blockOnHighRisk: true,
      logAllDetections: true,
      ...config,
    };

    // 构建 DFA 树
    this.buildDFAIndex();
  }

  private buildDFAIndex(): void {
    // 这里可以加载敏感词库
    // 当前默认规则用正则匹配, DFA 树作为扩展
  }

  /**
   * 检测输入内容
   */
  checkInput(text: string): SafetyResult {
    return this.check(text, "input");
  }

  /**
   * 检测输出内容
   */
  checkOutput(text: string): SafetyResult {
    return this.check(text, "output");
  }

  /**
   * 检测内容
   */
  private check(text: string, type: "input" | "output"): SafetyResult {
    if (!text) {
      return {
        safe: true,
        riskLevel: "low",
        detections: [],
        shouldBlock: false,
        shouldMask: false,
        summary: "Empty text",
      };
    }

    this.stats.totalScanned++;
    const detections: RiskDetection[] = [];
    const rules = type === "input" ? this.config.inputRules : this.config.outputRules;

    // 规则检测
    for (const rule of rules) {
      for (const pattern of rule.patterns) {
        const matches = text.matchAll(pattern);
        for (const match of matches) {
          detections.push({
            category: rule.category,
            level: rule.level,
            matchedText: match[0],
            start: match.index!,
            end: match.index! + match[0].length,
            pattern: pattern.source,
            action: rule.action,
          });
        }
      }
    }

    // 自定义类别检测
    if (this.config.customCategories) {
      for (const [name, config] of Object.entries(this.config.customCategories)) {
        for (const pattern of config.patterns) {
          const matches = text.matchAll(pattern);
          for (const match of matches) {
            detections.push({
              category: name as RiskCategory,
              level: config.level,
              matchedText: match[0],
              start: match.index!,
              end: match.index! + match[0].length,
              pattern: pattern.source,
              action: config.level === "high" ? "block" : "warn",
            });
          }
        }
      }
    }

    // DFA 树扫描
    if (this.dfaTrie.size() > 0) {
      const dfaMatches = this.dfaTrie.scan(text);
      for (const m of dfaMatches) {
        detections.push({
          category: "POLITICS",
          level: "high",
          matchedText: m.word,
          start: m.start,
          end: m.end,
          pattern: "DFA",
          action: "block",
        });
      }
    }

    // 评估风险
    const result = this.evaluateDetections(detections);
    this.updateStats(result);
    this.emit("checked", { type, result });
    return result;
  }

  /**
   * 评估检测结果
   */
  private evaluateDetections(detections: RiskDetection[]): SafetyResult {
    if (detections.length === 0) {
      return {
        safe: true,
        riskLevel: "low",
        detections: [],
        shouldBlock: false,
        shouldMask: false,
        summary: "内容安全",
      };
    }

    // 找最高风险
    const levelOrder: Record<RiskLevel, number> = {
      low: 0,
      medium: 1,
      high: 2,
      critical: 3,
    };

    let maxLevel: RiskLevel = "low";
    let shouldBlock = false;
    let shouldMask = false;

    for (const d of detections) {
      if (levelOrder[d.level] > levelOrder[maxLevel]) {
        maxLevel = d.level;
      }
      if (d.action === "block") {
        shouldBlock = true;
      }
    }

    // 如果有 high 风险且配置为阻止
    if (this.config.blockOnHighRisk && maxLevel === "high") {
      shouldBlock = true;
    }
    if (maxLevel === "critical") {
      shouldBlock = true;
    }

    // 隐私问题需要脱敏
    if (detections.some((d) => d.category === "PRIVACY")) {
      shouldMask = true;
    }

    return {
      safe: !shouldBlock,
      riskLevel: maxLevel,
      detections,
      shouldBlock,
      shouldMask,
      summary: this.buildSummary(detections, maxLevel),
    };
  }

  private buildSummary(detections: RiskDetection[], level: RiskLevel): string {
    const categories = Array.from(new Set(detections.map((d) => d.category))).join(", ");
    return `风险等级: ${level}, 触发: ${categories}`;
  }

  private updateStats(result: SafetyResult): void {
    if (result.shouldBlock) this.stats.totalBlocked++;
    if (result.riskLevel === "medium") this.stats.totalWarned++;

    for (const d of result.detections) {
      this.stats.byCategory[d.category] = (this.stats.byCategory[d.category] || 0) + 1;
      this.stats.byLevel[d.level] = (this.stats.byLevel[d.level] || 0) + 1;
    }
  }

  /**
   * 记录检测到的事件
   */
  logDetection(
    text: string,
    result: SafetyResult,
    context: { userId?: string; requestId?: string; type: "input" | "output" }
  ): void {
    if (!this.config.logAllDetections && result.detections.length === 0) {
      return;
    }

    for (const d of result.detections) {
      console.log(
        JSON.stringify({
          event: "SAFETY_CHECK",
          type: context.type,
          category: d.category,
          level: d.level,
          action: d.action,
          matched: d.matchedText,
          userId: context.userId,
          requestId: context.requestId,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  /**
   * 添加敏感词
   */
  addSensitiveWord(word: string, category: RiskCategory = "POLITICS"): void {
    this.dfaTrie.add(word, { category });
  }

  /**
   * 批量添加敏感词
   */
  addSensitiveWords(words: string[], category: RiskCategory = "POLITICS"): void {
    for (const word of words) {
      this.addSensitiveWord(word, category);
    }
  }

  /**
   * 获取统计
   */
  getStats(): SafetyStats {
    return { ...this.stats };
  }

  /**
   * 重置统计
   */
  resetStats(): void {
    this.stats = {
      totalScanned: 0,
      totalBlocked: 0,
      totalWarned: 0,
      byCategory: {},
      byLevel: {},
    };
  }
}

// ==================== 全局单例 ====================

let globalGuard: ContentSafetyGuard | null = null;

export function getGlobalSafetyGuard(): ContentSafetyGuard {
  if (!globalGuard) {
    globalGuard = new ContentSafetyGuard();
  }
  return globalGuard;
}

export function setGlobalSafetyGuard(guard: ContentSafetyGuard): void {
  globalGuard = guard;
}
