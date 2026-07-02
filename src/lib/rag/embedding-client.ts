/**
 * Embedding 客户端
 * 
 * 支持多种 Embedding 服务：OpenAI、Ollama、Coze、自定义
 */

import { EmbeddingConfig } from "./types";

export class EmbeddingClient {
  private config: EmbeddingConfig;

  constructor(config?: Partial<EmbeddingConfig>) {
    this.config = {
      provider: config?.provider ?? "ollama",
      model: config?.model ?? "nomic-embed-text",
      apiUrl: config?.apiUrl,
      apiKey: config?.apiKey,
      dimension: config?.dimension,
      batchSize: config?.batchSize ?? 10,
      maxRetries: config?.maxRetries ?? 2,
      timeout: config?.timeout ?? 30000,
    };
  }

  /**
   * 生成单个文本的 Embedding
   */
  async embed(text: string): Promise<number[]> {
    const result = await this.embedBatch([text]);
    return result[0];
  }

  /**
   * 批量生成 Embedding
   */
  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const batchSize = this.config.batchSize || 10;
    const results: number[][] = [];

    // 分批处理
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchResults = await this.embedBatchInternal(batch);
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<EmbeddingConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 获取当前配置
   */
  getConfig(): EmbeddingConfig {
    return { ...this.config };
  }

  /**
   * 测试连接
   */
  async testConnection(): Promise<{ success: boolean; error?: string }> {
    try {
      const result = await this.embed("test");
      return {
        success: result.length > 0,
        error: result.length === 0 ? "Empty embedding returned" : undefined,
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
      };
    }
  }

  // ==================== 私有方法 ====================

  /**
   * 内部批量 Embedding 实现
   */
  private async embedBatchInternal(texts: string[]): Promise<number[][]> {
    const maxRetries = this.config.maxRetries || 2;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.callEmbeddingApi(texts);
      } catch (error) {
        lastError = error as Error;

        if (attempt < maxRetries) {
          // 指数退避
          const delay = Math.pow(2, attempt) * 1000;
          await this.sleep(delay);
        }
      }
    }

    throw lastError || new Error("Embedding failed after retries");
  }

  /**
   * 调用 Embedding API
   */
  private async callEmbeddingApi(texts: string[]): Promise<number[][]> {
    switch (this.config.provider) {
      case "openai":
        return this.embedWithOpenAI(texts);
      case "ollama":
        return this.embedWithOllama(texts);
      case "coze":
        return this.embedWithCoze(texts);
      case "custom":
        return this.embedWithCustom(texts);
      default:
        return this.embedWithOllama(texts);
    }
  }

  /**
   * OpenAI Embedding
   */
  private async embedWithOpenAI(texts: string[]): Promise<number[][]> {
    const apiUrl = this.config.apiUrl || "https://api.openai.com/v1";
    const apiKey = this.config.apiKey || process.env.OPENAI_API_KEY;

    if (!apiKey) {
      throw new Error("OpenAI API key is required");
    }

    const response = await fetch(`${apiUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        input: texts,
      }),
      signal: AbortSignal.timeout(this.config.timeout || 30000),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${error}`);
    }

    const data = await response.json();
    return data.data.map((item: any) => item.embedding);
  }

  /**
   * Ollama Embedding
   */
  private async embedWithOllama(texts: string[]): Promise<number[][]> {
    const apiUrl = this.config.apiUrl || process.env.EMBEDDING_API_URL || "http://localhost:11434";

    const results: number[][] = [];

    // Ollama 目前只支持单个文本，需要逐个处理
    for (const text of texts) {
      const response = await fetch(`${apiUrl}/api/embeddings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.config.model,
          prompt: text,
        }),
        signal: AbortSignal.timeout(this.config.timeout || 30000),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Ollama API error: ${response.status} ${error}`);
      }

      const data = await response.json();
      results.push(data.embedding);
    }

    return results;
  }

  /**
   * Coze Embedding
   */
  private async embedWithCoze(texts: string[]): Promise<number[][]> {
    // Coze Embedding API 实现
    // 这里可以根据实际的 Coze API 文档来实现
    throw new Error("Coze embedding not implemented yet");
  }

  /**
   * 自定义 Embedding
   */
  private async embedWithCustom(texts: string[]): Promise<number[][]> {
    const apiUrl = this.config.apiUrl;

    if (!apiUrl) {
      throw new Error("Custom embedding API URL is required");
    }

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: this.config.model,
        input: texts,
      }),
      signal: AbortSignal.timeout(this.config.timeout || 30000),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Custom embedding API error: ${response.status} ${error}`);
    }

    const data = await response.json();

    // 尝试解析不同的响应格式
    if (data.data && Array.isArray(data.data)) {
      return data.data.map((item: any) => item.embedding || item.vector || item);
    }

    if (data.embeddings && Array.isArray(data.embeddings)) {
      return data.embeddings;
    }

    if (Array.isArray(data)) {
      return data;
    }

    throw new Error("Unsupported embedding response format");
  }

  /**
   * 睡眠
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export default EmbeddingClient;
