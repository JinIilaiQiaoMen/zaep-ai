/**
 * Token 计数与上下文窗口管理
 *
 * 功能：
 *  - 估算文本 Token 数量
 *  - 管理对话上下文窗口，避免超出 Token 限制
 *  - 支持滑动窗口策略
 *  - 支持对话摘要（预留接口）
 */

export interface TokenCountResult {
  totalTokens: number;
  chineseTokens: number;
  englishTokens: number;
  otherTokens: number;
  charCount: number;
}

export interface ContextWindowConfig {
  maxTokens: number;
  systemReserveTokens: number;
  responseReserveTokens: number;
  strategy: "sliding_window" | "summary" | "hybrid";
  recentMessagesCount: number;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string;
}

export class TokenManager {
  private config: Required<ContextWindowConfig>;

  constructor(config?: Partial<ContextWindowConfig>) {
    this.config = {
      maxTokens: config?.maxTokens ?? 8192,
      systemReserveTokens: config?.systemReserveTokens ?? 1024,
      responseReserveTokens: config?.responseReserveTokens ?? 1024,
      strategy: config?.strategy ?? "sliding_window",
      recentMessagesCount: config?.recentMessagesCount ?? 10,
    };
  }

  countTokens(text: string): TokenCountResult {
    if (!text) {
      return {
        totalTokens: 0,
        chineseTokens: 0,
        englishTokens: 0,
        otherTokens: 0,
        charCount: 0,
      };
    }

    const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    const otherChars = text.length - chineseChars - englishChars;

    const chineseTokens = Math.ceil(chineseChars / 1.5);
    const englishTokens = Math.ceil(englishChars / 4);
    const otherTokens = Math.ceil(otherChars / 3);

    return {
      totalTokens: chineseTokens + englishTokens + otherTokens,
      chineseTokens,
      englishTokens,
      otherTokens,
      charCount: text.length,
    };
  }

  countMessageTokens(message: ChatMessage): number {
    let tokenCount = 0;

    tokenCount += 4;

    tokenCount += this.countTokens(message.content).totalTokens;

    if (message.name) {
      tokenCount += this.countTokens(message.name).totalTokens + 1;
    }

    return tokenCount;
  }

  countMessagesTokens(messages: ChatMessage[]): number {
    let total = 0;
    for (const msg of messages) {
      total += this.countMessageTokens(msg);
    }
    total += 2;
    return total;
  }

  getAvailableTokens(systemPrompt?: string): number {
    const usedTokens = this.config.systemReserveTokens + this.config.responseReserveTokens;

    if (systemPrompt) {
      const systemTokens = this.countTokens(systemPrompt).totalTokens;
      return this.config.maxTokens - usedTokens - systemTokens;
    }

    return this.config.maxTokens - usedTokens;
  }

  fitContextWindow(
    messages: ChatMessage[],
    systemPrompt?: string
  ): {
    messages: ChatMessage[];
    truncated: boolean;
    removedCount: number;
    totalTokens: number;
  } {
    const availableTokens = this.getAvailableTokens(systemPrompt);
    const currentTokens = this.countMessagesTokens(messages);

    if (currentTokens <= availableTokens) {
      return {
        messages: [...messages],
        truncated: false,
        removedCount: 0,
        totalTokens: currentTokens,
      };
    }

    const systemMessages = messages.filter((m) => m.role === "system");
    const nonSystemMessages = messages.filter((m) => m.role !== "system");

    let resultMessages: ChatMessage[] = [];
    let removedCount = 0;

    switch (this.config.strategy) {
      case "sliding_window":
        resultMessages = this.slidingWindow(nonSystemMessages, availableTokens);
        removedCount = nonSystemMessages.length - resultMessages.length;
        break;

      case "summary":
      case "hybrid":
      default:
        resultMessages = this.slidingWindow(nonSystemMessages, availableTokens);
        removedCount = nonSystemMessages.length - resultMessages.length;
        break;
    }

    const finalMessages = [...systemMessages, ...resultMessages];
    const finalTokens = this.countMessagesTokens(finalMessages);

    return {
      messages: finalMessages,
      truncated: removedCount > 0,
      removedCount,
      totalTokens: finalTokens,
    };
  }

  private slidingWindow(
    messages: ChatMessage[],
    maxTokens: number
  ): ChatMessage[] {
    const recentCount = Math.min(this.config.recentMessagesCount, messages.length);
    const recentMessages = messages.slice(-recentCount);

    let totalTokens = this.countMessagesTokens(recentMessages);

    if (totalTokens <= maxTokens) {
      let result = [...recentMessages];
      for (let i = messages.length - recentCount - 1; i >= 0; i--) {
        const msgTokens = this.countMessageTokens(messages[i]);
        if (totalTokens + msgTokens <= maxTokens) {
          result.unshift(messages[i]);
          totalTokens += msgTokens;
        } else {
          break;
        }
      }
      return result;
    }

    let result: ChatMessage[] = [];
    totalTokens = 0;

    for (let i = messages.length - 1; i >= 0; i--) {
      const msgTokens = this.countMessageTokens(messages[i]);
      if (totalTokens + msgTokens <= maxTokens) {
        result.unshift(messages[i]);
        totalTokens += msgTokens;
      } else {
        break;
      }
    }

    return result;
  }

  formatTokenUsage(tokens: number): string {
    if (tokens < 1000) {
      return `${tokens} tokens`;
    }
    if (tokens < 1000000) {
      return `${(tokens / 1000).toFixed(1)}K tokens`;
    }
    return `${(tokens / 1000000).toFixed(2)}M tokens`;
  }

  estimateCost(tokens: number, model: string = "gpt-3.5-turbo"): number {
    const pricing: Record<string, { input: number; output: number }> = {
      "gpt-3.5-turbo": { input: 0.0015, output: 0.002 },
      "gpt-4": { input: 0.03, output: 0.06 },
      "gpt-4-turbo": { input: 0.01, output: 0.03 },
    };

    const price = pricing[model] || pricing["gpt-3.5-turbo"];
    return (tokens / 1000) * price.input;
  }

  updateConfig(config: Partial<ContextWindowConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): ContextWindowConfig {
    return { ...this.config };
  }
}

export default TokenManager;
