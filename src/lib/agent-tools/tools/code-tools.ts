/**
 * 代码工具集
 *
 * 提供代码生成、执行、审查、解释等开发场景工具
 */

import { Tool, ToolParameters, ToolResult } from '../types';

// ==================== 代码生成工具 ====================

export class CodeGenerateTool implements Tool {
  name = 'code_generate';
  description = '根据需求描述生成代码，支持多种语言和框架';
  version = '1.0.0';
  category = 'code';
  tags = ['代码', '生成', '开发'];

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
      language: {
        type: 'string',
        description: '编程语言：typescript, javascript, python, go, java, sql, html, css, rust',
        enum: ['typescript', 'javascript', 'python', 'go', 'java', 'sql', 'html', 'css', 'rust'],
      },
      requirement: {
        type: 'string',
        description: '需求描述：要实现什么功能',
      },
      context: {
        type: 'string',
        description: '上下文信息：现有代码、约束条件、技术栈',
      },
      style: {
        type: 'string',
        description: '代码风格：clean（简洁）、detailed（详细）、performance（性能优先）',
        enum: ['clean', 'detailed', 'performance'],
        default: 'clean',
      },
      includeTests: {
        type: 'boolean',
        description: '是否包含测试代码',
        default: false,
      },
    },
    required: ['language', 'requirement'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { language, requirement, context, style, includeTests } = params;

      // 生成代码模板（实际环境会调用 LLM）
      const codeTemplate = this.generateCodeTemplate(language, requirement, style);

      const result = {
        language,
        requirement,
        code: codeTemplate.code,
        explanation: codeTemplate.explanation,
        dependencies: codeTemplate.dependencies,
        style: style || 'clean',
        includeTests: includeTests || false,
        testCode: includeTests ? codeTemplate.testCode : null,
        generatedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_generate',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_generate',
        },
      };
    }
  }

  private generateCodeTemplate(language: string, requirement: string, style: string): {
    code: string;
    explanation: string;
    dependencies: string[];
    testCode: string;
  } {
    // 生成基础模板
    const templates: Record<string, { code: string; testCode: string; deps: string[] }> = {
      typescript: {
        code: `/**
 * ${requirement}
 */
export function ${this.extractFunctionName(requirement)}(input: any): any {
  // 实现逻辑
  return result;
}`,
        testCode: `import { ${this.extractFunctionName(requirement)} } from './module';

describe('${this.extractFunctionName(requirement)}', () => {
  it('should work correctly', () => {
    expect(${this.extractFunctionName(requirement)}(input)).toBe(expected);
  });
});`,
        deps: [],
      },
      python: {
        code: `"""
${requirement}
"""

def ${this.extractFunctionName(requirement)}(input):
    """${requirement}"""
    # 实现逻辑
    return result`,
        testCode: `import pytest
from module import ${this.extractFunctionName(requirement)}

def test_${this.extractFunctionName(requirement)}():
    assert ${this.extractFunctionName(requirement)}(input) == expected`,
        deps: [],
      },
      go: {
        code: `// ${requirement}
package main

func ${this.extractFunctionName(requirement)}(input interface{}) interface{} {
    // 实现逻辑
    return result
}`,
        testCode: `package main

import "testing"

func Test${this.capitalizeFirst(this.extractFunctionName(requirement))}(t *testing.T) {
    result := ${this.extractFunctionName(requirement)}(input)
    if result != expected {
        t.Errorf("expected %v, got %v", expected, result)
    }
}`,
        deps: [],
      },
    };

    const template = templates[language] || templates.typescript;
    return {
      code: template.code,
      explanation: `生成了 ${language} 语言的代码模板，实现 "${requirement}" 功能`,
      dependencies: template.deps,
      testCode: template.testCode,
    };
  }

  private extractFunctionName(requirement: string): string {
    const words = requirement.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2);
    if (words.length >= 2) {
      return words[0] + '_' + words.slice(1).join('_');
    }
    return words[0] || 'implementation';
  }

  private capitalizeFirst(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
}

// ==================== 代码执行工具 ====================

export class CodeExecuteTool implements Tool {
  name = 'code_execute';
  description = '安全执行简单代码片段（限制安全），支持 JavaScript/Python 计算';
  version = '1.0.0';
  category = 'code';
  tags = ['代码', '执行', '计算'];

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
      language: {
        type: 'string',
        description: '执行语言：javascript, python',
        enum: ['javascript', 'python'],
        default: 'javascript',
      },
      code: {
        type: 'string',
        description: '要执行的代码片段',
      },
      timeout: {
        type: 'number',
        description: '执行超时时间（毫秒），默认 5000',
        default: 5000,
        maximum: 30000,
      },
    },
    required: ['code'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { language, code, timeout } = params;

      // 安全检查
      const safetyCheck = this.checkSafety(code);
      if (!safetyCheck.safe) {
        return {
          success: false,
          error: `代码安全检查失败: ${safetyCheck.reasons.join('; ')}`,
          errorType: 'execution_error',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'code_execute',
          },
        };
      }

      // JavaScript 安全执行
      if (language === 'javascript' || !language) {
        const result = this.safeExecuteJS(code);
        return {
          success: true,
          data: {
            language: 'javascript',
            code,
            result,
            stdout: String(result),
            executedAt: new Date().toISOString(),
          },
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'code_execute',
          },
        };
      }

      // Python 等其他语言需要外部执行环境
      return {
        success: false,
        error: `暂不支持 ${language} 语言的安全执行`,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_execute',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_execute',
        },
      };
    }
  }

  private checkSafety(code: string): { safe: boolean; reasons: string[] } {
    const dangerousPatterns = [
      { pattern: /require\s*\(/, reason: '不允许使用 require()' },
      { pattern: /import\s+/, reason: '不允许使用 import 语句' },
      { pattern: /process\./, reason: '不允许访问 process 对象' },
      { pattern: /fs\./, reason: '不允许文件系统操作' },
      { pattern: /child_process/, reason: '不允许子进程操作' },
      { pattern: /net\./, reason: '不允许网络操作' },
      { pattern: /http\./, reason: '不允许 HTTP 操作' },
      { pattern: /eval\s*\(/, reason: '不允许嵌套 eval()' },
      { pattern: /Function\s*\(/, reason: '不允许动态函数创建' },
      { pattern: /setTimeout|setInterval/, reason: '不允许定时器操作' },
      { pattern: /fetch\s*\(/, reason: '不允许网络请求' },
    ];

    const reasons: string[] = [];
    for (const { pattern, reason } of dangerousPatterns) {
      if (pattern.test(code)) {
        reasons.push(reason);
      }
    }

    return { safe: reasons.length === 0, reasons };
  }

  private safeExecuteJS(code: string): unknown {
    // 在受限环境中执行
    const allowedGlobals: Record<string, unknown> = {
      Math,
      JSON,
      Date,
      Array,
      Object,
      String,
      Number,
      Boolean,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      encodeURIComponent,
      decodeURIComponent,
      encodeURI,
      decodeURI,
      undefined: undefined,
      null: null,
      true: true,
      false: false,
      NaN: NaN,
      Infinity: Infinity,
    };

    try {
      // 使用 Function 构造函数在受限环境中执行
      const globalNames = Object.keys(allowedGlobals);
      const globalValues = Object.values(allowedGlobals);
      const fn = new Function(...globalNames, `"use strict"; return (${code});`);
      return fn(...globalValues);
    } catch (error) {
      throw new Error(`执行错误: ${(error as Error).message}`);
    }
  }
}

// ==================== 代码审查工具 ====================

export class CodeReviewTool implements Tool {
  name = 'code_review';
  description = '代码审查，基于规则和最佳实践检查代码质量、安全和性能问题';
  version = '1.0.0';
  category = 'code';
  tags = ['代码', '审查', '质量'];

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
      code: {
        type: 'string',
        description: '要审查的代码',
      },
      language: {
        type: 'string',
        description: '代码语言',
      },
      focus: {
        type: 'string',
        description: '审查重点：quality（质量）、security（安全）、performance（性能）、all（全部）',
        enum: ['quality', 'security', 'performance', 'all'],
        default: 'all',
      },
      severityLevel: {
        type: 'string',
        description: '最低严重级别：critical、major、minor、info',
        enum: ['critical', 'major', 'minor', 'info'],
        default: 'minor',
      },
    },
    required: ['code'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { code, language, focus, severityLevel } = params;

      // 基于规则的代码审查
      const issues = this.ruleBasedReview(code, language || 'typescript', focus || 'all');

      // 过滤严重级别
      const severityOrder = ['critical', 'major', 'minor', 'info'];
      const minSeverity = severityOrder.indexOf(severityLevel || 'minor');
      const filteredIssues = issues.filter(i => severityOrder.indexOf(i.severity) >= minSeverity);

      const result = {
        language: language || 'typescript',
        codeLength: code.length,
        totalIssues: filteredIssues.length,
        issues: filteredIssues,
        summary: this.generateSummary(filteredIssues),
        score: this.calculateScore(filteredIssues),
        reviewedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_review',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_review',
        },
      };
    }
  }

  private ruleBasedReview(code: string, language: string, focus: string): Array<{
    type: string;
    severity: string;
    message: string;
    line?: number;
    suggestion?: string;
  }> {
    const issues: Array<{
      type: string;
      severity: string;
      message: string;
      line?: number;
      suggestion?: string;
    }> = [];

    // 安全问题检测
    if (focus === 'security' || focus === 'all') {
      const securityRules = [
        { pattern: /eval\s*\(/, message: '使用了 eval()，存在代码注入风险', severity: 'critical', suggestion: '避免使用 eval，使用安全替代方案' },
        { pattern: /innerHTML\s*=/, message: '直接设置 innerHTML，存在 XSS 风险', severity: 'major', suggestion: '使用 textContent 或 DOMPurify 清理' },
        { pattern: /document\.write/, message: '使用了 document.write()，存在安全风险', severity: 'major', suggestion: '使用 DOM API 替代' },
        { pattern: /password|secret|token|api_key|apikey/i, message: '可能存在硬编码的敏感信息', severity: 'major', suggestion: '使用环境变量存储敏感信息' },
        { pattern: /http:\/\/(?!localhost)/, message: '使用了非 HTTPS URL', severity: 'minor', suggestion: '使用 HTTPS 协议' },
      ];

      for (const rule of securityRules) {
        if (rule.pattern.test(code)) {
          const lineNum = code.split('\n').findIndex(line => rule.pattern.test(line)) + 1;
          issues.push({ type: 'security', ...rule, line: lineNum > 0 ? lineNum : undefined });
        }
      }
    }

    // 质量问题检测
    if (focus === 'quality' || focus === 'all') {
      const qualityRules = [
        { pattern: /console\.log/, message: '包含 console.log，可能遗留调试代码', severity: 'info', suggestion: '移除调试日志或使用专门的日志工具' },
        { pattern: /var\s/, message: '使用了 var，建议使用 let/const', severity: 'minor', suggestion: '使用 const 或 let 替代 var' },
        { pattern: /==(?!=)/, message: '使用了 == 而非 ===，可能导致类型混淆', severity: 'minor', suggestion: '使用严格等于 ===' },
        { pattern: /\.then\s*\(/, message: '使用了 .then() 链式调用，建议使用 async/await', severity: 'info', suggestion: '使用 async/await 提升可读性' },
      ];

      for (const rule of qualityRules) {
        if (rule.pattern.test(code)) {
          const lineNum = code.split('\n').findIndex(line => rule.pattern.test(line)) + 1;
          issues.push({ type: 'quality', ...rule, line: lineNum > 0 ? lineNum : undefined });
        }
      }
    }

    // 性能问题检测
    if (focus === 'performance' || focus === 'all') {
      const perfRules = [
        { pattern: /for\s*\([^)]*\)\s*\{[^}]*querySelector/g, message: '循环内使用 DOM 查询，性能不佳', severity: 'major', suggestion: '将 DOM 查询移到循环外' },
        { pattern: /JSON\.parse\(JSON\.stringify/, message: '深拷贝使用 JSON 序列化，性能和功能受限', severity: 'minor', suggestion: '使用 structuredClone 或专门的深拷贝函数' },
        { pattern: /\.forEach\s*\(\s*async/, message: 'forEach 中使用 async，无法正确等待', severity: 'major', suggestion: '使用 for...of 或 Promise.all' },
      ];

      for (const rule of perfRules) {
        if (rule.pattern.test(code)) {
          const lineNum = code.split('\n').findIndex(line => rule.pattern.test(line)) + 1;
          issues.push({ type: 'performance', ...rule, line: lineNum > 0 ? lineNum : undefined });
        }
      }
    }

    return issues;
  }

  private generateSummary(issues: Array<{ severity: string; type: string }>): string {
    const critical = issues.filter(i => i.severity === 'critical').length;
    const major = issues.filter(i => i.severity === 'major').length;
    const minor = issues.filter(i => i.severity === 'minor').length;
    const info = issues.filter(i => i.severity === 'info').length;

    return `发现 ${issues.length} 个问题：${critical} 严重、${major} 重要、${minor} 轻微、${info} 信息`;
  }

  private calculateScore(issues: Array<{ severity: string }>): number {
    let score = 100;
    const deductions: Record<string, number> = { critical: 30, major: 15, minor: 5, info: 1 };
    for (const issue of issues) {
      score -= deductions[issue.severity] || 0;
    }
    return Math.max(0, score);
  }
}

// ==================== 代码解释工具 ====================

export class CodeExplainTool implements Tool {
  name = 'code_explain';
  description = '解释代码逻辑和功能，支持多种语言';
  version = '1.0.0';
  category = 'code';
  tags = ['代码', '解释', '理解'];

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
      code: {
        type: 'string',
        description: '要解释的代码',
      },
      language: {
        type: 'string',
        description: '代码语言（可选，自动检测）',
      },
      detailLevel: {
        type: 'string',
        description: '解释详细程度：brief（简要）、normal（正常）、detailed（详细）',
        enum: ['brief', 'normal', 'detailed'],
        default: 'normal',
      },
    },
    required: ['code'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { code, language, detailLevel } = params;

      // 结构分析
      const analysis = this.analyzeCodeStructure(code);

      // 生成解释
      const explanation = this.generateExplanation(code, analysis, detailLevel || 'normal');

      const result = {
        language: language || analysis.detectedLanguage,
        codeLength: code.length,
        structure: analysis,
        explanation,
        keyPoints: this.extractKeyPoints(code),
        complexity: analysis.complexity,
        explainedAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_explain',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'code_explain',
        },
      };
    }
  }

  private analyzeCodeStructure(code: string): {
    detectedLanguage: string;
    functions: string[];
    imports: string[];
    classes: string[];
    complexity: string;
    lineCount: number;
  } {
    const lines = code.split('\n');
    const lineCount = lines.length;

    // 语言检测
    let detectedLanguage = 'unknown';
    if (code.includes('function') || code.includes('const') || code.includes('let') || code.includes('=>')) {
      detectedLanguage = 'javascript/typescript';
    } else if (code.includes('def ') || code.includes('import ') && code.includes('from ')) {
      detectedLanguage = 'python';
    } else if (code.includes('func ') || code.includes('package ')) {
      detectedLanguage = 'go';
    } else if (code.includes('public class') || code.includes('private void')) {
      detectedLanguage = 'java';
    }

    // 提取函数名
    const functionPatterns = [
      /function\s+(\w+)/g,
      /const\s+(\w+)\s*=\s*(?:\([^)]*\)\s*=>|function)/g,
      /def\s+(\w+)/g,
      /func\s+(\w+)/g,
    ];
    const functions: string[] = [];
    for (const pattern of functionPatterns) {
      const matches = [...code.matchAll(pattern)];
      functions.push(...matches.map(m => m[1]));
    }

    // 提取 import
    const imports = [...code.matchAll(/import\s+.*from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
    imports.push(...[...code.matchAll(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1]));

    // 提取 class
    const classes = [...code.matchAll(/class\s+(\w+)/g)].map(m => m[1]);

    // 复杂度评估
    const complexity = lineCount > 100 ? 'high' : lineCount > 30 ? 'medium' : 'low';

    return { detectedLanguage, functions, imports, classes, complexity, lineCount };
  }

  private generateExplanation(code: string, analysis: any, detailLevel: string): string {
    const parts: string[] = [];

    parts.push(`这段代码是 ${analysis.detectedLanguage} 语言编写的，共 ${analysis.lineCount} 行。`);

    if (analysis.functions.length > 0) {
      parts.push(`定义了以下函数/方法：${analysis.functions.join(', ')}`);
    }

    if (analysis.classes.length > 0) {
      parts.push(`定义了以下类：${analysis.classes.join(', ')}`);
    }

    if (analysis.imports.length > 0) {
      parts.push(`依赖了以下模块：${analysis.imports.join(', ')}`);
    }

    parts.push(`代码复杂度：${analysis.complexity}`);

    if (detailLevel === 'detailed') {
      // 逐段分析
      const blocks = code.split(/\n\n+/).filter(b => b.trim().length > 0);
      parts.push('\n详细分析：');
      blocks.forEach((block, i) => {
        const firstLine = block.split('\n')[0].trim();
        parts.push(`${i + 1}. ${firstLine.substring(0, 60)}${firstLine.length > 60 ? '...' : ''}`);
      });
    }

    return parts.join('\n');
  }

  private extractKeyPoints(code: string): string[] {
    const points: string[] = [];

    if (code.includes('async') || code.includes('await') || code.includes('Promise')) {
      points.push('涉及异步操作');
    }
    if (code.includes('try') && code.includes('catch')) {
      points.push('包含错误处理');
    }
    if (code.includes('export')) {
      points.push('导出模块接口');
    }
    if (code.includes('interface') || code.includes('type')) {
      points.push('定义类型接口');
    }
    if (code.includes('return')) {
      points.push('有返回值');
    }

    return points;
  }
}

// ==================== 工具集合导出 ====================

export const codeTools: Tool[] = [
  new CodeGenerateTool(),
  new CodeExecuteTool(),
  new CodeReviewTool(),
  new CodeExplainTool(),
];

export default codeTools;
