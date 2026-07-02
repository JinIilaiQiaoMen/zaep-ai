/**
 * 文档解析器
 * 
 * 支持多种文档格式的解析：PDF、Word、Excel、PPT、HTML、Markdown、JSON、CSV 等
 * 注意：部分格式需要额外的依赖，这里提供基础实现
 */

import { DocumentType, ParseResult, Document, DocumentMetadata } from "./types";

export class DocumentParser {
  /**
   * 解析文档
   */
  async parse(content: string | Buffer, type: DocumentType, options?: {
    filename?: string;
    metadata?: Partial<DocumentMetadata>;
  }): Promise<ParseResult> {
    try {
      let textContent = "";
      let metadata: Partial<DocumentMetadata> = { ...options?.metadata };

      switch (type) {
        case "text":
        case "markdown":
          textContent = typeof content === "string" ? content : content.toString("utf-8");
          break;

        case "html":
          textContent = this.parseHtml(typeof content === "string" ? content : content.toString("utf-8"));
          break;

        case "json":
          textContent = this.parseJson(typeof content === "string" ? content : content.toString("utf-8"));
          break;

        case "csv":
          textContent = this.parseCsv(typeof content === "string" ? content : content.toString("utf-8"));
          break;

        case "pdf":
          // PDF 解析需要额外的库，这里返回原始内容
          // 实际项目中可以使用 pdf-parse 或 pdfjs-dist
          textContent = typeof content === "string" ? content : "[PDF 文档 - 需要 pdf-parse 库支持]";
          break;

        case "word":
          // Word 解析需要额外的库
          textContent = typeof content === "string" ? content : "[Word 文档 - 需要 mammoth 库支持]";
          break;

        case "excel":
          // Excel 解析需要额外的库
          textContent = typeof content === "string" ? content : "[Excel 文档 - 需要 xlsx 库支持]";
          break;

        case "ppt":
          // PPT 解析需要额外的库
          textContent = typeof content === "string" ? content : "[PPT 文档 - 需要 pptx 库支持]";
          break;

        default:
          textContent = typeof content === "string" ? content : content.toString("utf-8");
      }

      // 清理文本
      textContent = this.cleanText(textContent);

      // 填充元数据
      metadata.type = type;
      metadata.size = textContent.length;
      if (options?.filename && !metadata.name) {
        metadata.name = options.filename;
      }

      return {
        success: true,
        content: textContent,
        metadata,
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
      };
    }
  }

  /**
   * 根据文件名推断文档类型
   */
  inferType(filename: string): DocumentType {
    const ext = filename.toLowerCase().split(".").pop();

    const typeMap: Record<string, DocumentType> = {
      txt: "text",
      md: "markdown",
      markdown: "markdown",
      html: "html",
      htm: "html",
      json: "json",
      csv: "csv",
      pdf: "pdf",
      doc: "word",
      docx: "word",
      xls: "excel",
      xlsx: "excel",
      ppt: "ppt",
      pptx: "ppt",
    };

    return typeMap[ext || ""] || "text";
  }

  /**
   * 检查是否支持该类型
   */
  isSupported(type: DocumentType): boolean {
    const supported: DocumentType[] = [
      "text",
      "markdown",
      "html",
      "json",
      "csv",
      "pdf",
      "word",
      "excel",
      "ppt",
    ];
    return supported.includes(type);
  }

  // ==================== 格式解析方法 ====================

  /**
   * 解析 HTML
   */
  private parseHtml(html: string): string {
    // 简单的 HTML 文本提取
    // 移除 script 和 style 标签
    let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "");
    text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");

    // 移除 HTML 标签
    text = text.replace(/<[^>]+>/g, " ");

    // 解码 HTML 实体
    text = this.decodeHtmlEntities(text);

    // 清理多余空白
    text = text.replace(/\s+/g, " ").trim();

    return text;
  }

  /**
   * 解析 JSON
   */
  private parseJson(jsonStr: string): string {
    try {
      const data = JSON.parse(jsonStr);
      return this.jsonToText(data);
    } catch {
      return jsonStr;
    }
  }

  /**
   * 解析 CSV
   */
  private parseCsv(csv: string): string {
    const lines = csv.split("\n").filter((line) => line.trim());
    if (lines.length === 0) return "";

    const headers = lines[0].split(",").map((h) => h.trim());
    const rows = lines.slice(1);

    const result: string[] = [];
    result.push(`CSV 数据，共 ${rows.length} 行，${headers.length} 列`);
    result.push(`列名：${headers.join("、")}`);
    result.push("");

    // 只保留前 100 行，避免文本过长
    const displayRows = rows.slice(0, 100);
    for (let i = 0; i < displayRows.length; i++) {
      const values = displayRows[i].split(",").map((v) => v.trim());
      result.push(`第 ${i + 1} 行：${values.join(" | ")}`);
    }

    if (rows.length > 100) {
      result.push(`... 还有 ${rows.length - 100} 行数据`);
    }

    return result.join("\n");
  }

  // ==================== 工具方法 ====================

  /**
   * 清理文本
   */
  private cleanText(text: string): string {
    // 移除多余的空白字符
    let cleaned = text.replace(/\r\n/g, "\n");
    cleaned = cleaned.replace(/\r/g, "\n");
    cleaned = cleaned.replace(/\n{3,}/g, "\n\n");
    cleaned = cleaned.replace(/[ \t]+/g, " ");
    cleaned = cleaned.trim();

    // 移除零宽字符
    cleaned = cleaned.replace(/[\u200B-\u200D\uFEFF]/g, "");

    return cleaned;
  }

  /**
   * 解码 HTML 实体
   */
  private decodeHtmlEntities(text: string): string {
    const entities: Record<string, string> = {
      "&nbsp;": " ",
      "&amp;": "&",
      "&lt;": "<",
      "&gt;": ">",
      "&quot;": '"',
      "&#39;": "'",
      "&#x27;": "'",
      "&#x2F;": "/",
      "&#92;": "\\",
    };

    let decoded = text;
    for (const [entity, char] of Object.entries(entities)) {
      decoded = decoded.replace(new RegExp(entity, "g"), char);
    }

    return decoded;
  }

  /**
   * JSON 转文本
   */
  private jsonToText(data: any, indent: number = 0): string {
    const prefix = "  ".repeat(indent);

    if (data === null || data === undefined) {
      return `${prefix}null`;
    }

    if (typeof data === "string" || typeof data === "number" || typeof data === "boolean") {
      return `${prefix}${data}`;
    }

    if (Array.isArray(data)) {
      if (data.length === 0) {
        return `${prefix}[]`;
      }
      const items = data.map((item, index) => {
        if (typeof item === "object" && item !== null) {
          return `${prefix}- 第 ${index + 1} 项：\n${this.jsonToText(item, indent + 1)}`;
        }
        return `${prefix}- ${item}`;
      });
      return items.join("\n");
    }

    if (typeof data === "object") {
      const entries = Object.entries(data);
      if (entries.length === 0) {
        return `${prefix}{}`;
      }
      const items = entries.map(([key, value]) => {
        if (typeof value === "object" && value !== null) {
          return `${prefix}${key}：\n${this.jsonToText(value, indent + 1)}`;
        }
        return `${prefix}${key}：${value}`;
      });
      return items.join("\n");
    }

    return `${prefix}${String(data)}`;
  }
}

export default DocumentParser;
