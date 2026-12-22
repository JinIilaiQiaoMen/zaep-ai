/**
 * Prompt 模板管理器
 *
 * 提供统一的 Prompt 模板管理：
 *  - 模板版本管理
 *  - 变量插值
 *  - 多语言支持
 *  - A/B 测试支持
 */

export interface PromptTemplate {
  id: string;
  name: string;
  description?: string;
  version: string;
  content: string;
  variables?: string[];
  category?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  isActive: boolean;
}

export interface RenderOptions {
  variables?: Record<string, any>;
  fallbackValue?: string;
  stripEmpty?: boolean;
}

export interface TemplateVersion {
  version: string;
  content: string;
  createdAt: string;
}

export class PromptTemplateManager {
  private templates: Map<string, PromptTemplate> = new Map();
  private versions: Map<string, TemplateVersion[]> = new Map();
  private abTests: Map<string, {
    templates: string[];
    weights: number[];
  }> = new Map();

  constructor() {
    this.registerDefaultTemplates();
  }

  register(template: Omit<PromptTemplate, "createdAt" | "updatedAt" | "isActive"> & {
    isActive?: boolean;
  }): void {
    const now = new Date().toISOString();
    const fullTemplate: PromptTemplate = {
      ...template,
      createdAt: now,
      updatedAt: now,
      isActive: template.isActive ?? true,
    };

    if (this.templates.has(template.id)) {
      const existing = this.templates.get(template.id)!;
      const versionList = this.versions.get(template.id) || [];
      versionList.unshift({
        version: existing.version,
        content: existing.content,
        createdAt: existing.updatedAt,
      });
      this.versions.set(template.id, versionList);
      fullTemplate.createdAt = existing.createdAt;
    }

    this.templates.set(template.id, fullTemplate);
  }

  get(id: string): PromptTemplate | undefined {
    return this.templates.get(id);
  }

  getAll(category?: string): PromptTemplate[] {
    let templates = Array.from(this.templates.values());
    if (category) {
      templates = templates.filter((t) => t.category === category);
    }
    return templates.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getVersions(id: string): TemplateVersion[] {
    return this.versions.get(id) || [];
  }

  render(id: string, options?: RenderOptions): string {
    const template = this.templates.get(id);
    if (!template) {
      console.warn(`[PromptManager] Template not found: ${id}`);
      return options?.fallbackValue || "";
    }

    return this.renderContent(template.content, options);
  }

  renderContent(content: string, options?: RenderOptions): string {
    let result = content;
    const variables = options?.variables || {};

    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "g");
      const stringValue = this.valueToString(value);
      result = result.replace(regex, stringValue);
    }

    if (options?.stripEmpty) {
      result = result.replace(/\{\{\s*\w+\s*\}\}/g, "");
    }

    return result;
  }

  private valueToString(value: any): string {
    if (value === null || value === undefined) {
      return "";
    }
    if (typeof value === "object") {
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  }

  setActive(id: string, isActive: boolean): boolean {
    const template = this.templates.get(id);
    if (!template) return false;
    template.isActive = isActive;
    template.updatedAt = new Date().toISOString();
    return true;
  }

  delete(id: string): boolean {
    return this.templates.delete(id);
  }

  rollback(id: string, version: string): boolean {
    const versions = this.versions.get(id);
    if (!versions) return false;

    const targetVersion = versions.find((v) => v.version === version);
    if (!targetVersion) return false;

    const template = this.templates.get(id);
    if (!template) return false;

    template.content = targetVersion.content;
    template.updatedAt = new Date().toISOString();

    return true;
  }

  setupABTest(testId: string, templateIds: string[], weights?: number[]): void {
    const w = weights || new Array(templateIds.length).fill(1 / templateIds.length);
    this.abTests.set(testId, { templates: templateIds, weights: w });
  }

  getABTemplate(testId: string): string | null {
    const test = this.abTests.get(testId);
    if (!test || test.templates.length === 0) return null;

    const random = Math.random();
    let cumulative = 0;

    for (let i = 0; i < test.templates.length; i++) {
      cumulative += test.weights[i];
      if (random < cumulative) {
        return test.templates[i];
      }
    }

    return test.templates[test.templates.length - 1];
  }

  private registerDefaultTemplates(): void {
    this.register({
      id: "system.base",
      name: "基础系统提示",
      description: "通用的系统提示词模板",
      version: "1.0.0",
      category: "system",
      content: `你是 {{name}}，是公司的{{role}}。
{{#if department}}部门：{{department}}。
{{/if}}
{{#if description}}职责：{{description}}
{{/if}}

请始终以专业、准确、高效的方式回答问题。`,
      variables: ["name", "role", "department", "description"],
    });

    this.register({
      id: "rag.base",
      name: "RAG 检索增强",
      description: "知识库检索后的提示模板",
      version: "1.0.0",
      category: "rag",
      content: `
【知识库检索结果】
以下是从公司知识库中检索到的相关内容，请优先参考这些信息回答问题：

{{context}}

请基于以上知识库内容回答用户问题。如果知识库内容足以回答问题，直接基于知识库回答。如果知识库内容不足以回答问题，再考虑使用其他方式补充。
`,
      variables: ["context"],
    });

    this.register({
      id: "summarize.conversation",
      name: "对话摘要",
      version: "1.0.0",
      category: "summary",
      content: `
请将以下对话总结为一段简洁的摘要，保留关键信息：

对话内容：
{{conversation}}

摘要要求：
1. 不超过 {{maxLength}} 字
2. 保留主要话题和结论
3. 按时间顺序组织
4. 使用简洁的语言
`,
      variables: ["conversation", "maxLength"],
    });

    this.register({
      id: "agent.planner",
      name: "规划 Agent 提示",
      version: "1.0.0",
      category: "agent",
      content: `
你是一个规划专家。请将用户的任务分解为可执行的子任务。

任务：{{task}}

要求：
1. 分解为 3-7 个子任务
2. 每个子任务有明确的目标
3. 标注子任务之间的依赖关系
4. 估计每个子任务的大致耗时

请以 JSON 格式输出。
`,
      variables: ["task"],
    });
  }
}

let globalPromptManager: PromptTemplateManager | null = null;

export function getPromptManager(): PromptTemplateManager {
  if (!globalPromptManager) {
    globalPromptManager = new PromptTemplateManager();
  }
  return globalPromptManager;
}

export default PromptTemplateManager;
