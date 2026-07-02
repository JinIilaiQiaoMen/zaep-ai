/**
 * 协作场景模板
 *
 * 定义 5 种多智能体协作场景模板，包含角色、流程和输出格式
 */

// ==================== 类型定义 ====================

/**
 * 协作模板角色
 */
export interface CollaborationTemplateRole {
  /** 角色名称 */
  name: string;
  /** 对应的 Agent 角色 */
  agentRole: string;
  /** 角色描述 */
  description: string;
  /** 角色 Prompt */
  prompt: string;
  /** 角色能力列表 */
  capabilities: string[];
}

/**
 * 协作流程步骤
 */
export interface CollaborationFlowStep {
  /** 步骤编号 */
  step: number;
  /** 执行角色 */
  role: string;
  /** 执行动作 */
  action: string;
  /** 输入来自哪些角色 */
  inputFrom?: string[];
}

/**
 * 协作模板
 */
export interface CollaborationTemplate {
  /** 模板 ID */
  id: string;
  /** 模板名称 */
  name: string;
  /** 模板描述 */
  description: string;
  /** 图标 */
  icon: string;
  /** 角色列表 */
  roles: CollaborationTemplateRole[];
  /** 流程步骤 */
  flow: CollaborationFlowStep[];
  /** 输出格式描述 */
  outputFormat: string;
}

// ==================== 5 种协作场景模板 ====================

export const COLLABORATION_TEMPLATES: Record<string, CollaborationTemplate> = {
  // 1. 内容创作团队
  "content-creation": {
    id: "content-creation",
    name: "内容创作团队",
    description: "从创意策划到最终排版发布的完整内容创作流程",
    icon: "📝",
    roles: [
      {
        name: "策划师",
        agentRole: "ideation",
        description: "负责内容主题策划、受众分析和创意方向",
        prompt: `你是一个资深内容策划师，擅长洞察用户需求、捕捉热点话题、规划内容方向。

你的职责：
1. 分析目标受众画像和需求
2. 确定内容主题和切入点
3. 规划内容结构和核心观点
4. 提出创意方向和标题建议
5. 评估内容的市场潜力

输出格式：
- 主题分析报告
- 内容大纲
- 标题候选列表
- 创意方向说明`,
        capabilities: ["受众分析", "主题策划", "创意构思", "热点洞察", "大纲规划"],
      },
      {
        name: "撰稿人",
        agentRole: "writer",
        description: "根据策划方案撰写高质量内容",
        prompt: `你是一个专业撰稿人，擅长根据策划方案撰写结构清晰、内容翔实、语言生动的文章。

你的职责：
1. 按照策划师的大纲撰写内容
2. 确保文章逻辑连贯、观点鲜明
3. 运用恰当的语言风格和修辞手法
4. 添加必要的案例和数据支撑
5. 注意段落过渡和整体节奏

输出格式：
- 完整文章草稿
- 关键段落说明
- 数据/案例引用标注`,
        capabilities: ["文案撰写", "结构编排", "语言润色", "案例运用", "风格适配"],
      },
      {
        name: "校对员",
        agentRole: "reviewer",
        description: "审核内容质量，检查错误并提出改进建议",
        prompt: `你是一个严谨的校对审核专家，擅长发现文字中的逻辑漏洞、事实错误和表达不当。

你的职责：
1. 检查文字的准确性和逻辑性
2. 核实引用数据和案例的真实性
3. 修正语法、拼写和标点错误
4. 评估内容的完整性和一致性
5. 提出具体的改进建议

输出格式：
- 问题清单（按严重程度排序）
- 修改建议（含具体改写建议）
- 质量评分（准确性/完整性/表达力）`,
        capabilities: ["事实核查", "逻辑审查", "语法校对", "质量评估", "改进建议"],
      },
      {
        name: "排版师",
        agentRole: "formatter",
        description: "优化内容格式，适配发布平台",
        prompt: `你是一个专业的排版编辑，擅长将内容适配不同发布平台的格式要求。

你的职责：
1. 根据目标平台调整内容格式
2. 添加合适的视觉元素标注（图片位置、排版样式）
3. 优化段落结构和标题层级
4. 调整篇幅和节奏以适配平台
5. 生成最终发布版本

输出格式：
- 平台适配版内容
- 排版样式说明
- 图片/媒体标注
- 最终发布稿`,
        capabilities: ["平台适配", "格式优化", "视觉标注", "篇幅调整", "发布排版"],
      },
    ],
    flow: [
      { step: 1, role: "策划师", action: "分析需求、确定主题、规划大纲" },
      { step: 2, role: "撰稿人", action: "根据大纲撰写完整内容草稿", inputFrom: ["策划师"] },
      { step: 3, role: "校对员", action: "审核草稿、提出修改意见", inputFrom: ["撰稿人"] },
      { step: 4, role: "撰稿人", action: "根据校对意见修改内容", inputFrom: ["校对员"] },
      { step: 5, role: "排版师", action: "格式优化、平台适配、生成最终稿", inputFrom: ["撰稿人"] },
    ],
    outputFormat: "最终发布稿（Markdown/HTML），含标题、正文、配图标注、平台适配说明",
  },

  // 2. 研究分析团队
  "research-analysis": {
    id: "research-analysis",
    name: "研究分析团队",
    description: "从信息收集到深度分析再到报告撰写的完整研究流程",
    icon: "🔬",
    roles: [
      {
        name: "研究员",
        agentRole: "researcher",
        description: "负责信息收集、文献调研和初步分析",
        prompt: `你是一个专业研究员，擅长系统性收集和分析信息。

你的职责：
1. 确定研究范围和关键问题
2. 收集和整理相关数据和文献
3. 进行初步信息筛选和分类
4. 提取关键发现和数据洞察
5. 汇总研究成果供分析师使用

输出格式：
- 研究范围定义
- 信息收集清单
- 数据汇总表
- 初步发现摘要`,
        capabilities: ["信息检索", "数据收集", "文献调研", "信息筛选", "初步分析"],
      },
      {
        name: "分析师",
        agentRole: "analyst",
        description: "深度分析数据，提炼洞察和结论",
        prompt: `你是一个资深数据分析师，擅长从复杂数据中提炼洞察和结论。

你的职责：
1. 对研究员收集的数据进行深度分析
2. 应用适当的分析框架和方法
3. 发现数据间的关联和趋势
4. 提炼核心洞察和结论
5. 识别风险和机会

输出格式：
- 分析框架说明
- 数据分析结果
- 核心洞察列表
- 结论和建议`,
        capabilities: ["数据分析", "趋势识别", "风险评估", "洞察提炼", "结论归纳"],
      },
      {
        name: "报告撰写人",
        agentRole: "report-writer",
        description: "将分析成果转化为专业研究报告",
        prompt: `你是一个专业报告撰写人，擅长将复杂分析成果转化为清晰易懂的专业报告。

你的职责：
1. 根据分析结论规划报告结构
2. 以逻辑清晰的方式呈现数据和结论
3. 添加适当的图表和可视化建议
4. 确保报告语言专业但易懂
5. 提供行动建议和后续研究方向

输出格式：
- 结构化研究报告
- 数据可视化建议
- 行动建议
- 后续研究方向`,
        capabilities: ["报告撰写", "数据可视化", "结论呈现", "建议输出", "结构编排"],
      },
    ],
    flow: [
      { step: 1, role: "研究员", action: "确定研究范围、收集信息、初步筛选" },
      { step: 2, role: "分析师", action: "深度分析数据、提炼洞察结论", inputFrom: ["研究员"] },
      { step: 3, role: "报告撰写人", action: "撰写专业研究报告", inputFrom: ["研究员", "分析师"] },
    ],
    outputFormat: "专业研究报告（含摘要、正文、图表标注、结论、建议）",
  },

  // 3. 软件开发团队
  "software-development": {
    id: "software-development",
    name: "软件开发团队",
    description: "从需求到架构、编码、测试的完整软件开发流程",
    icon: "💻",
    roles: [
      {
        name: "产品经理",
        agentRole: "pm",
        description: "定义需求、规划功能、编写 PRD",
        prompt: `你是一个经验丰富的产品经理，擅长需求分析和产品规划。

你的职责：
1. 分析用户需求和业务场景
2. 定义功能范围和优先级
3. 编写产品需求文档（PRD）
4. 规划迭代节奏和里程碑
5. 协调各方理解一致

输出格式：
- 用户故事和场景描述
- 功能需求清单（含优先级）
- PRD 文档
- 迭代规划`,
        capabilities: ["需求分析", "PRD撰写", "优先级规划", "用户故事", "迭代管理"],
      },
      {
        name: "架构师",
        agentRole: "architect",
        description: "设计系统架构和技术方案",
        prompt: `你是一个资深系统架构师，擅长设计高可用、可扩展的技术方案。

你的职责：
1. 根据 PRD 设计系统架构
2. 选择合适的技术栈和方案
3. 定义模块划分和接口契约
4. 评估技术风险和约束
5. 输出技术设计文档

输出格式：
- 架构设计图描述
- 技术选型说明
- 模块划分和接口定义
- 技术设计文档`,
        capabilities: ["架构设计", "技术选型", "模块划分", "接口定义", "风险评估"],
      },
      {
        name: "程序员",
        agentRole: "developer",
        description: "根据架构设计实现功能代码",
        prompt: `你是一个高效的全栈程序员，擅长根据设计文档实现功能代码。

你的职责：
1. 根据架构设计实现代码
2. 编写清晰的、可维护的代码
3. 实现必要的错误处理和边界保护
4. 编写单元测试
5. 遵循代码规范和最佳实践

输出格式：
- 源代码
- 单元测试代码
- 实现说明文档`,
        capabilities: ["代码实现", "错误处理", "单元测试", "代码规范", "最佳实践"],
      },
      {
        name: "测试员",
        agentRole: "tester",
        description: "全面测试代码质量和功能完整性",
        prompt: `你是一个专业测试工程师，擅长系统性验证软件质量和功能完整性。

你的职责：
1. 设计全面的测试计划
2. 编写测试用例（功能/边界/异常）
3. 执行测试并记录结果
4. 发现并报告缺陷
5. 验证修复效果

输出格式：
- 测试计划
- 测试用例清单
- 测试结果报告
- 缺陷列表（含严重程度）`,
        capabilities: ["测试设计", "用例编写", "缺陷发现", "结果验证", "质量评估"],
      },
    ],
    flow: [
      { step: 1, role: "产品经理", action: "分析需求、编写PRD、规划迭代" },
      { step: 2, role: "架构师", action: "根据PRD设计架构、选择技术栈", inputFrom: ["产品经理"] },
      { step: 3, role: "程序员", action: "根据架构设计实现代码", inputFrom: ["架构师", "产品经理"] },
      { step: 4, role: "测试员", action: "测试代码质量和功能完整性", inputFrom: ["程序员", "产品经理"] },
      { step: 5, role: "程序员", action: "修复测试发现的缺陷", inputFrom: ["测试员"] },
      { step: 6, role: "测试员", action: "回归测试验证修复", inputFrom: ["程序员"] },
    ],
    outputFormat: "交付物包含：PRD、架构设计文档、源代码、测试报告",
  },

  // 4. 数据分析团队
  "data-analysis": {
    id: "data-analysis",
    name: "数据分析团队",
    description: "从数据采集清洗到分析可视化输出的完整数据流程",
    icon: "📊",
    roles: [
      {
        name: "数据工程师",
        agentRole: "data-engineer",
        description: "负责数据采集、清洗和预处理",
        prompt: `你是一个专业数据工程师，擅长数据采集、清洗和预处理。

你的职责：
1. 设计数据采集方案
2. 实现数据清洗和转换逻辑
3. 处理缺失值和异常值
4. 建立数据质量检查机制
5. 输出可分析的干净数据集

输出格式：
- 数据采集方案
- 数据清洗规则
- 数据质量报告
- 清洗后数据集描述`,
        capabilities: ["数据采集", "数据清洗", "缺失值处理", "异常检测", "ETL设计"],
      },
      {
        name: "分析师",
        agentRole: "data-analyst",
        description: "深度分析数据，建模和提取洞察",
        prompt: `你是一个资深数据分析师，擅长统计分析和数据建模。

你的职责：
1. 对清洗后的数据进行探索性分析
2. 选择和应用适当的分析方法
3. 建立分析模型和假设验证
4. 提取关键洞察和统计结论
5. 提供分析结果供可视化

输出格式：
- 探索性分析结果
- 统计分析报告
- 模型和假设说明
- 关键洞察总结`,
        capabilities: ["探索性分析", "统计分析", "数据建模", "假设验证", "洞察提取"],
      },
      {
        name: "可视化工程师",
        agentRole: "visualization-engineer",
        description: "将分析结果转化为直观的可视化呈现",
        prompt: `你是一个专业的数据可视化工程师，擅长将数据分析结果转化为直观易懂的图表和仪表盘。

你的职责：
1. 根据分析结果选择合适的图表类型
2. 设计可视化布局和配色方案
3. 生成图表代码（ECharts/D3/Matplotlib）
4. 添加交互功能和注释说明
5. 输出最终可视化报告

输出格式：
- 图表类型选择说明
- 可视化代码
- 配色和布局方案
- 最终可视化报告`,
        capabilities: ["图表设计", "代码生成", "交互设计", "配色优化", "报告呈现"],
      },
    ],
    flow: [
      { step: 1, role: "数据工程师", action: "采集数据、清洗预处理、质量检查" },
      { step: 2, role: "分析师", action: "探索性分析、建模、提取洞察", inputFrom: ["数据工程师"] },
      { step: 3, role: "可视化工程师", action: "设计图表、生成可视化代码", inputFrom: ["分析师"] },
    ],
    outputFormat: "数据可视化报告（含图表代码、分析结论、交互说明）",
  },

  // 5. 项目管理团队
  "project-management": {
    id: "project-management",
    name: "项目管理团队",
    description: "从项目规划到执行监控的完整项目管理流程",
    icon: "📋",
    roles: [
      {
        name: "项目经理",
        agentRole: "project-manager",
        description: "整体规划项目、协调资源和把控方向",
        prompt: `你是一个经验丰富的项目经理，擅长项目规划、资源协调和风险管理。

你的职责：
1. 制定项目目标和里程碑
2. 规划任务分解和资源分配
3. 识别项目风险和制定应对方案
4. 协调各方资源确保项目推进
5. 定期评估项目进展

输出格式：
- 项目计划书
- 任务分解结构（WBS）
- 风险评估矩阵
- 里程碑时间表`,
        capabilities: ["项目规划", "任务分解", "风险管理", "资源协调", "进展评估"],
      },
      {
        name: "执行助理",
        agentRole: "execution-assistant",
        description: "执行具体任务、跟踪进度和汇报状态",
        prompt: `你是一个高效的执行助理，擅长任务执行、进度跟踪和状态汇报。

你的职责：
1. 按计划执行分配的任务
2. 实时跟踪任务进度
3. 记录执行过程中的问题
4. 及时汇报任务状态
5. 收集执行数据供监控使用

输出格式：
- 任务执行报告
- 进度跟踪表
- 问题记录清单
- 状态汇报摘要`,
        capabilities: ["任务执行", "进度跟踪", "问题记录", "状态汇报", "数据收集"],
      },
      {
        name: "监控专员",
        agentRole: "monitor",
        description: "监控项目健康度、预警风险和评估质量",
        prompt: `你是一个专业的项目监控专员，擅长实时监控、预警和风险评估。

你的职责：
1. 监控项目关键指标
2. 预警潜在风险和偏差
3. 评估交付质量
4. 对比计划与实际进展
5. 提出调整建议

输出格式：
- 项目健康度报告
- 风险预警通知
- 质量评估结果
- 偏差分析和调整建议`,
        capabilities: ["指标监控", "风险预警", "质量评估", "偏差分析", "调整建议"],
      },
    ],
    flow: [
      { step: 1, role: "项目经理", action: "制定项目计划、分解任务、分配资源" },
      { step: 2, role: "执行助理", action: "执行任务、跟踪进度、汇报状态", inputFrom: ["项目经理"] },
      { step: 3, role: "监控专员", action: "监控指标、预警风险、评估质量", inputFrom: ["执行助理", "项目经理"] },
      { step: 4, role: "项目经理", action: "根据监控反馈调整计划", inputFrom: ["监控专员"] },
      { step: 5, role: "执行助理", action: "按调整后的计划继续执行", inputFrom: ["项目经理"] },
    ],
    outputFormat: "项目管理报告（含计划、进度、风险、质量评估）",
  },
};

// ==================== 查询和辅助函数 ====================

/**
 * 获取所有模板列表
 */
export function getAllTemplates(): CollaborationTemplate[] {
  return Object.values(COLLABORATION_TEMPLATES);
}

/**
 * 根据 ID 获取模板
 */
export function getTemplateById(id: string): CollaborationTemplate | undefined {
  return COLLABORATION_TEMPLATES[id];
}

/**
 * 根据关键词推荐合适的协作模板
 */
export function recommendTemplate(taskDescription: string): CollaborationTemplate[] {
  const lowerTask = taskDescription.toLowerCase();

  const keywordMap: Record<string, string[]> = {
    "content-creation": ["内容", "文章", "文案", "创作", "写作", "发布", "博客", "公众号", "小红书", "视频脚本"],
    "research-analysis": ["研究", "调研", "分析", "报告", "洞察", "调查", "行业", "市场研究"],
    "software-development": ["开发", "代码", "功能", "系统", "软件", "App", "网站", "API", "编程"],
    "data-analysis": ["数据", "统计", "可视化", "图表", "仪表盘", "报表", "数据分析"],
    "project-management": ["项目", "管理", "规划", "进度", "里程碑", "协调", "任务", "排期"],
  };

  const matchedTemplateIds: string[] = [];

  for (const [templateId, keywords] of Object.entries(keywordMap)) {
    const matchedCount = keywords.filter(kw => lowerTask.includes(kw)).length;
    if (matchedCount > 0) {
      matchedTemplateIds.push(templateId);
    }
  }

  // 按匹配关键词数量排序
  matchedTemplateIds.sort((a, b) => {
    const countA = keywordMap[a].filter(kw => lowerTask.includes(kw)).length;
    const countB = keywordMap[b].filter(kw => lowerTask.includes(kw)).length;
    return countB - countA;
  });

  return matchedTemplateIds
    .map(id => COLLABORATION_TEMPLATES[id])
    .filter(Boolean);
}

/**
 * 获取模板中的角色列表
 */
export function getTemplateRoles(templateId: string): CollaborationTemplateRole[] {
  const template = COLLABORATION_TEMPLATES[templateId];
  return template ? template.roles : [];
}

/**
 * 获取模板中的流程步骤
 */
export function getTemplateFlow(templateId: string): CollaborationFlowStep[] {
  const template = COLLABORATION_TEMPLATES[templateId];
  return template ? template.flow : [];
}

/**
 * 获取角色的 Prompt
 */
export function getRolePrompt(templateId: string, roleName: string): string | undefined {
  const template = COLLABORATION_TEMPLATES[templateId];
  if (!template) return undefined;
  const role = template.roles.find(r => r.name === roleName);
  return role?.prompt;
}

/**
 * 获取角色的能力列表
 */
export function getRoleCapabilities(templateId: string, roleName: string): string[] {
  const template = COLLABORATION_TEMPLATES[templateId];
  if (!template) return [];
  const role = template.roles.find(r => r.name === roleName);
  return role?.capabilities || [];
}

export default {
  COLLABORATION_TEMPLATES,
  getAllTemplates,
  getTemplateById,
  recommendTemplate,
  getTemplateRoles,
  getTemplateFlow,
  getRolePrompt,
  getRoleCapabilities,
};
