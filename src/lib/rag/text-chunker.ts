/**
 * 文本切块器
 * 
 * 支持多种切块策略：固定大小、语义、句子、段落、递归
 */

import { ChunkConfig, ChunkStrategy, TextChunk } from "./types";

export class TextChunker {
  private config: ChunkConfig;

  constructor(config?: Partial<ChunkConfig>) {
    this.config = {
      strategy: config?.strategy ?? "recursive",
      chunkSize: config?.chunkSize ?? 1000,
      chunkOverlap: config?.chunkOverlap ?? 200,
      separator: config?.separator,
    };
  }

  /**
   * 将文本切块
   */
  chunk(text: string, documentId: string, documentName: string): TextChunk[] {
    if (!text || text.trim().length === 0) {
      return [];
    }

    let chunks: TextChunk[];

    switch (this.config.strategy) {
      case "fixed":
        chunks = this.fixedSizeChunk(text, documentId, documentName);
        break;
      case "sentence":
        chunks = this.sentenceChunk(text, documentId, documentName);
        break;
      case "paragraph":
        chunks = this.paragraphChunk(text, documentId, documentName);
        break;
      case "recursive":
        chunks = this.recursiveChunk(text, documentId, documentName);
        break;
      case "semantic":
        // 语义切块需要 LLM 支持，这里先用递归切块作为替代
        chunks = this.recursiveChunk(text, documentId, documentName);
        break;
      default:
        chunks = this.recursiveChunk(text, documentId, documentName);
    }

    return chunks;
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<ChunkConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * 获取当前配置
   */
  getConfig(): ChunkConfig {
    return { ...this.config };
  }

  // ==================== 切块策略实现 ====================

  /**
   * 固定大小切块
   */
  private fixedSizeChunk(text: string, documentId: string, documentName: string): TextChunk[] {
    const chunks: TextChunk[] = [];
    const { chunkSize, chunkOverlap } = this.config;

    let start = 0;
    let index = 0;

    while (start < text.length) {
      const end = Math.min(start + chunkSize, text.length);
      const content = text.slice(start, end);

      chunks.push({
        id: `${documentId}-chunk-${index}`,
        content,
        metadata: {
          documentId,
          documentName,
          chunkIndex: index,
          startPosition: start,
          endPosition: end,
          tokenCount: this.estimateTokens(content),
        },
      });

      if (end >= text.length) {
        break;
      }

      start = end - chunkOverlap;
      index++;
    }

    return chunks;
  }

  /**
   * 句子级切块
   */
  private sentenceChunk(text: string, documentId: string, documentName: string): TextChunk[] {
    const chunks: TextChunk[] = [];
    const { chunkSize, chunkOverlap } = this.config;

    // 按句子分割（支持中英文）
    const sentenceRegex = /[^。！？.!?]+[。！？.!?]+/g;
    const sentences = text.match(sentenceRegex) || [text];

    let currentChunk = "";
    let currentStart = 0;
    let index = 0;

    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i];

      if (currentChunk.length + sentence.length <= chunkSize) {
        currentChunk += sentence;
      } else {
        if (currentChunk) {
          chunks.push({
            id: `${documentId}-chunk-${index}`,
            content: currentChunk,
            metadata: {
              documentId,
              documentName,
              chunkIndex: index,
              startPosition: currentStart,
              endPosition: currentStart + currentChunk.length,
              tokenCount: this.estimateTokens(currentChunk),
            },
          });
          index++;
        }

        // 处理重叠
        if (chunkOverlap > 0 && chunks.length > 0) {
          const prevChunk = chunks[chunks.length - 1];
          const overlapText = prevChunk.content.slice(-chunkOverlap);
          currentChunk = overlapText + sentence;
          currentStart = prevChunk.metadata.endPosition - chunkOverlap;
        } else {
          currentChunk = sentence;
          currentStart = text.indexOf(sentence, currentStart);
        }
      }
    }

    // 处理最后一个块
    if (currentChunk) {
      chunks.push({
        id: `${documentId}-chunk-${index}`,
        content: currentChunk,
        metadata: {
          documentId,
          documentName,
          chunkIndex: index,
          startPosition: currentStart,
          endPosition: currentStart + currentChunk.length,
          tokenCount: this.estimateTokens(currentChunk),
        },
      });
    }

    return chunks;
  }

  /**
   * 段落级切块
   */
  private paragraphChunk(text: string, documentId: string, documentName: string): TextChunk[] {
    const chunks: TextChunk[] = [];
    const { chunkSize, chunkOverlap } = this.config;

    // 按段落分割（空行分隔）
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());

    let currentChunk = "";
    let currentStart = 0;
    let index = 0;

    for (const paragraph of paragraphs) {
      if (currentChunk.length + paragraph.length <= chunkSize) {
        currentChunk += (currentChunk ? "\n\n" : "") + paragraph;
      } else {
        if (currentChunk) {
          chunks.push({
            id: `${documentId}-chunk-${index}`,
            content: currentChunk,
            metadata: {
              documentId,
              documentName,
              chunkIndex: index,
              startPosition: currentStart,
              endPosition: currentStart + currentChunk.length,
              tokenCount: this.estimateTokens(currentChunk),
            },
          });
          index++;
        }

        // 处理重叠
        if (chunkOverlap > 0 && chunks.length > 0) {
          const prevChunk = chunks[chunks.length - 1];
          const overlapText = prevChunk.content.slice(-chunkOverlap);
          currentChunk = overlapText + "\n\n" + paragraph;
          currentStart = prevChunk.metadata.endPosition - chunkOverlap;
        } else {
          currentChunk = paragraph;
          currentStart = text.indexOf(paragraph, currentStart);
        }
      }
    }

    // 处理最后一个块
    if (currentChunk) {
      chunks.push({
        id: `${documentId}-chunk-${index}`,
        content: currentChunk,
        metadata: {
          documentId,
          documentName,
          chunkIndex: index,
          startPosition: currentStart,
          endPosition: currentStart + currentChunk.length,
          tokenCount: this.estimateTokens(currentChunk),
        },
      });
    }

    return chunks;
  }

  /**
   * 递归切块
   * 先按段落，再按句子，最后按字符
   */
  private recursiveChunk(text: string, documentId: string, documentName: string): TextChunk[] {
    const { chunkSize } = this.config;

    // 先尝试段落级
    const paragraphChunks = this.paragraphChunk(text, documentId, documentName);

    // 检查是否有块超过大小限制
    const hasOversized = paragraphChunks.some(
      (chunk) => chunk.content.length > chunkSize * 1.5
    );

    if (!hasOversized) {
      return paragraphChunks;
    }

    // 如果有超大块，使用句子级切块
    const chunks: TextChunk[] = [];
    let index = 0;

    for (const paraChunk of paragraphChunks) {
      if (paraChunk.content.length <= chunkSize * 1.5) {
        chunks.push({
          ...paraChunk,
          id: `${documentId}-chunk-${index}`,
          metadata: {
            ...paraChunk.metadata,
            chunkIndex: index,
          },
        });
        index++;
      } else {
        // 对超大段落使用句子级切块
        const sentenceChunks = this.sentenceChunk(
          paraChunk.content,
          documentId,
          documentName
        );
        for (const sentChunk of sentenceChunks) {
          chunks.push({
            ...sentChunk,
            id: `${documentId}-chunk-${index}`,
            metadata: {
              ...sentChunk.metadata,
              chunkIndex: index,
              startPosition: sentChunk.metadata.startPosition + paraChunk.metadata.startPosition,
              endPosition: sentChunk.metadata.endPosition + paraChunk.metadata.startPosition,
            },
          });
          index++;
        }
      }
    }

    return chunks;
  }

  // ==================== 工具方法 ====================

  /**
   * 估算 Token 数量
   * 简化估算：中文约 1.5 字 = 1 token，英文约 4 字符 = 1 token
   */
  private estimateTokens(text: string): number {
    if (!text) return 0;

    const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    const otherChars = text.length - chineseChars - englishChars;

    const chineseTokens = Math.ceil(chineseChars / 1.5);
    const englishTokens = Math.ceil(englishChars / 4);
    const otherTokens = Math.ceil(otherChars / 3);

    return chineseTokens + englishTokens + otherTokens;
  }
}

export default TextChunker;
