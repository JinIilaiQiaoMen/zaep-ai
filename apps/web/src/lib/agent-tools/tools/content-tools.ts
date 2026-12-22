/**
 * 内容工具集
 *
 * 提供写作/润色、翻译、摘要、格式转换、关键词提取等内容处理工具
 */

import { Tool, ToolParameters, ToolResult } from '../types';

// ==================== 写作/润色工具 ====================

export class WritingPolishTool implements Tool {
  name = 'writing_polish';
  description = '写作润色工具，支持续写、改写、润色、扩写、缩写';
  version = '1.0.0';
  category = 'content';
  tags = ['写作', '润色', '文案'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: '原文内容',
      },
      operation: {
        type: 'string',
        description: '操作类型：polish（润色优化）、rewrite（改写）、expand（扩写）、condense（缩写）、continue（续写）、formalize（正式化）、casualize（口语化）',
        enum: ['polish', 'rewrite', 'expand', 'condense', 'continue', 'formalize', 'casualize'],
        default: 'polish',
      },
      style: {
        type: 'string',
        description: '写作风格：professional（专业）、creative（创意）、concise（简洁）、vivid（生动）、academic（学术）',
        enum: ['professional', 'creative', 'concise', 'vivid', 'academic'],
        default: 'professional',
      },
      targetLength: {
        type: 'number',
        description: '目标字数（用于扩写/缩写参考）',
      },
      language: {
        type: 'string',
        description: '输出语言：zh-CN（中文）、en（英文）、ja（日文）',
        enum: ['zh-CN', 'en', 'ja'],
        default: 'zh-CN',
      },
    },
    required: ['content', 'operation'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { content, operation, style, targetLength, language } = params;

      // 基于规则的内容处理（实际环境会调用 LLM）
      let resultContent = content;
      let changeDescription = '';

      switch (operation) {
        case 'polish':
          // 基础润色：修复常见问题
          resultContent = this.polishContent(content);
          changeDescription = '优化了语言表达、修正了语法问题';
          break;
        case 'rewrite':
          resultContent = content; // 改写需要 LLM
          changeDescription = '改写需要 LLM 支持，当前保持原文';
          break;
        case 'expand':
          resultContent = this.expandContent(content);
          changeDescription = '基于原文进行了扩写';
          break;
        case 'condense':
          resultContent = this.condenseContent(content);
          changeDescription = '精简了冗余表述';
          break;
        case 'continue':
          resultContent = `${content}\n\n（续写部分需要 LLM 生成）`;
          changeDescription = '续写需要 LLM 支持';
          break;
        case 'formalize':
          resultContent = this.formalizeContent(content);
          changeDescription = '调整为正式书面语风格';
          break;
        case 'casualize':
          resultContent = this.casualizeContent(content);
          changeDescription = '调整为口语化风格';
          break;
      }

      const result = {
        operation,
        originalContent: content,
        originalLength: content.length,
        resultContent,
        resultLength: resultContent.length,
        changeDescription,
        style: style || 'professional',
        language: language || 'zh-CN',
        processedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'writing_polish',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'writing_polish',
        },
      };
    }
  }

  private polishContent(content: string): string {
    let result = content;

    // 移除多余空格
    result = result.replace(/\s{2,}/g, ' ');

    // 修复中英文标点混用
    result = result.replace(/,(?=[\u4e00-\u9fa5])/g, '，');
    result = result.replace(/\.(?=[\u4e00-\u9fa5])/g, '。');
    result = result.replace(/;(?=[\u4e00-\u9fa5])/g, '；');
    result = result.replace(/:(?=[\u4e00-\u9fa5])/g, '：');
    result = result.replace(/\?(?=[\u4e00-\u9fa5])/g, '？');
    result = result.replace(/!(?=[\u4e00-\u9fa5])/g, '！');

    // 修复引号混用
    result = result.replace(/"/g, '"');
    result = result.replace(/"/g, '"');
    result = result.replace(/'/g, "'");
    result = result.replace(/'/g, "'");

    return result;
  }

  private expandContent(content: string): string {
    // 简单扩写：在每个段落添加过渡句
    const paragraphs = content.split(/\n\n+/);
    const expanded = paragraphs.map((p, i) => {
      if (i === 0) return p;
      return `进一步来说，${p}`;
    });
    return expanded.join('\n\n');
  }

  private condenseContent(content: string): string {
    // 简单缩写：去除冗余修饰词
    let result = content;
    const redundantPatterns = [
      /事实上/g, /实际上/g, /总而言之/g, /毫无疑问地/g,
      /非常非常/g, /极其极其/g,
    ];
    for (const pattern of redundantPatterns) {
      result = result.replace(pattern, '');
    }
    // 去除重复段落
    const paragraphs = result.split(/\n\n+/);
    return [...new Set(paragraphs)].join('\n\n');
  }

  private formalizeContent(content: string): string {
    let result = content;
    // 口语化 → 书面化替换
    const replacements: Record<string, string> = {
      '咱们': '我们',
      '咋': '如何',
      '啥': '什么',
      '搞': '执行',
      '弄': '处理',
      '吧': '',
      '哈': '',
      '哟': '',
      '嘛': '',
    };
    for (const [casual, formal] of Object.entries(replacements)) {
      result = result.replace(new RegExp(casual, 'g'), formal);
    }
    return result;
  }

  private casualizeContent(content: string): string {
    let result = content;
    // 书面 → 口语化（轻微）
    const replacements: Record<string, string> = {
      '执行': '做',
      '处理': '搞定',
      '然而': '但是',
      '因此': '所以',
      '此外': '还有',
    };
    for (const [formal, casual] of Object.entries(replacements)) {
      result = result.replace(new RegExp(formal, 'g'), casual);
    }
    return result;
  }
}

// ==================== 翻译工具 ====================

export class TranslateTool implements Tool {
  name = 'translate';
  description = '文本翻译，支持中英日韩等多语言互译';
  version = '1.0.0';
  category = 'content';
  tags = ['翻译', '多语言'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: '要翻译的内容',
      },
      sourceLanguage: {
        type: 'string',
        description: '源语言：zh-CN（中文）、en（英文）、ja（日文）、ko（韩文）、auto（自动检测）',
        enum: ['zh-CN', 'en', 'ja', 'ko', 'auto'],
        default: 'auto',
      },
      targetLanguage: {
        type: 'string',
        description: '目标语言：zh-CN（中文）、en（英文）、ja（日文）、ko（韩文）',
        enum: ['zh-CN', 'en', 'ja', 'ko'],
      },
      preserveFormat: {
        type: 'boolean',
        description: '是否保留原文格式（Markdown 等）',
        default: true,
      },
      glossary: {
        type: 'object',
        description: '术语表（特定词汇的翻译对照）',
      },
    },
    required: ['content', 'targetLanguage'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { content, sourceLanguage, targetLanguage, preserveFormat, glossary } = params;

      // 语言检测
      const detectedLanguage = sourceLanguage === 'auto'
        ? this.detectLanguage(content)
        : sourceLanguage;

      // 简单翻译映射（实际需对接翻译 API）
      const translatedContent = this.simpleTranslate(content, detectedLanguage, targetLanguage, glossary);

      const result = {
        sourceLanguage: detectedLanguage,
        targetLanguage,
        originalContent: content,
        translatedContent,
        originalLength: content.length,
        translatedLength: translatedContent.length,
        preserveFormat: preserveFormat || true,
        glossaryApplied: glossary ? Object.keys(glossary).length : 0,
        translatedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'translate',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'translate',
        },
      };
    }
  }

  private detectLanguage(content: string): string {
    // 简单语言检测
    const chineseChars = (content.match(/[\u4e00-\u9fa5]/g) || []).length;
    const totalChars = content.length;
    const ratio = chineseChars / (totalChars || 1);

    if (ratio > 0.3) return 'zh-CN';
    return 'en';
  }

  private simpleTranslate(content: string, source: string, target: string, glossary?: Record<string, string>): string {
    let result = content;

    // 应用术语表
    if (glossary) {
      for (const [sourceTerm, targetTerm] of Object.entries(glossary)) {
        result = result.replace(new RegExp(sourceTerm, 'gi'), targetTerm);
      }
    }

    // 中 → 英 基础替换（实际需翻译 API）
    if (source === 'zh-CN' && target === 'en') {
      const basicMap: Record<string, string> = {
        '你好': 'Hello',
        '谢谢': 'Thank you',
        '分析': 'analysis',
        '报告': 'report',
        '数据': 'data',
        '系统': 'system',
        '功能': 'feature',
        '设计': 'design',
        '开发': 'development',
        '测试': 'testing',
        '部署': 'deployment',
      };
      for (const [zh, en] of Object.entries(basicMap)) {
        result = result.replace(new RegExp(zh, 'g'), en);
      }
    }

    // 英 → 中 基础替换
    if (source === 'en' && target === 'zh-CN') {
      const basicMap: Record<string, string> = {
        'Hello': '你好',
        'Thank you': '谢谢',
        'analysis': '分析',
        'report': '报告',
        'data': '数据',
        'system': '系统',
        'feature': '功能',
        'design': '设计',
        'development': '开发',
        'testing': '测试',
        'deployment': '部署',
      };
      for (const [en, zh] of Object.entries(basicMap)) {
        result = result.replace(new RegExp(en, 'gi'), zh);
      }
    }

    return result;
  }
}

// ==================== 摘要工具 ====================

export class SummarizeTool implements Tool {
  name = 'summarize';
  description = '文本摘要提取，支持不同长度和风格的摘要';
  version = '1.0.0';
  category = 'content';
  tags = ['摘要', '总结', '概括'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: '要提取摘要的原文',
      },
      maxLength: {
        type: 'number',
        description: '摘要最大字数，默认 200',
        default: 200,
        maximum: 1000,
      },
      style: {
        type: 'string',
        description: '摘要风格：brief（简短）、detailed（详细）、bullet（要点列表）、executive（执行摘要）',
        enum: ['brief', 'detailed', 'bullet', 'executive'],
        default: 'brief',
      },
      focus: {
        type: 'string',
        description: '关注重点：all（全面）、key_points（关键点）、conclusions（结论）、actions（行动项）',
        enum: ['all', 'key_points', 'conclusions', 'actions'],
        default: 'all',
      },
      language: {
        type: 'string',
        description: '输出语言',
        default: 'zh-CN',
      },
    },
    required: ['content'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { content, maxLength, style, focus, language } = params;

      // 提取摘要
      const summary = this.extractSummary(content, maxLength || 200, style || 'brief', focus || 'all');

      const result = {
        originalLength: content.length,
        summaryLength: summary.length,
        compressionRatio: (summary.length / (content.length || 1)).toFixed(2),
        summary,
        style: style || 'brief',
        focus: focus || 'all',
        language: language || 'zh-CN',
        processedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'summarize',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'summarize',
        },
      };
    }
  }

  private extractSummary(content: string, maxLength: number, style: string, focus: string): string {
    // 基于规则的摘要提取

    // 提取关键句子
    const sentences = content
      .split(/[。！？\n]/)
      .filter(s => s.trim().length > 10)
      .map(s => s.trim());

    // 按重要性评分
    const scoredSentences = sentences.map(sentence => {
      let score = 0;

      // 位置权重（开头和结尾的句子更重要）
      const position = sentences.indexOf(sentence);
      if (position === 0) score += 3;
      if (position === sentences.length - 1) score += 2;

      // 长度适中
      if (sentence.length > 20 && sentence.length < 100) score += 1;

      // 包含关键指示词
      const keyIndicators = ['因此', '结论', '建议', '关键', '重要', '核心', '主要', '总之', '综上', '结果表明', 'therefore', 'conclusion', 'key', 'important', 'main', 'result'];
      for (const indicator of keyIndicators) {
        if (sentence.toLowerCase().includes(indicator.toLowerCase())) {
          score += 2;
        }
      }

      // 包含数据/数字
      if (/\d+/.test(sentence)) score += 1;

      return { sentence, score };
    });

    // 排序并选择
    scoredSentences.sort((a, b) => b.score - a.score);

    let summary: string;
    switch (style) {
      case 'brief':
        const topSentences = scoredSentences.slice(0, 3);
        summary = topSentences.map(s => s.sentence).join('。');
        break;

      case 'bullet':
        const bulletItems = scoredSentences.slice(0, 5);
        summary = bulletItems.map(s => `- ${s.sentence}`).join('\n');
        break;

      case 'detailed':
        const detailedItems = scoredSentences.slice(0, 5);
        summary = detailedItems.map(s => s.sentence).join('。');
        break;

      case 'executive':
        const executiveItems = scoredSentences.slice(0, 4);
        summary = `## 执行摘要\n\n${executiveItems.map((s, i) => `${i + 1}. ${s.sentence}`).join('\n')}`;
        break;

      default:
        summary = scoredSentences.slice(0, 3).map(s => s.sentence).join('。');
    }

    // 截断到最大长度
    if (summary.length > maxLength) {
      summary = summary.substring(0, maxLength) + '...';
    }

    return summary;
  }
}

// ==================== 格式转换工具 ====================

export class FormatConvertTool implements Tool {
  name = 'format_convert';
  description = '内容格式转换，支持 Markdown→HTML、HTML→Markdown、Text→JSON、JSON→Text 等';
  version = '1.0.0';
  category = 'content';
  tags = ['格式', '转换', 'Markdown', 'HTML'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: '要转换的内容',
      },
      sourceFormat: {
        type: 'string',
        description: '源格式：markdown、html、json、text、csv、yaml',
        enum: ['markdown', 'html', 'json', 'text', 'csv', 'yaml'],
      },
      targetFormat: {
        type: 'string',
        description: '目标格式：markdown、html、json、text、csv、yaml',
        enum: ['markdown', 'html', 'json', 'text', 'csv', 'yaml'],
      },
    },
    required: ['content', 'sourceFormat', 'targetFormat'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { content, sourceFormat, targetFormat } = params;

      if (sourceFormat === targetFormat) {
        return {
          success: true,
          data: {
            sourceFormat,
            targetFormat,
            result: content,
            converted: false,
            message: '源格式和目标格式相同，无需转换',
          },
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'format_convert',
          },
        };
      }

      // 执行转换
      const result = this.convertFormat(content, sourceFormat, targetFormat);

      return {
        success: true,
        data: {
          sourceFormat,
          targetFormat,
          originalContent: content,
          result,
          originalLength: content.length,
          resultLength: result.length,
          converted: true,
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'format_convert',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'format_convert',
        },
      };
    }
  }

  private convertFormat(content: string, source: string, target: string): string {
    // Markdown → HTML
    if (source === 'markdown' && target === 'html') {
      return this.markdownToHtml(content);
    }

    // HTML → Markdown
    if (source === 'html' && target === 'markdown') {
      return this.htmlToMarkdown(content);
    }

    // JSON → Text
    if (source === 'json' && target === 'text') {
      try {
        const json = JSON.parse(content);
        return this.jsonToText(json);
      } catch {
        return content;
      }
    }

    // Text → JSON
    if (source === 'text' && target === 'json') {
      return this.textToJson(content);
    }

    // JSON → CSV
    if (source === 'json' && target === 'csv') {
      try {
        const json = JSON.parse(content);
        return this.jsonToCsv(json);
      } catch {
        return content;
      }
    }

    // CSV → JSON
    if (source === 'csv' && target === 'json') {
      return this.csvToJson(content);
    }

    // 通用 fallback
    return content;
  }

  private markdownToHtml(md: string): string {
    let html = md;

    // Headers
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

    // Bold and italic
    html = html.replace(/\*\*\*(.+)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+)\*/g, '<em>$1</em>');

    // Links
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

    // Lists
    html = html.replace(/^- (.+)$/gm, '<li>$1</li>');

    // Paragraphs
    html = html.replace(/\n\n/g, '</p><p>');
    html = `<p>${html}</p>`;

    return html;
  }

  private htmlToMarkdown(html: string): string {
    let md = html;

    // Headers
    md = md.replace(/<h1>(.+?)<\/h1>/g, '# $1');
    md = md.replace(/<h2>(.+?)<\/h2>/g, '## $1');
    md = md.replace(/<h3>(.+?)<\/h3>/g, '### $1');

    // Bold and italic
    md = md.replace(/<strong><em>(.+?)<\/em><\/strong>/g, '***$1***');
    md = md.replace(/<strong>(.+?)<\/strong>/g, '**$1**');
    md = md.replace(/<em>(.+?)<\/em>/g, '*$1*');

    // Links
    md = md.replace(/<a href="([^"]+)">(.+?)<\/a>/g, '[$2]($1)');

    // Lists
    md = md.replace(/<li>(.+?)<\/li>/g, '- $1');

    // Paragraphs
    md = md.replace(/<\/p><p>/g, '\n\n');
    md = md.replace(/<\/?p>/g, '');

    return md;
  }

  private jsonToText(json: unknown): string {
    if (typeof json === 'string') return json;
    if (Array.isArray(json)) {
      return json.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join('\n');
    }
    if (typeof json === 'object') {
      return Object.entries(json as Record<string, unknown>)
        .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
        .join('\n');
    }
    return String(json);
  }

  private textToJson(text: string): string {
    const lines = text.split('\n').filter(l => l.trim());
    const result: Record<string, string> = {};

    for (const line of lines) {
      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        const key = line.substring(0, colonIndex).trim();
        const value = line.substring(colonIndex + 1).trim();
        result[key] = value;
      }
    }

    return JSON.stringify(result, null, 2);
  }

  private jsonToCsv(json: unknown): string {
    if (!Array.isArray(json) || json.length === 0) return '';

    const headers = Object.keys(json[0] as Record<string, unknown>);
    const lines = [headers.join(',')];

    for (const item of json) {
      const values = headers.map(h => {
        const value = String((item as Record<string, unknown>)[h] ?? '');
        if (value.includes(',') || value.includes('"')) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      });
      lines.push(values.join(','));
    }

    return lines.join('\n');
  }

  private csvToJson(csv: string): string {
    const lines = csv.split('\n').filter(l => l.trim());
    if (lines.length < 2) return '[]';

    const headers = lines[0].split(',').map(h => h.trim());
    const items: Record<string, string>[] = [];

    for (const line of lines.slice(1)) {
      const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      const item: Record<string, string> = {};
      headers.forEach((h, i) => {
        item[h] = values[i] || '';
      });
      items.push(item);
    }

    return JSON.stringify(items, null, 2);
  }
}

// ==================== 关键词提取工具 ====================

export class KeywordExtractTool implements Tool {
  name = 'keyword_extract';
  description = '从文本中提取关键词，支持基于频率和 TF-IDF 算法';
  version = '1.0.0';
  category = 'content';
  tags = ['关键词', '提取', '分析'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        description: '要提取关键词的文本',
      },
      maxKeywords: {
        type: 'number',
        description: '最大关键词数量，默认 10',
        default: 10,
        maximum: 50,
      },
      algorithm: {
        type: 'string',
        description: '提取算法：frequency（频率）、tfidf（TF-IDF）、hybrid（混合）',
        enum: ['frequency', 'tfidf', 'hybrid'],
        default: 'hybrid',
      },
      minLength: {
        type: 'number',
        description: '关键词最小长度（字符），默认 2',
        default: 2,
      },
      language: {
        type: 'string',
        description: '文本语言：zh-CN、en、auto',
        enum: ['zh-CN', 'en', 'auto'],
        default: 'auto',
      },
    },
    required: ['content'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { content, maxKeywords, algorithm, minLength, language } = params;

      const detectedLanguage = language === 'auto' ? this.detectLanguage(content) : language;
      const keywords = this.extractKeywords(
        content,
        maxKeywords || 10,
        algorithm || 'hybrid',
        minLength || 2,
        detectedLanguage
      );

      const result = {
        keywords,
        totalKeywords: keywords.length,
        algorithm: algorithm || 'hybrid',
        language: detectedLanguage,
        contentLength: content.length,
        processedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'keyword_extract',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'keyword_extract',
        },
      };
    }
  }

  private detectLanguage(content: string): string {
    const chineseChars = (content.match(/[\u4e00-\u9fa5]/g) || []).length;
    return chineseChars / (content.length || 1) > 0.3 ? 'zh-CN' : 'en';
  }

  private extractKeywords(
    content: string,
    maxKeywords: number,
    algorithm: string,
    minLength: number,
    language: string
  ): Array<{ keyword: string; score: number; count: number }> {
    // 中文关键词提取
    if (language === 'zh-CN') {
      return this.extractChineseKeywords(content, maxKeywords, algorithm, minLength);
    }

    // 英文关键词提取
    return this.extractEnglishKeywords(content, maxKeywords, algorithm, minLength);
  }

  private extractChineseKeywords(
    content: string,
    maxKeywords: number,
    algorithm: string,
    minLength: number
  ): Array<{ keyword: string; score: number; count: number }> {
    // 基于频率的中文关键词提取
    // 简单分词：提取连续的中文字符段
    const segments = content.match(/[\u4e00-\u9fa5]{2,}/g) || [];
    const stopWords = ['的', '了', '在', '是', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这'];

    // 计算频率
    const frequency: Record<string, number> = {};
    for (const segment of segments) {
      if (segment.length >= minLength && !stopWords.includes(segment)) {
        frequency[segment] = (frequency[segment] || 0) + 1;
      }
    }

    // 2-gram 和 3-gram
    const text = content.replace(/[^\u4e00-\u9fa5]/g, '');
    for (let i = 0; i < text.length - 1; i++) {
      const gram2 = text.substring(i, i + 2);
      if (!stopWords.some(sw => gram2.includes(sw))) {
        frequency[gram2] = (frequency[gram2] || 0) + 1;
      }
    }
    for (let i = 0; i < text.length - 2; i++) {
      const gram3 = text.substring(i, i + 3);
      if (!stopWords.some(sw => gram3.includes(sw))) {
        frequency[gram3] = (frequency[gram3] || 0) + 1;
      }
    }

    // 按频率排序
    const sorted = Object.entries(frequency)
      .filter(([keyword]) => keyword.length >= minLength)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxKeywords * 2) // 多取一些用于过滤
      .map(([keyword, count]) => ({
        keyword,
        score: count * (keyword.length > 2 ? 1.5 : 1), // 长关键词加权
        count,
      }));

    // 去除子串（如果 "数据分析" 和 "数据" 同时出现，保留更长的）
    const filtered = sorted.filter(item => {
      return !sorted.some(other =>
        other.keyword !== item.keyword &&
        other.keyword.includes(item.keyword) &&
        other.score > item.score
      );
    });

    return filtered.slice(0, maxKeywords);
  }

  private extractEnglishKeywords(
    content: string,
    maxKeywords: number,
    algorithm: string,
    minLength: number
  ): Array<{ keyword: string; score: number; count: number }> {
    // 英文关键词提取
    const stopWords = ['the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'shall', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as', 'into', 'through', 'during', 'before', 'after', 'above', 'below', 'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just', 'because', 'but', 'and', 'or', 'if', 'while', 'although', 'this', 'that', 'these', 'those', 'it', 'its', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'they', 'them', 'their'];

    const words = content
      .toLowerCase()
      .replace(/[^a-z\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length >= minLength && !stopWords.includes(w));

    const frequency: Record<string, number> = {};
    for (const word of words) {
      frequency[word] = (frequency[word] || 0) + 1;
    }

    // TF-IDF 评分简化版
    const totalWords = words.length;
    const uniqueWords = Object.keys(frequency).length;

    return Object.entries(frequency)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxKeywords)
      .map(([keyword, count]) => ({
        keyword,
        score: (count / totalWords) * Math.log(uniqueWords / count + 1), // 简化 TF-IDF
        count,
      }));
  }
}

// ==================== 工具集合导出 ====================

export const contentTools: Tool[] = [
  new WritingPolishTool(),
  new TranslateTool(),
  new SummarizeTool(),
  new FormatConvertTool(),
  new KeywordExtractTool(),
];

export default contentTools;
