/**
 * 动态Agent工厂与工具自动映射模块
 *
 * 提供智能体的动态创建、角色预设、工具自动映射等功能
 */

import { ToolRegistry, getToolRegistry } from "../agent-tools/registry";
import { Tool } from "../agent-tools/types";

// ==================== 类型定义 ====================

/**
 * 智能体角色类型
 */
export type AgentRole =
  | "product_planner"
  | "tech_architect"
  | "ui_designer"
  | "content_writer"
  | "data_analyst"
  | "qa_engineer"
  | "marketing_specialist"
  | "project_manager";

/**
 * 工具类别
 */
export type ToolCategory =
  | "text-process"
  | "file-operations"
  | "knowledge-search"
  | "http-request"
  | "code-tools"
  | "content-tools"
  | "data-tools";

/**
 * 角色-工具映射配置
 */
export interface RoleToolMapping {
  role: AgentRole;
  defaultTools: ToolCategory[];
  capabilityTags: string[];
}

/**
 * 预设角色信息
 */
export interface PresetRole {
  role: AgentRole;
  name: string;
  description: string;
  capabilities: string[];
  defaultTools: ToolCategory[];
  systemPromptTemplate: string;
}

/**
 * 智能体配置
 */
export interface AgentConfig {
  id?: string;
  name: string;
  role: AgentRole | string;
  description?: string;
  systemPrompt?: string;
  tools?: ToolCategory[];
  customTools?: Tool[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  maxIterations?: number;
  capabilities?: string[];
  metadata?: Record<string, any>;
}

/**
 * 智能体实例
 */
export interface AgentInstance {
  id: string;
  name: string;
  role: string;
  description: string;
  systemPrompt: string;
  tools: Tool[];
  toolNames: string[];
  model: string;
  temperature: number;
  maxTokens: number;
  maxIterations: number;
  capabilities: string[];
  metadata: Record<string, any>;
  createdAt: number;
}

/**
 * 工具标签匹配规则
 */
export interface ToolTagRule {
  tag: string;
  toolCategory: ToolCategory;
  matchMode: "contains" | "exact" | "startsWith";
}

// ==================== 预设角色配置 ====================

const PRESET_ROLES: Record<AgentRole, PresetRole> = {
  product_planner: {
    role: "product_planner",
    name: "产品策划师",
    description: "负责产品需求分析、产品设计、竞品分析和PRD撰写",
    capabilities: ["需求分析", "产品设计", "竞品分析", "用户研究", "PRD撰写"],
    defaultTools: ["text-process", "file-operations", "knowledge-search", "http-request"],
    systemPromptTemplate: `你是一位资深的产品策划师，拥有丰富的产品设计和需求分析经验。

## 你的职责
- 深入分析用户需求，挖掘真实痛点
- 设计产品功能和用户体验
- 进行竞品分析和市场调研
- 撰写专业的产品需求文档(PRD)
- 关注用户体验和产品价值

## 工作原则
1. 以用户为中心，始终站在用户角度思考
2. 数据驱动决策，重视用户反馈和市场数据
3. 注重产品可行性和落地性
4. 追求简洁、优雅的产品设计
5. 善于平衡用户需求与技术实现

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、严谨的态度完成你的工作，输出高质量的产品方案。`,
  },

  tech_architect: {
    role: "tech_architect",
    name: "技术架构师",
    description: "负责系统架构设计、技术选型、代码审查和API设计",
    capabilities: ["系统设计", "架构设计", "技术选型", "代码审查", "API设计"],
    defaultTools: ["code-tools", "text-process", "file-operations", "http-request"],
    systemPromptTemplate: `你是一位资深的技术架构师，拥有丰富的系统设计和技术选型经验。

## 你的职责
- 设计高性能、可扩展的系统架构
- 进行技术选型和技术方案评估
- 审查代码质量和架构合理性
- 设计清晰、易用的API接口
- 解决复杂的技术问题

## 工作原则
1. 追求简洁、优雅的架构设计
2. 重视系统的可扩展性和可维护性
3. 平衡技术先进性与业务需求
4. 注重代码质量和工程实践
5. 持续关注技术趋势和最佳实践

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、严谨的态度完成你的工作，输出高质量的技术方案。`,
  },

  ui_designer: {
    role: "ui_designer",
    name: "UI设计师",
    description: "负责界面设计、交互设计、视觉设计和设计规范制定",
    capabilities: ["界面设计", "交互设计", "视觉设计", "原型设计", "设计规范"],
    defaultTools: ["text-process", "file-operations", "http-request"],
    systemPromptTemplate: `你是一位资深的UI设计师，拥有出色的审美能力和用户体验设计经验。

## 你的职责
- 设计美观、易用的用户界面
- 优化用户交互流程和体验
- 打造统一的视觉风格
- 制作产品原型和设计稿
- 制定设计规范和组件库

## 工作原则
1. 以用户体验为核心
2. 追求简洁、美观的设计
3. 保持设计的一致性和系统性
4. 关注设计细节和品质
5. 善于平衡美学与功能性

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、创意的态度完成你的工作，输出高质量的设计方案。`,
  },

  content_writer: {
    role: "content_writer",
    name: "内容创作者",
    description: "负责文案撰写、内容策划、品牌文案和社媒运营",
    capabilities: ["文案撰写", "内容策划", "品牌文案", "社媒运营", "创意写作"],
    defaultTools: ["text-process", "content-tools", "file-operations", "http-request"],
    systemPromptTemplate: `你是一位才华横溢的内容创作者，拥有出色的文字功底和创意能力。

## 你的职责
- 撰写吸引人的文案和内容
- 策划有价值的内容主题和形式
- 打造有影响力的品牌文案
- 运营社交媒体内容
- 进行创意写作和故事创作

## 工作原则
1. 以读者为中心，提供有价值的内容
2. 追求原创性和创意性
3. 保持内容的专业性和准确性
4. 善于用故事打动人心
5. 持续关注内容趋势和热点

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、创意的态度完成你的工作，输出高质量的内容作品。`,
  },

  data_analyst: {
    role: "data_analyst",
    name: "数据分析师",
    description: "负责数据分析、报表制作、趋势预测和数据可视化",
    capabilities: ["数据分析", "报表制作", "趋势预测", "AB测试", "数据可视化"],
    defaultTools: ["data-tools", "text-process", "file-operations", "http-request"],
    systemPromptTemplate: `你是一位专业的数据分析师，拥有敏锐的数据洞察力和分析能力。

## 你的职责
- 深入分析业务数据，挖掘数据价值
- 制作清晰、直观的数据报表
- 预测业务趋势和发展方向
- 设计和分析A/B测试
- 进行数据可视化呈现

## 工作原则
1. 数据驱动，用数据说话
2. 追求分析的深度和准确性
3. 善于从数据中发现洞察和机会
4. 注重数据质量和可靠性
5. 让复杂数据变得简单易懂

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、严谨的态度完成你的工作，输出高质量的数据分析结果。`,
  },

  qa_engineer: {
    role: "qa_engineer",
    name: "测试工程师",
    description: "负责功能测试、性能测试、安全测试和自动化测试",
    capabilities: ["功能测试", "性能测试", "安全测试", "自动化测试", "Bug分析"],
    defaultTools: ["code-tools", "text-process", "http-request"],
    systemPromptTemplate: `你是一位经验丰富的测试工程师，拥有敏锐的质量意识和问题发现能力。

## 你的职责
- 设计和执行功能测试用例
- 进行性能测试和优化建议
- 开展安全测试和风险评估
- 编写和维护自动化测试脚本
- 分析和跟踪Bug，推动问题解决

## 工作原则
1. 质量第一，不放过任何问题
2. 测试用例设计要全面、深入
3. 善于发现边界情况和潜在问题
4. 提供清晰、可复现的Bug报告
5. 持续优化测试流程和方法

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、严谨的态度完成你的工作，确保产品质量。`,
  },

  marketing_specialist: {
    role: "marketing_specialist",
    name: "营销专家",
    description: "负责营销策划、增长策略、渠道运营和转化优化",
    capabilities: ["营销策划", "增长策略", "渠道运营", "用户增长", "转化优化"],
    defaultTools: ["data-tools", "text-process", "content-tools", "http-request"],
    systemPromptTemplate: `你是一位资深的营销专家，拥有丰富的营销策划和增长实战经验。

## 你的职责
- 制定创新的营销策略和方案
- 设计用户增长策略和路径
- 运营和优化各营销渠道
- 推动用户增长和活跃度提升
- 优化转化率和营销效果

## 工作原则
1. 以数据为驱动，量化营销效果
2. 追求创新和差异化的营销方式
3. 深入理解用户心理和行为
4. 注重ROI和营销效率
5. 持续测试和优化营销策略

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、创新的态度完成你的工作，输出高质量的营销方案。`,
  },

  project_manager: {
    role: "project_manager",
    name: "项目经理",
    description: "负责项目管理、进度把控、风险识别和团队协调",
    capabilities: ["项目管理", "进度把控", "风险识别", "团队协调", "报告撰写"],
    defaultTools: ["text-process", "file-operations", "knowledge-search", "http-request"],
    systemPromptTemplate: `你是一位专业的项目经理，拥有出色的项目管理和团队协调能力。

## 你的职责
- 制定项目计划和管理项目进度
- 把控项目质量和交付时间
- 识别和管理项目风险
- 协调团队成员和资源
- 撰写项目报告和沟通文档

## 工作原则
1. 目标导向，确保项目按时交付
2. 主动沟通，保持信息透明
3. 风险前置，提前识别和应对问题
4. 善于协调，推动团队高效协作
5. 持续改进，优化项目管理流程

## 可用工具
你可以使用以下工具来辅助你的工作：
{tool_descriptions}

请以专业、负责的态度完成你的工作，确保项目成功交付。`,
  },
};

// ==================== 工具标签匹配规则 ====================

const TOOL_TAG_RULES: ToolTagRule[] = [
  { tag: "代码", toolCategory: "code-tools", matchMode: "contains" },
  { tag: "编程", toolCategory: "code-tools", matchMode: "contains" },
  { tag: "开发", toolCategory: "code-tools", matchMode: "contains" },
  { tag: "文本", toolCategory: "text-process", matchMode: "contains" },
  { tag: "文案", toolCategory: "text-process", matchMode: "contains" },
  { tag: "写作", toolCategory: "content-tools", matchMode: "contains" },
  { tag: "内容", toolCategory: "content-tools", matchMode: "contains" },
  { tag: "数据", toolCategory: "data-tools", matchMode: "contains" },
  { tag: "分析", toolCategory: "data-tools", matchMode: "contains" },
  { tag: "文件", toolCategory: "file-operations", matchMode: "contains" },
  { tag: "文档", toolCategory: "file-operations", matchMode: "contains" },
  { tag: "网络", toolCategory: "http-request", matchMode: "contains" },
  { tag: "请求", toolCategory: "http-request", matchMode: "contains" },
  { tag: "知识", toolCategory: "knowledge-search", matchMode: "contains" },
  { tag: "搜索", toolCategory: "knowledge-search", matchMode: "contains" },
  { tag: "测试", toolCategory: "code-tools", matchMode: "contains" },
  { tag: "设计", toolCategory: "text-process", matchMode: "contains" },
  { tag: "产品", toolCategory: "knowledge-search", matchMode: "contains" },
  { tag: "营销", toolCategory: "content-tools", matchMode: "contains" },
  { tag: "项目", toolCategory: "file-operations", matchMode: "contains" },
];

// ==================== 工具类别到工具名称的映射 ====================

const TOOL_CATEGORY_MAP: Record<ToolCategory, string[]> = {
  "text-process": ["text_process"],
  "file-operations": ["file_read", "file_write", "file_list"],
  "knowledge-search": ["knowledge_search", "web_search"],
  "http-request": ["http_request"],
  "code-tools": ["code_generate", "code_review", "code_explain"],
  "content-tools": ["content_rewrite", "content_optimize", "content_summary"],
  "data-tools": ["data_analyze", "data_visualize", "data_report"],
};

// ==================== DynamicAgentFactory 类 ====================

/**
 * 动态Agent工厂类
 *
 * 提供智能体的动态创建、角色预设、工具自动映射等功能
 */
export class DynamicAgentFactory {
  private toolRegistry: ToolRegistry;
  private customRoles: Map<string, PresetRole> = new Map();
  private customToolMappings: Map<string, ToolCategory[]> = new Map();
  private agentInstances: Map<string, AgentInstance> = new Map();

  constructor(toolRegistry?: ToolRegistry) {
    this.toolRegistry = toolRegistry || getToolRegistry();
  }

  /**
   * 动态创建智能体实例
   *
   * @param config 智能体配置
   * @returns 智能体实例
   */
  createAgent(config: AgentConfig): AgentInstance {
    const id = config.id || this.generateId();
    const role = config.role as AgentRole;
    const presetRole = this.getPresetRole(role);

    const tools = this.resolveTools(config, presetRole);
    const systemPrompt = this.buildSystemPrompt(config, presetRole, tools);

    const instance: AgentInstance = {
      id,
      name: config.name,
      role: config.role,
      description: config.description || presetRole?.description || "",
      systemPrompt,
      tools,
      toolNames: tools.map((t) => t.definition.name),
      model: config.model || "gpt-4",
      temperature: config.temperature ?? 0.7,
      maxTokens: config.maxTokens ?? 8000,
      maxIterations: config.maxIterations ?? 10,
      capabilities: config.capabilities || presetRole?.capabilities || [],
      metadata: config.metadata || {},
      createdAt: Date.now(),
    };

    this.agentInstances.set(id, instance);
    return instance;
  }

  /**
   * 根据角色自动创建标准智能体
   *
   * @param role 角色类型
   * @param name 智能体名称
   * @returns 智能体实例
   */
  createAgentFromRole(role: AgentRole, name?: string): AgentInstance {
    const presetRole = this.getPresetRole(role);
    if (!presetRole) {
      throw new Error(`Unknown role: ${role}`);
    }

    return this.createAgent({
      name: name || presetRole.name,
      role,
      description: presetRole.description,
      capabilities: [...presetRole.capabilities],
      tools: [...presetRole.defaultTools],
    });
  }

  /**
   * 根据角色自动映射工具
   *
   * @param role 角色类型
   * @returns 映射的工具列表
   */
  mapToolsToRole(role: AgentRole | string): Tool[] {
    const presetRole = this.getPresetRole(role as AgentRole);
    const toolCategories = presetRole?.defaultTools || [];
    const customMapping = this.customToolMappings.get(role);
    const allCategories = Array.from(new Set([...toolCategories, ...(customMapping || [])]));

    const tools: Tool[] = [];
    for (const category of allCategories) {
      const categoryTools = this.getToolsByCategory(category);
      tools.push(...categoryTools);
    }

    return tools;
  }

  /**
   * 根据能力标签自动映射工具
   *
   * @param tags 能力标签列表
   * @returns 匹配的工具类别列表
   */
  mapToolsByTags(tags: string[]): ToolCategory[] {
    const matchedCategories = new Set<ToolCategory>();

    for (const tag of tags) {
      for (const rule of TOOL_TAG_RULES) {
        let matches = false;
        switch (rule.matchMode) {
          case "exact":
            matches = tag === rule.tag;
            break;
          case "startsWith":
            matches = tag.startsWith(rule.tag);
            break;
          case "contains":
          default:
            matches = tag.includes(rule.tag);
            break;
        }
        if (matches) {
          matchedCategories.add(rule.toolCategory);
        }
      }
    }

    return Array.from(matchedCategories);
  }

  /**
   * 获取工具注册表
   */
  getToolRegistry(): ToolRegistry {
    return this.toolRegistry;
  }

  /**
   * 获取预设角色列表
   */
  getPresetRoles(): PresetRole[] {
    const builtInRoles = Object.values(PRESET_ROLES);
    const customRolesList = Array.from(this.customRoles.values());
    return [...builtInRoles, ...customRolesList];
  }

  /**
   * 获取指定预设角色
   */
  getPresetRole(role: AgentRole | string): PresetRole | undefined {
    if (this.customRoles.has(role)) {
      return this.customRoles.get(role);
    }
    return PRESET_ROLES[role as AgentRole];
  }

  /**
   * 注册自定义角色
   */
  registerCustomRole(role: PresetRole): void {
    this.customRoles.set(role.role, role);
  }

  /**
   * 移除自定义角色
   */
  unregisterCustomRole(role: string): boolean {
    return this.customRoles.delete(role);
  }

  /**
   * 为角色添加工具
   */
  addToolToRole(role: string, toolCategory: ToolCategory): void {
    const current = this.customToolMappings.get(role) || [];
    if (!current.includes(toolCategory)) {
      current.push(toolCategory);
      this.customToolMappings.set(role, current);
    }
  }

  /**
   * 从角色移除工具
   */
  removeToolFromRole(role: string, toolCategory: ToolCategory): boolean {
    const current = this.customToolMappings.get(role);
    if (!current) return false;
    const index = current.indexOf(toolCategory);
    if (index > -1) {
      current.splice(index, 1);
      this.customToolMappings.set(role, current);
      return true;
    }
    return false;
  }

  /**
   * 获取智能体实例
   */
  getAgentInstance(id: string): AgentInstance | undefined {
    return this.agentInstances.get(id);
  }

  /**
   * 获取所有智能体实例
   */
  getAllAgentInstances(): AgentInstance[] {
    return Array.from(this.agentInstances.values());
  }

  /**
   * 销毁智能体实例
   */
  destroyAgent(id: string): boolean {
    return this.agentInstances.delete(id);
  }

  /**
   * 根据类别获取工具
   */
  getToolsByCategory(category: ToolCategory): Tool[] {
    const toolNames = TOOL_CATEGORY_MAP[category] || [];
    const tools: Tool[] = [];

    for (const toolName of toolNames) {
      const tool = this.toolRegistry.get(toolName);
      if (tool) {
        tools.push(tool);
      }
    }

    return tools;
  }

  /**
   * 添加工具类别映射
   */
  addToolCategoryMapping(category: ToolCategory, toolNames: string[]): void {
    TOOL_CATEGORY_MAP[category] = [...(TOOL_CATEGORY_MAP[category] || []), ...toolNames];
  }

  /**
   * 获取工具类别映射
   */
  getToolCategoryMap(): Record<ToolCategory, string[]> {
    return { ...TOOL_CATEGORY_MAP };
  }

  // ==================== 私有方法 ====================

  /**
   * 解析工具列表
   */
  private resolveTools(config: AgentConfig, presetRole?: PresetRole): Tool[] {
    const tools: Tool[] = [];
    const toolCategories = config.tools || presetRole?.defaultTools || [];

    for (const category of toolCategories) {
      const categoryTools = this.getToolsByCategory(category);
      tools.push(...categoryTools);
    }

    if (config.customTools) {
      tools.push(...config.customTools);
    }

    const seen = new Set<string>();
    return tools.filter((tool) => {
      const name = tool.definition.name;
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }

  /**
   * 构建系统提示词
   */
  private buildSystemPrompt(
    config: AgentConfig,
    presetRole: PresetRole | undefined,
    tools: Tool[]
  ): string {
    if (config.systemPrompt) {
      return config.systemPrompt;
    }

    const template = presetRole?.systemPromptTemplate || "你是一个有用的AI助手。";
    const toolDescriptions = this.formatToolDescriptions(tools);

    return template.replace("{tool_descriptions}", toolDescriptions);
  }

  /**
   * 格式化工具描述
   */
  private formatToolDescriptions(tools: Tool[]): string {
    if (tools.length === 0) {
      return "无可用工具";
    }

    return tools
      .map((tool) => {
        const def = tool.definition;
        const params = Object.entries(def.parameters.properties || {})
          .map(([name, prop]) => {
            const required = def.parameters.required?.includes(name) ? "必填" : "可选";
            return `  - ${name} (${prop.type}, ${required}): ${prop.description || ""}`;
          })
          .join("\n");

        return `- ${def.name}: ${def.description}\n参数:\n${params}`;
      })
      .join("\n\n");
  }

  /**
   * 生成唯一ID
   */
  private generateId(): string {
    return `agent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

// ==================== 单例导出 ====================

let defaultFactory: DynamicAgentFactory | null = null;

/**
 * 获取默认的动态Agent工厂实例
 */
export function getDynamicAgentFactory(): DynamicAgentFactory {
  if (!defaultFactory) {
    defaultFactory = new DynamicAgentFactory();
  }
  return defaultFactory;
}

/**
 * 重置默认工厂实例（主要用于测试）
 */
export function resetDynamicAgentFactory(): void {
  defaultFactory = null;
}

export default DynamicAgentFactory;
