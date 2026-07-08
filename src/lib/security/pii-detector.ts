/**
 * PII 检测与脱敏模块
 *
 * 核心思想:
 *   自动识别和脱敏文本中的个人敏感信息
 *   包括: 身份证、手机号、银行卡、邮箱、姓名等
 *
 * 检测策略:
 *   - 正则表达式: 格式明确的敏感信息 (速度快)
 *   - 关键词触发: 基于业务关键词的间接识别
 *
 * 脱敏策略:
 *   - partial: 部分遮盖 (推荐, 保留部分信息)
 *   - full: 完全替换
 *   - hash: 哈希替换 (可追溯)
 *
 * 优点:
 *   - 自动化, 减少人工审查
 *   - 符合国内合规要求
 *   - 支持多种脱敏策略
 *
 * 缺点:
 *   - 误判和漏判
 *   - 正则无法处理所有变体
 *   - 性能开销
 */

import crypto from "node:crypto";

// ==================== 类型定义 ====================

export type PIIType =
  | "ID_CARD" // 身份证
  | "PHONE" // 手机号
  | "BANK_CARD" // 银行卡
  | "EMAIL" // 邮箱
  | "IP_ADDRESS" // IP地址
  | "PERSON_NAME" // 人名 (基于上下文)
  | "ADDRESS" // 详细地址
  | "COMPANY_SECRET" // 商业敏感
  | "PASSPORT"; // 护照

export type MaskStrategy = "partial" | "full" | "hash";

export interface PIIDetection {
  type: PIIType;
  text: string;
  start: number;
  end: number;
  confidence: number;
  masked: string;
}

export interface PIIConfig {
  strategy: MaskStrategy;
  detectTypes: PIIType[];
  preserveLength: boolean; // 脱敏后是否保持原长度
  salt?: string; // 哈希脱敏的盐值
  customPatterns?: Record<string, RegExp>; // 自定义模式
  customMaskers?: Record<string, (text: string) => string>; // 自定义脱敏函数
}

export interface PIIStats {
  totalScanned: number;
  totalDetected: number;
  detectionRate: number;
  byType: Record<string, number>;
}

// ==================== 检测规则 ====================

interface DetectionRule {
  type: PIIType;
  pattern: RegExp;
  confidence: number;
  masker: (text: string, strategy: MaskStrategy) => string;
  validator?: (text: string) => boolean;
}

const DEFAULT_RULES: DetectionRule[] = [
  {
    type: "ID_CARD",
    // 中国大陆身份证: 6位地址码 + 8位生日 + 3位顺序码 + 1位校验
    pattern: /\b\d{6}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g,
    confidence: 0.95,
    masker: (text, strategy) => {
      if (strategy === "full") return "[身份证]";
      if (strategy === "hash") return `[ID_${hashShort(text)}]`;
      // partial: 保留前6位和后4位
      return text.slice(0, 6) + "********" + text.slice(-4);
    },
    validator: validateChineseIDCard,
  },
  {
    type: "PHONE",
    // 中国大陆手机号
    pattern: /\b1[3-9]\d{9}\b/g,
    confidence: 0.9,
    masker: (text, strategy) => {
      if (strategy === "full") return "[手机号]";
      if (strategy === "hash") return `[PHONE_${hashShort(text)}]`;
      return text.slice(0, 3) + "****" + text.slice(7);
    },
  },
  {
    type: "BANK_CARD",
    // 银行卡号 16-19 位
    pattern: /\b\d{16,19}\b/g,
    confidence: 0.7,
    masker: (text, strategy) => {
      if (strategy === "full") return "[银行卡号]";
      if (strategy === "hash") return `[BANK_${hashShort(text)}]`;
      return text.slice(0, 4) + "*".repeat(text.length - 8) + text.slice(-4);
    },
    validator: (text) => {
      // Luhn 校验
      return luhnCheck(text);
    },
  },
  {
    type: "EMAIL",
    pattern: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,
    confidence: 0.95,
    masker: (text, strategy) => {
      if (strategy === "full") return "[邮箱]";
      if (strategy === "hash") return `[EMAIL_${hashShort(text)}]`;
      const [user, domain] = text.split("@");
      const maskedUser = user.slice(0, 2) + "***";
      return `${maskedUser}@${domain}`;
    },
  },
  {
    type: "IP_ADDRESS",
    // IPv4
    pattern: /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d{1,2})\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d{1,2})\b/g,
    confidence: 0.85,
    masker: (text, strategy) => {
      if (strategy === "full") return "[IP]";
      const parts = text.split(".");
      return `${parts[0]}.***.***.${parts[3]}`;
    },
  },
  {
    type: "PASSPORT",
    // 中国护照: 1个大写字母 + 8位数字
    pattern: /\b[A-Z]\d{8}\b/g,
    confidence: 0.85,
    masker: (text, strategy) => {
      if (strategy === "full") return "[护照]";
      return text.slice(0, 1) + "*******" + text.slice(-2);
    },
  },
];

// ==================== 工具函数 ====================

function hashShort(text: string, salt: string = "pii-salt"): string {
  return crypto
    .createHash("sha256")
    .update(salt + text)
    .digest("hex")
    .slice(0, 6);
}

/**
 * 中国大陆身份证校验
 *
 * 算法:
 *   1. 前17位数字分别乘以权重: 7,9,10,5,8,4,2,1,6,3,7,9,10,5,8,4,2
 *   2. 加权求和
 *   3. 对11取模
 *   4. 结果对照: 0→1, 1→0, 2→X, 3→9, 4→8, 5→7, 6→6, 7→5, 8→4, 9→3, 10→2
 *   5. 与第18位比对
 */
function validateChineseIDCard(id: string): boolean {
  if (id.length !== 18) return false;

  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const checkCodes = ["1", "0", "X", "9", "8", "7", "6", "5", "4", "3", "2"];

  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const digit = parseInt(id[i], 10);
    if (isNaN(digit)) return false;
    sum += digit * weights[i];
  }

  const expected = checkCodes[sum % 11];
  return expected === id[17].toUpperCase();
}

/**
 * Luhn 校验 (信用卡/银行卡号)
 *
 * 算法:
 *   1. 从右到左, 奇数位直接相加
 *   2. 偶数位 * 2, 如果 > 9 则 - 9
 *   3. 总和 % 10 == 0 → 合法
 */
function luhnCheck(num: string): boolean {
  let sum = 0;
  let isEven = false;

  for (let i = num.length - 1; i >= 0; i--) {
    let digit = parseInt(num[i], 10);
    if (isNaN(digit)) return false;

    if (isEven) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }

    sum += digit;
    isEven = !isEven;
  }

  return sum % 10 === 0;
}

// ==================== PII 检测器 ====================

export class PIIDetector {
  private config: Required<PIIConfig>;
  private stats: PIIStats = {
    totalScanned: 0,
    totalDetected: 0,
    detectionRate: 0,
    byType: {},
  };

  constructor(config: Partial<PIIConfig> = {}) {
    this.config = {
      strategy: "partial",
      detectTypes: ["ID_CARD", "PHONE", "BANK_CARD", "EMAIL", "IP_ADDRESS", "PASSPORT"],
      preserveLength: true,
      salt: "pii-default-salt",
      customPatterns: {},
      customMaskers: {},
      ...config,
    };
  }

  /**
   * 检测 PII
   */
  detect(text: string): PIIDetection[] {
    if (!text) return [];

    this.stats.totalScanned++;
    const detections: PIIDetection[] = [];

    for (const rule of DEFAULT_RULES) {
      if (!this.config.detectTypes.includes(rule.type)) continue;

      const matches = text.matchAll(rule.pattern);
      for (const match of matches) {
        const matchedText = match[0];

        // 执行额外校验
        if (rule.validator && !rule.validator(matchedText)) {
          continue;
        }

        detections.push({
          type: rule.type,
          text: matchedText,
          start: match.index!,
          end: match.index! + matchedText.length,
          confidence: rule.confidence,
          masked: rule.masker(matchedText, this.config.strategy),
        });
      }
    }

    // 自定义模式
    for (const [name, pattern] of Object.entries(this.config.customPatterns)) {
      const matches = text.matchAll(pattern);
      const type = name as PIIType;
      for (const match of matches) {
        detections.push({
          type,
          text: match[0],
          start: match.index!,
          end: match.index! + match[0].length,
          confidence: 0.6,
          masked: this.config.customMaskers[name]
            ? this.config.customMaskers[name](match[0])
            : this.defaultMask(match[0]),
        });
      }
    }

    // 排序
    detections.sort((a, b) => a.start - b.start);

    // 更新统计
    if (detections.length > 0) {
      this.stats.totalDetected++;
      for (const d of detections) {
        this.stats.byType[d.type] = (this.stats.byType[d.type] || 0) + 1;
      }
    }
    this.stats.detectionRate =
      this.stats.totalScanned > 0
        ? this.stats.totalDetected / this.stats.totalScanned
        : 0;

    return detections;
  }

  /**
   * 脱敏文本
   */
  mask(text: string, strategy?: MaskStrategy): string {
    const detections = this.detect(text);
    if (detections.length === 0) return text;

    // 从后向前替换, 避免索引错位
    let result = text;
    for (let i = detections.length - 1; i >= 0; i--) {
      const d = detections[i];
      const masked = strategy && strategy !== this.config.strategy
        ? this.applyStrategy(d.text, strategy)
        : d.masked;
      result = result.slice(0, d.start) + masked + result.slice(d.end);
    }

    return result;
  }

  /**
   * 异步脱敏 (支持自定义策略)
   */
  async maskWithStrategy(
    text: string,
    strategy: MaskStrategy
  ): Promise<string> {
    return this.mask(text, strategy);
  }

  private applyStrategy(text: string, strategy: MaskStrategy): string {
    switch (strategy) {
      case "full":
        return "[已脱敏]";
      case "hash":
        return `[HASH_${hashShort(text, this.config.salt)}]`;
      case "partial":
      default:
        return this.defaultMask(text);
    }
  }

  private defaultMask(text: string): string {
    if (text.length <= 4) return "*".repeat(text.length);
    return text.slice(0, 2) + "*".repeat(text.length - 4) + text.slice(-2);
  }

  /**
   * 审计日志记录
   */
  logDetections(
    detections: PIIDetection[],
    context: { userId?: string; requestId?: string; action?: string }
  ): void {
    if (detections.length === 0) return;

    for (const d of detections) {
      console.log(
        JSON.stringify({
          event: "PII_DETECTED",
          type: d.type,
          confidence: d.confidence,
          action: context.action || "MASKED",
          userId: context.userId,
          requestId: context.requestId,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }

  /**
   * 获取统计
   */
  getStats(): PIIStats {
    return { ...this.stats };
  }

  /**
   * 重置统计
   */
  resetStats(): void {
    this.stats = {
      totalScanned: 0,
      totalDetected: 0,
      detectionRate: 0,
      byType: {},
    };
  }
}

// ==================== 全局单例 ====================

let globalDetector: PIIDetector | null = null;

export function getGlobalPIIDetector(): PIIDetector {
  if (!globalDetector) {
    globalDetector = new PIIDetector({
      strategy: "partial",
      salt: process.env.PII_SALT || "default-salt",
    });
  }
  return globalDetector;
}

export function setGlobalPIIDetector(detector: PIIDetector): void {
  globalDetector = detector;
}
