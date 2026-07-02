/**
 * 上下文管理器
 * 
 * 负责管理对话上下文，支持滑动窗口、摘要压缩等策略，
 * 确保上下文不会超出 Token 限制。
 */

import { ChatMessage, ContextWindowConfig, ContextStats, MessageRole } from "./types";

export class ContextManager {
  private messages: ChatMessage[] = [];
  private config: Required<ContextWindowConfig>;
  private systemPrompt: string = "";
  private isCompressed: boolean = false;
  private compressionRatio: number = 0;

  constructor(config?: Partial<ContextWindowConfig>) {
    this.config = {
      maxTokens: config?.maxTokens ?? 6000,
      strategy: config?.strategy ?? "sliding_window",
      keepSystemPrompt: config?.keepSystemPrompt ?? true,
      keepRecentMessages: config?.keepRecentMessages ?? 10,
      summarizeThreshold: config?.summarizeThreshold ?? 0.8,
    };
  }

  /**
   * 设置系统提示词
   */
  setSystemPrompt(prompt: string): void {
    this.systemPrompt = prompt;
    this.isCompressed = false;
  }

  /**
   * 添加消息
   */
  addMessage(message: ChatMessage): void {
    this.messages.push(message);
    this.checkAndCompress();
  }

  /**
   * 批量添加消息
   */
  addMessages(messages: ChatMessage[]): void {
    this.messages.push(...messages);
    this.checkAndCompress();
  }

  /**
   * 获取所有消息（包含系统提示词）
   */
  getMessages(): ChatMessage[] {
    const result: ChatMessage[] = [];

    if (this.config.keepSystemPrompt && this.systemPrompt) {
      result.push({
        role: "system",
        content: this.systemPrompt,
      });
    }

    result.push(...this.messages);
    return result;
  }

  /**
   * 获取消息数量
   */
  getMessageCount(): number {
    return this.messages.length;
  }

  /**
   * 清空消息
   */
  clear(): void {
    this.messages = [];
    this.isCompressed = false;
    this.compressionRatio = 0;
  }

  /**
   * 获取上下文统计信息
   */
  getStats(): ContextStats {
    const systemTokens = this.estimateTokens(this.systemPrompt);
    const conversationTokens = this.estimateTokens(
      this.messages.filter((m) => m.role !== "tool").map((m) => m.content).join("\n")
    );
    const toolResultTokens = this.estimateTokens(
      this.messages.filter((m) => m.role === "tool").map((m) => m.content).join("\n")
    );

    return {
      totalMessages: this.messages.length + (this.systemPrompt ? 1 : 0),
      totalTokens: systemTokens + conversationTokens + toolResultTokens,
      systemTokens,
      conversationTokens,
      toolResultTokens,
      isCompressed: this.isCompressed,
      compressionRatio: this.isCompressed ? this.compressionRatio : undefined,
    };
  }

  /**
   * 获取最近的 N 条消息
   */
  getRecentMessages(count: number): ChatMessage[] {
    return this.messages.slice(-count);
  }

  /**
   * 检查是否需要压缩，并执行压缩
   */
  private checkAndCompress(): void {
    const stats = this.getStats();
    const usageRatio = stats.totalTokens / this.config.maxTokens;

    if (usageRatio >= this.config.summarizeThreshold) {
      this.compress();
    }
  }

  /**
   * 压缩上下文
   */
  private compress(): void {
    const oldTokenCount = this.getStats().totalTokens;

    switch (this.config.strategy) {
      case "sliding_window":
        this.slidingWindowCompress();
        break;
      case "summarize":
        this.summarizeCompress();
        break;
      case "hybrid":
        this.hybridCompress();
        break;
    }

    const newTokenCount = this.getStats().totalTokens;
    this.compressionRatio = oldTokenCount > 0 ? newTokenCount / oldTokenCount : 0;
    this.isCompressed = true;
  }

  /**
   * 滑动窗口压缩
   * 只保留最近的 N 条消息
   */
  private slidingWindowCompress(): void {
    const keepCount = this.config.keepRecentMessages;
    if (this.messages.length > keepCount) {
      this.messages = this.messages.slice(-keepCount);
    }
  }

  /**
   * 摘要压缩
   * 将历史消息总结成一段摘要
   * 注意：这需要 LLM 支持，这里只是占位实现
   */
  private summarizeCompress(): void {
    // 简化实现：只保留最近的几条，前面的用摘要代替
    // 实际实现需要调用 LLM 生成摘要
    const keepCount = Math.floor(this.config.keepRecentMessages / 2);
    const oldMessages = this.messages.slice(0, -keepCount);
    const recentMessages = this.messages.slice(-keepCount);

    if (oldMessages.length > 0) {
      // 生成简单的摘要（实际应该用 LLM 生成）
      const summary = this.generateSimpleSummary(oldMessages);

      this.messages = [
        {
          role: "system",
          content: `【对话历史摘要】\n${summary}\n\n（以上是之前对话的摘要，以下是最近的对话）`,
        },
        ...recentMessages,
      ];
    }
  }

  /**
   * 混合压缩
   * 结合滑动窗口和摘要
   */
  private hybridCompress(): void {
    // 先滑动窗口，再摘要
    this.slidingWindowCompress();
    this.summarizeCompress();
  }

  /**
   * 生成简单摘要
   * 注意：这是简化实现，实际应该用 LLM 生成
   */
  private generateSimpleSummary(messages: ChatMessage[]): string {
    const userMessages = messages.filter((m) => m.role === "user");
    const assistantMessages = messages.filter((m) => m.role === "assistant");

    return `之前共有 ${messages.length} 条消息，其中用户 ${userMessages.length} 条，助手 ${assistantMessages.length} 条。
用户主要询问了 ${userMessages.length} 个问题，助手进行了相应的回答。
（注：这是自动生成的简单摘要，完整内容已被压缩以节省 Token）`;
  }

  /**
   * 估算 Token 数量
   * 简化估算：中文约 1.5 字 = 1 token，英文约 4 字符 = 1 token
   */
  private estimateTokens(text: string): number {
    if (!text) return 0;

    // 中文字符数
    const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    // 英文字符数
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    // 其他字符
    const otherChars = text.length - chineseChars - englishChars;

    // 简化估算
    const chineseTokens = Math.ceil(chineseChars / 1.5);
    const englishTokens = Math.ceil(englishChars / 4);
    const otherTokens = Math.ceil(otherChars / 3);

    return chineseTokens + englishTokens + otherTokens;
  }
}

export default ContextManager;
