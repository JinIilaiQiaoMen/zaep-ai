/**
 * 高级文本切块器
 *
 * 增强的切块策略：
 *  - 父子块（Parent-Child Chunking）：大块用于检索，小块用于回答
 *  - 语义分块增强：基于语义边界的切块
 *  - 元数据增强：丰富的块元数据信息
 */

import { TextChunk, ChunkConfig } from "./types";

export interface AdvancedChunkConfig extends ChunkConfig {
  useParentChild?: boolean;
  parentChunkSize?: number;
  parentChunkOverlap?: number;
  childChunkSize?: number;
  childChunkOverlap?: number;
  enhanceMetadata?: boolean;
}

export interface ParentChildChunk {
  parent: TextChunk;
  children: TextChunk[];
}

export class AdvancedTextChunker {
  private config: Required<AdvancedChunkConfig>;

  constructor(config?: Partial<AdvancedChunkConfig>) {
    this.config = {
      strategy: config?.strategy ?? "recursive",
      chunkSize: config?.chunkSize ?? 1000,
      chunkOverlap: config?.chunkOverlap ?? 200,
      separator: config?.separator ?? "\n",
      useParentChild: config?.useParentChild ?? false,
      parentChunkSize: config?.parentChunkSize ?? 2000,
      parentChunkOverlap: config?.parentChunkOverlap ?? 400,
      childChunkSize: config?.childChunkSize ?? 500,
      childChunkOverlap: config?.childChunkOverlap ?? 100,
      enhanceMetadata: config?.enhanceMetadata ?? true,
    };
  }

  chunk(text: string, documentId: string, documentName: string): TextChunk[] {
    if (!text || text.trim().length === 0) {
      return [];
    }

    if (this.config.useParentChild) {
      const parentChildChunks = this.parentChildChunk(text, documentId, documentName);
      return parentChildChunks.flatMap((pc) => [pc.parent, ...pc.children]);
    }

    return this.standardChunk(text, documentId, documentName);
  }

  chunkWithParentChild(
    text: string,
    documentId: string,
    documentName: string
  ): ParentChildChunk[] {
    if (!text || text.trim().length === 0) {
      return [];
    }

    return this.parentChildChunk(text, documentId, documentName);
  }

  private standardChunk(text: string, documentId: string, documentName: string): TextChunk[] {
    const { strategy, chunkSize, chunkOverlap } = this.config;

    let chunks: TextChunk[];

    switch (strategy) {
      case "fixed":
        chunks = this.fixedSizeChunk(text, documentId, documentName, chunkSize, chunkOverlap);
        break;
      case "sentence":
        chunks = this.sentenceChunk(text, documentId, documentName, chunkSize, chunkOverlap);
        break;
      case "paragraph":
        chunks = this.paragraphChunk(text, documentId, documentName, chunkSize, chunkOverlap);
        break;
      case "semantic":
      case "recursive":
        chunks = this.recursiveChunk(text, documentId, documentName, chunkSize, chunkOverlap);
        break;
      default:
        chunks = this.recursiveChunk(text, documentId, documentName, chunkSize, chunkOverlap);
    }

    if (this.config.enhanceMetadata) {
      return this.enhanceChunkMetadata(chunks, text);
    }

    return chunks;
  }

  private parentChildChunk(
    text: string,
    documentId: string,
    documentName: string
  ): ParentChildChunk[] {
    const { parentChunkSize, parentChunkOverlap, childChunkSize, childChunkOverlap } =
      this.config;

    const parents = this.paragraphChunk(
      text,
      documentId,
      documentName,
      parentChunkSize,
      parentChunkOverlap
    );

    const result: ParentChildChunk[] = [];

    for (let i = 0; i < parents.length; i++) {
      const parent = parents[i];
      const parentId = `${documentId}-parent-${i}`;

      const parentChunk: TextChunk = {
        ...parent,
        id: parentId,
        metadata: {
          ...parent.metadata,
          chunkType: "parent",
          parentIndex: i,
          childCount: 0,
        },
      };

      const children = this.fixedSizeChunk(
        parent.content,
        documentId,
        documentName,
        childChunkSize,
        childChunkOverlap
      ).map((child, j) => ({
        ...child,
        id: `${parentId}-child-${j}`,
        metadata: {
          ...child.metadata,
          chunkType: "child",
          parentId,
          parentIndex: i,
          childIndex: j,
          startPosition: parent.metadata.startPosition + child.metadata.startPosition,
          endPosition: parent.metadata.startPosition + child.metadata.endPosition,
        },
      }));

      parentChunk.metadata.childCount = children.length;

      result.push({
        parent: parentChunk,
        children,
      });
    }

    return result;
  }

  private fixedSizeChunk(
    text: string,
    documentId: string,
    documentName: string,
    chunkSize: number,
    chunkOverlap: number
  ): TextChunk[] {
    const chunks: TextChunk[] = [];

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

  private sentenceChunk(
    text: string,
    documentId: string,
    documentName: string,
    chunkSize: number,
    chunkOverlap: number
  ): TextChunk[] {
    const chunks: TextChunk[] = [];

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

  private paragraphChunk(
    text: string,
    documentId: string,
    documentName: string,
    chunkSize: number,
    chunkOverlap: number
  ): TextChunk[] {
    const chunks: TextChunk[] = [];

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

  private recursiveChunk(
    text: string,
    documentId: string,
    documentName: string,
    chunkSize: number,
    chunkOverlap: number
  ): TextChunk[] {
    const paragraphChunks = this.paragraphChunk(
      text,
      documentId,
      documentName,
      chunkSize,
      chunkOverlap
    );

    const hasOversized = paragraphChunks.some(
      (chunk) => chunk.content.length > chunkSize * 1.5
    );

    if (!hasOversized) {
      return paragraphChunks;
    }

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
        const sentenceChunks = this.sentenceChunk(
          paraChunk.content,
          documentId,
          documentName,
          chunkSize,
          chunkOverlap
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

  private enhanceChunkMetadata(chunks: TextChunk[], fullText: string): TextChunk[] {
    const totalChunks = chunks.length;

    return chunks.map((chunk, index) => {
      const content = chunk.content;
      const paragraphCount = (content.match(/\n\s*\n/g) || []).length + 1;
      const sentenceCount = (content.match(/[。！？.!?]/g) || []).length;

      return {
        ...chunk,
        metadata: {
          ...chunk.metadata,
          paragraphCount,
          sentenceCount,
          totalChunks,
          isFirstChunk: index === 0,
          isLastChunk: index === totalChunks - 1,
          relativePosition: totalChunks > 1 ? index / (totalChunks - 1) : 0,
        },
      };
    });
  }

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

  updateConfig(config: Partial<AdvancedChunkConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): AdvancedChunkConfig {
    return { ...this.config };
  }
}

export default AdvancedTextChunker;
