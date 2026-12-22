/**
 * 对话摘要与分层记忆
 *
 * 功能：
 *  - 对话摘要生成
 *  - 短期记忆（最近对话）
 *  - 长期记忆（摘要 + 关键信息）
 *  - 工作记忆（当前任务相关）
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  timestamp?: string;
  metadata?: Record<string, any>;
}

export interface ConversationSummary {
  id: string;
  conversationId: string;
  summary: string;
  keyPoints: string[];
  topics: string[];
  createdAt: string;
  messageCount: number;
  tokenCount: number;
}

export interface LayeredMemoryConfig {
  shortTermLimit: number;
  longTermLimit: number;
  enableSummary: boolean;
  summaryInterval: number;
  maxSummaryTokens: number;
}

export class ConversationSummarizer {
  private llmClient: any;
  private maxSummaryTokens: number;

  constructor(llmClient?: any, maxSummaryTokens = 500) {
    this.llmClient = llmClient;
    this.maxSummaryTokens = maxSummaryTokens;
  }

  async summarize(
    messages: ChatMessage[],
    options?: {
      maxLength?: number;
      includeKeyPoints?: boolean;
    }
  ): Promise<ConversationSummary> {
    const maxLength = options?.maxLength ?? 500;

    if (messages.length === 0) {
      return {
        id: `sum_${Date.now()}`,
        conversationId: "",
        summary: "暂无对话内容",
        keyPoints: [],
        topics: [],
        createdAt: new Date().toISOString(),
        messageCount: 0,
        tokenCount: 0,
      };
    }

    if (messages.length <= 2) {
      const content = messages
        .map((m) => `${m.role === "user" ? "用户" : "助手"}: ${m.content}`)
        .join("\n");

      return {
        id: `sum_${Date.now()}`,
        conversationId: "",
        summary: content.substring(0, maxLength),
        keyPoints: messages.map((m) => m.content.substring(0, 100)),
        topics: [],
        createdAt: new Date().toISOString(),
        messageCount: messages.length,
        tokenCount: this.estimateTokens(content),
      };
    }

    try {
      if (this.llmClient) {
        return await this.summarizeWithLLM(messages, maxLength);
      }
    } catch (e) {
      console.warn("[Summarizer] LLM summary failed, using extractive:", e);
    }

    return this.extractiveSummarize(messages, maxLength);
  }

  private async summarizeWithLLM(
    messages: ChatMessage[],
    maxLength: number
  ): Promise<ConversationSummary> {
    const conversationText = messages
      .map((m) => `${m.role === "user" ? "用户" : "助手"}: ${m.content}`)
      .join("\n");

    const prompt = `
请将以下对话总结为一段简洁的摘要，并提取关键点和主题。

对话内容：
${conversationText.substring(0, 4000)}

请以 JSON 格式输出，包含以下字段：
- summary: 摘要（不超过 ${maxLength} 字）
- keyPoints: 关键点数组（3-5个）
- topics: 主题标签数组（2-3个）
`;

    try {
      const response = await this.llmClient.chat([
        { role: "system", content: "你是一个专业的对话摘要生成器。" },
        { role: "user", content: prompt },
      ]);

      const content = response.content || response;
      const jsonMatch = content.match(/\{[\s\S]*\}/);

      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          id: `sum_${Date.now()}`,
          conversationId: "",
          summary: parsed.summary || content.substring(0, maxLength),
          keyPoints: parsed.keyPoints || [],
          topics: parsed.topics || [],
          createdAt: new Date().toISOString(),
          messageCount: messages.length,
          tokenCount: this.estimateTokens(conversationText),
        };
      }
    } catch (e) {
      // fall through to extractive
    }

    return this.extractiveSummarize(messages, maxLength);
  }

  private extractiveSummarize(
    messages: ChatMessage[],
    maxLength: number
  ): ConversationSummary {
    const userMessages = messages.filter((m) => m.role === "user");
    const assistantMessages = messages.filter((m) => m.role === "assistant");

    const keyPoints: string[] = [];
    const topics: Set<string> = new Set();

    for (const msg of [...userMessages, ...assistantMessages].slice(0, 10)) {
      const content = msg.content;
      if (content.length > 20) {
        keyPoints.push(content.substring(0, 100));
      }

      const keywords = this.extractKeywords(content);
      keywords.slice(0, 3).forEach((k) => topics.add(k));
    }

    const firstUser = userMessages[0]?.content || "";
    const lastAssistant = assistantMessages[assistantMessages.length - 1]?.content || "";

    let summary = "";
    if (firstUser) {
      summary += `用户询问：${firstUser.substring(0, 100)}... `;
    }
    if (lastAssistant) {
      summary += `助手回答：${lastAssistant.substring(0, 150)}...`;
    }

    summary = summary.substring(0, maxLength);

    const fullText = messages.map((m) => m.content).join("\n");

    return {
      id: `sum_${Date.now()}`,
      conversationId: "",
      summary,
      keyPoints: keyPoints.slice(0, 5),
      topics: Array.from(topics).slice(0, 5),
      createdAt: new Date().toISOString(),
      messageCount: messages.length,
      tokenCount: this.estimateTokens(fullText),
    };
  }

  private extractKeywords(text: string): string[] {
    const stopWords = new Set([
      "的", "是", "在", "了", "和", "与", "或", "等", "也", "都",
      "我", "你", "他", "她", "它", "我们", "你们", "他们",
      "the", "a", "an", "is", "are", "was", "were", "be", "been",
      "and", "or", "but", "in", "on", "at", "to", "for", "of",
      "什么", "怎么", "如何", "为什么", "这个", "那个", "一个",
    ]);

    const words = text
      .toLowerCase()
      .split(/[\s,，。！？.!?;:；：、\n\r\t]+/)
      .filter((word) => word.length >= 2 && !stopWords.has(word));

    const freq: Record<string, number> = {};
    for (const word of words) {
      freq[word] = (freq[word] || 0) + 1;
    }

    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word]) => word);
  }

  private estimateTokens(text: string): number {
    if (!text) return 0;
    const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    return Math.ceil(chineseChars / 1.5) + Math.ceil(englishChars / 4);
  }
}

export class LayeredMemory {
  private config: LayeredMemoryConfig;
  private shortTermMemory: ChatMessage[] = [];
  private longTermMemory: ConversationSummary[] = [];
  private workingMemory: Record<string, any> = {};
  private summarizer: ConversationSummarizer;

  constructor(config?: Partial<LayeredMemoryConfig>, llmClient?: any) {
    this.config = {
      shortTermLimit: config?.shortTermLimit ?? 20,
      longTermLimit: config?.longTermLimit ?? 50,
      enableSummary: config?.enableSummary ?? true,
      summaryInterval: config?.summaryInterval ?? 10,
      maxSummaryTokens: config?.maxSummaryTokens ?? 500,
    };
    this.summarizer = new ConversationSummarizer(llmClient, this.config.maxSummaryTokens);
  }

  addMessage(message: ChatMessage): void {
    this.shortTermMemory.push({
      ...message,
      timestamp: message.timestamp || new Date().toISOString(),
    });

    if (
      this.config.enableSummary &&
      this.shortTermMemory.length >= this.config.summaryInterval * 2
    ) {
      this.compressShortTerm();
    }

    if (this.shortTermMemory.length > this.config.shortTermLimit * 2) {
      this.shortTermMemory = this.shortTermMemory.slice(-this.config.shortTermLimit);
    }
  }

  addMessages(messages: ChatMessage[]): void {
    messages.forEach((m) => this.addMessage(m));
  }

  getShortTerm(limit?: number): ChatMessage[] {
    const n = limit ?? this.config.shortTermLimit;
    return this.shortTermMemory.slice(-n);
  }

  getLongTerm(limit?: number): ConversationSummary[] {
    const n = limit ?? this.config.longTermLimit;
    return this.longTermMemory.slice(-n).reverse();
  }

  getContext(maxTokens?: number): string {
    const parts: string[] = [];

    if (this.longTermMemory.length > 0) {
      parts.push("【历史对话摘要】");
      for (const summary of this.longTermMemory.slice(-3)) {
        parts.push(`- ${summary.summary}`);
      }
      parts.push("");
    }

    parts.push("【最近对话】");
    for (const msg of this.shortTermMemory.slice(-10)) {
      const role = msg.role === "user" ? "用户" : msg.role === "assistant" ? "助手" : msg.role;
      parts.push(`${role}: ${msg.content.substring(0, 500)}`);
    }

    return parts.join("\n");
  }

  getWorkingMemory<T = any>(key: string): T | undefined {
    return this.workingMemory[key];
  }

  setWorkingMemory(key: string, value: any): void {
    this.workingMemory[key] = value;
  }

  clearWorkingMemory(): void {
    this.workingMemory = {};
  }

  async summarizeAll(): Promise<ConversationSummary> {
    const allMessages = [...this.shortTermMemory];
    const summary = await this.summarizer.summarize(allMessages);
    return summary;
  }

  private compressShortTerm(): void {
    const toCompress = this.shortTermMemory.slice(0, this.config.summaryInterval);
    if (toCompress.length < 2) return;

    this.summarizer.summarize(toCompress).then((summary) => {
      this.longTermMemory.push(summary);
      if (this.longTermMemory.length > this.config.longTermLimit) {
        this.longTermMemory = this.longTermMemory.slice(-this.config.longTermLimit);
      }
    }).catch((e) => {
      console.warn("[LayeredMemory] Compression failed:", e);
    });

    this.shortTermMemory = this.shortTermMemory.slice(this.config.summaryInterval);
  }

  clear(): void {
    this.shortTermMemory = [];
    this.longTermMemory = [];
    this.workingMemory = {};
  }

  getStats() {
    return {
      shortTermCount: this.shortTermMemory.length,
      longTermCount: this.longTermMemory.length,
      workingMemoryKeys: Object.keys(this.workingMemory).length,
    };
  }
}

export default { ConversationSummarizer, LayeredMemory };
