/**
 * 文本处理工具
 */

import { Tool, ToolResult } from "../types";

export const textProcessTool: Tool = {
  definition: {
    name: "text_process",
    description: "处理和分析文本，支持统计、转换、提取等操作",
    parameters: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "要处理的文本内容",
        },
        operation: {
          type: "string",
          description: "操作类型",
          enum: [
            "count_chars",
            "count_words",
            "count_lines",
            "to_upper",
            "to_lower",
            "capitalize",
            "reverse",
            "trim",
            "word_frequency",
            "extract_emails",
            "extract_urls",
            "extract_numbers",
            "summary",
          ],
        },
        language: {
          type: "string",
          description: "语言，例如：zh, en。默认为自动检测",
        },
      },
      required: ["text", "operation"],
    },
  },
  execute: async (params): Promise<ToolResult> => {
    const startTime = Date.now();
    const { text, operation } = params;

    try {
      let result: any;

      switch (operation) {
        case "count_chars":
          result = {
            charCount: text.length,
            charCountNoSpaces: text.replace(/\s/g, "").length,
            chineseCharCount: (text.match(/[\u4e00-\u9fa5]/g) || []).length,
            englishCharCount: (text.match(/[a-zA-Z]/g) || []).length,
            numberCount: (text.match(/[0-9]/g) || []).length,
          };
          break;

        case "count_words":
          const words = text.match(/[\w\u4e00-\u9fa5]+/g) || [];
          result = {
            wordCount: words.length,
            words: words.slice(0, 100), // 只返回前100个
          };
          break;

        case "count_lines":
          const lines = text.split("\n");
          result = {
            lineCount: lines.length,
            nonEmptyLines: lines.filter((l: string) => l.trim().length > 0).length,
          };
          break;

        case "to_upper":
          result = {
            original: text,
            result: text.toUpperCase(),
          };
          break;

        case "to_lower":
          result = {
            original: text,
            result: text.toLowerCase(),
          };
          break;

        case "capitalize":
          result = {
            original: text,
            result: text.replace(/\b\w/g, (c: string) => c.toUpperCase()),
          };
          break;

        case "reverse":
          result = {
            original: text,
            result: text.split("").reverse().join(""),
          };
          break;

        case "trim":
          result = {
            original: text,
            result: text.trim(),
          };
          break;

        case "word_frequency":
          const wordList = text.toLowerCase().match(/[\w\u4e00-\u9fa5]+/g) || [];
          const freq: Record<string, number> = {};
          for (const word of wordList) {
            freq[word] = (freq[word] || 0) + 1;
          }
          const sorted = Object.entries(freq)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 50);
          result = {
            totalUniqueWords: Object.keys(freq).length,
            topWords: sorted.map(([word, count]) => ({ word, count })),
          };
          break;

        case "extract_emails":
          const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
          const emails = text.match(emailRegex) || [];
          result = {
            count: emails.length,
            emails: [...new Set(emails)],
          };
          break;

        case "extract_urls":
          const urlRegex = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi;
          const urls = text.match(urlRegex) || [];
          result = {
            count: urls.length,
            urls: [...new Set(urls)],
          };
          break;

        case "extract_numbers":
          const numberRegex = /-?\d+\.?\d*/g;
          const numbers = text.match(numberRegex) || [];
          result = {
            count: numbers.length,
            numbers: numbers.map(Number),
          };
          break;

        case "summary":
          // 简单的摘要：取前几句话
          const sentences = text.split(/[。！？.!?]+/).filter((s: string) => s.trim());
          const summarySentences = sentences.slice(0, 3).join("。");
          result = {
            originalLength: text.length,
            summary: summarySentences,
            sentenceCount: sentences.length,
          };
          break;

        default:
          throw new Error(`Unknown operation: ${operation}`);
      }

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: "text_process",
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: "execution_error",
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: "text_process",
        },
      };
    }
  },
  category: "utility",
  tags: ["text", "utility", "analysis"],
  timeout: 10000,
  maxRetries: 0,
};

export default textProcessTool;
