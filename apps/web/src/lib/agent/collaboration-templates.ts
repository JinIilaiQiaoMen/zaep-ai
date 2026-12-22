/**
 * 协作模板管理器
 *
 * 用于快速启动常见场景的多智能体协作，包含通用模板和宠物行业专用模板。
 * 支持模板实例化、变量替换、智能推荐等功能。
 */

// ==================== 类型定义 ====================

/**
 * @deprecated 旧版兼容 - 协作模板角色
 */
export interface CollaborationTemplateRole {
  name: string;
  agentRole: string;
  description: string;
  prompt: string;
  capabilities: string[];
}

/**
 * @deprecated 旧版兼容 - 协作流程步骤
 */
export interface CollaborationFlowStep {
  step: number;
  role: string;
  action: string;
  inputFrom?: string[];
}

/**
 * 模板角色定义
 */
export interface TemplateRole extends CollaborationTemplateRole {
  /** 角色 ID（与 agentRole 对应） */
  roleId: string;
  /** 需要的数量 */
  count: number;
}

/**
 * 子任务模板
 */
export interface SubTaskTemplate {
  /** 子任务 ID */
  id: string;
  /** 子任务标题（支持变量替换，如 {{productName}}） */
  title: string;
  /** 子任务描述（支持变量替换） */
  description: string;
  /** 负责角色 ID */
  role: string;
  /** 依赖的子任务 ID 列表 */
  depends_on: string[];
  /** 优先级 */
  priority: 'high' | 'medium' | 'low';
  /** 产出类型 */
  outputType: string;
  /** 验收标准（支持变量替换） */
  acceptanceCriteria: string[];
  /** 预估时长（分钟） */
  estimatedDuration: number;
}

/**
 * 任务模板
 */
export interface TaskTemplate {
  /** 标题模板（支持变量替换） */
  titlePattern: string;
  /** 描述模板（支持变量替换） */
  descriptionPattern: string;
  /** 子任务模板列表（带依赖关系） */
  subTasks: SubTaskTemplate[];
  /** 整体验收标准（支持变量替换） */
  acceptanceCriteria: string[];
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
  /** 分类 */
  category: string;
  /** 需要的角色及数量 */
  roles: TemplateRole[];
  /** 任务拆解模板 */
  taskTemplate: TaskTemplate;
  /** 预估时长（可读字符串） */
  estimatedDuration: string;
  /** 标签 */
  tags: string[];
  /** 是否为行业专用模板 */
  isIndustryTemplate?: boolean;
  /** 所属行业 */
  industry?: string;
  /** 图标 */
  icon: string;
  /** 流程步骤 */
  flow: CollaborationFlowStep[];
  /** 输出格式 */
  outputFormat: string;
}

/**
 * 模板实例化选项
 */
export interface TemplateInstantiateOptions {
  /** 变量映射 */
  variables: Record<string, string>;
  /** 任务 ID 前缀 */
  taskIdPrefix?: string;
}

/**
 * 实例化后的子任务
 */
export interface InstantiatedSubTask {
  id: string;
  title: string;
  description: string;
  role: string;
  depends_on: string[];
  priority: 'high' | 'medium' | 'low';
  outputType: string;
  acceptanceCriteria: string[];
  estimatedDuration: number;
}

/**
 * 实例化后的任务
 */
export interface InstantiatedTask {
  title: string;
  description: string;
  subTasks: InstantiatedSubTask[];
  acceptanceCriteria: string[];
  templateId: string;
  templateName: string;
}

/**
 * 模板推荐结果
 */
export interface TemplateRecommendation {
  template: CollaborationTemplate;
  /** 匹配分数（0-100） */
  matchScore: number;
  /** 匹配的关键词 */
  matchedKeywords: string[];
}

// ==================== 内置模板数据 ====================

type TemplateInput = {
  id: string;
  name: string;
  description: string;
  category: string;
  estimatedDuration: string;
  tags: string[];
  isIndustryTemplate?: boolean;
  industry?: string;
  roles: Array<{
    roleId: string;
    name: string;
    description: string;
    count: number;
    capabilities: string[];
  }>;
  taskTemplate: TaskTemplate;
};

const BUILTIN_TEMPLATES: TemplateInput[] = [
  // 1. 产品策划全流程
  {
    id: 'product_planning',
    name: '产品策划全流程',
    description: '从市场分析到产品方案的完整产品策划流程，包含需求分析、功能设计、原型规划等环节',
    category: '产品开发',
    estimatedDuration: '3-5 天',
    tags: ['产品策划', '需求分析', '功能设计', '原型', 'PRD'],
    roles: [
      {
        roleId: 'product_planner',
        name: '产品策划师',
        description: '负责产品需求分析、功能规划和 PRD 撰写',
        count: 1,
        capabilities: ['需求分析', '产品规划', 'PRD撰写', '用户研究', '竞品分析'],
      },
      {
        roleId: 'ui_designer',
        name: 'UI设计师',
        description: '负责产品界面设计和交互原型设计',
        count: 1,
        capabilities: ['UI设计', '交互设计', '原型设计', '视觉设计', '用户体验'],
      },
      {
        roleId: 'project_manager',
        name: '项目经理',
        description: '负责项目进度管控、资源协调和风险管理',
        count: 1,
        capabilities: ['项目管理', '进度管控', '资源协调', '风险管理', '团队沟通'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{productName}}产品策划方案',
      descriptionPattern: '完成{{productName}}的完整产品策划，包括市场分析、需求梳理、功能设计和原型规划',
      acceptanceCriteria: [
        '产品定位清晰，目标用户明确',
        '功能需求完整，优先级划分合理',
        '原型设计可交互，关键流程完整',
        'PRD 文档规范，可交付研发',
      ],
      subTasks: [
        {
          id: 'st-market-research',
          title: '市场与竞品分析',
          description: '分析{{productName}}的市场环境、目标用户和主要竞品，输出市场分析报告',
          role: 'product_planner',
          depends_on: [],
          priority: 'high',
          outputType: 'analysis_report',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '市场规模和增长趋势分析清晰',
            '至少分析3个主要竞品',
            '明确产品差异化机会点',
            '输出 SWOT 分析',
          ],
        },
        {
          id: 'st-user-research',
          title: '用户需求调研与分析',
          description: '调研{{productName}}的目标用户，梳理用户痛点和核心需求',
          role: 'product_planner',
          depends_on: ['st-market-research'],
          priority: 'high',
          outputType: 'research_report',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '用户画像清晰，包含至少3类典型用户',
            '用户场景和痛点描述具体',
            '需求按优先级排序（KANO模型）',
            '核心需求明确可衡量',
          ],
        },
        {
          id: 'st-feature-design',
          title: '功能架构设计',
          description: '设计{{productName}}的功能架构，梳理核心功能模块和用户流程',
          role: 'product_planner',
          depends_on: ['st-user-research'],
          priority: 'high',
          outputType: 'design_document',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '功能架构图清晰完整',
            '核心用户流程不少于3条',
            '功能模块划分合理',
            '每个功能有明确的价值描述',
          ],
        },
        {
          id: 'st-prototype-design',
          title: '交互原型设计',
          description: '基于功能设计，制作{{productName}}的可交互原型',
          role: 'ui_designer',
          depends_on: ['st-feature-design'],
          priority: 'high',
          outputType: 'prototype',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '覆盖所有核心页面和流程',
            '交互逻辑清晰可点击',
            '符合用户体验设计原则',
            '提供原型预览链接',
          ],
        },
        {
          id: 'st-prd-writing',
          title: 'PRD 文档撰写',
          description: '撰写完整的{{productName}}产品需求文档',
          role: 'product_planner',
          depends_on: ['st-prototype-design'],
          priority: 'high',
          outputType: 'prd_document',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '包含完整的功能需求描述',
            '包含业务规则和异常处理',
            '包含数据埋点需求',
            '原型链接和说明完整',
          ],
        },
        {
          id: 'st-project-planning',
          title: '项目规划与排期',
          description: '制定{{productName}}的项目实施计划和里程碑',
          role: 'project_manager',
          depends_on: ['st-prd-writing'],
          priority: 'medium',
          outputType: 'project_plan',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '项目里程碑清晰',
            '任务分解到人，时间明确',
            '识别关键风险和应对措施',
            '资源需求评估合理',
          ],
        },
        {
          id: 'st-final-review',
          title: '方案评审与优化',
          description: '对{{productName}}整体策划方案进行评审和优化',
          role: 'project_manager',
          depends_on: ['st-project-planning'],
          priority: 'medium',
          outputType: 'review_report',
          estimatedDuration: 120,
          acceptanceCriteria: [
            '完成跨角色评审',
            '评审意见已处理',
            '方案最终版本确认',
            '输出评审纪要',
          ],
        },
      ],
    },
  },

  // 2. 内容营销全案
  {
    id: 'content_marketing',
    name: '内容营销全案',
    description: '从内容策略到多平台分发的完整内容营销方案',
    category: '营销策划',
    estimatedDuration: '5-7 天',
    tags: ['内容营销', '内容创作', '社交媒体', '品牌传播', '数据分析'],
    roles: [
      {
        roleId: 'content_creator',
        name: '内容创作者',
        description: '负责内容策划、文案撰写和内容形式创新',
        count: 2,
        capabilities: ['内容策划', '文案撰写', '创意构思', '故事叙述', '多平台适配'],
      },
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责营销策略制定、渠道规划和推广执行',
        count: 1,
        capabilities: ['营销策略', '渠道运营', '活动策划', '用户增长', '品牌推广'],
      },
      {
        roleId: 'data_analyst',
        name: '数据分析师',
        description: '负责数据监测、效果分析和优化建议',
        count: 1,
        capabilities: ['数据分析', '效果评估', '用户行为分析', '数据可视化', 'A/B测试'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{brandName}}内容营销全案',
      descriptionPattern: '为{{brandName}}制定并执行内容营销方案，提升品牌知名度和用户转化',
      acceptanceCriteria: [
        '内容策略清晰，定位明确',
        '内容矩阵完整，覆盖多平台',
        '推广渠道选择合理',
        '数据监测体系完善',
        '可量化的KPI目标',
      ],
      subTasks: [
        {
          id: 'st-content-strategy',
          title: '内容策略制定',
          description: '分析{{brandName}}的品牌定位和目标受众，制定内容营销策略',
          role: 'marketing_specialist',
          depends_on: [],
          priority: 'high',
          outputType: 'strategy_document',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '品牌内容定位清晰',
            '目标受众画像明确',
            '内容主题方向不少于5个',
            '内容调性和风格定义明确',
          ],
        },
        {
          id: 'st-content-calendar',
          title: '内容日历规划',
          description: '制定{{brandName}}的月度内容发布日历和选题规划',
          role: 'content_creator',
          depends_on: ['st-content-strategy'],
          priority: 'high',
          outputType: 'content_plan',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '覆盖至少30天的内容规划',
            '选题多样化，形式丰富',
            '发布节奏合理',
            '关键节点和热点规划明确',
          ],
        },
        {
          id: 'st-content-creation',
          title: '核心内容创作',
          description: '创作{{brandName}}的首批核心内容（文章、视频脚本、图文等）',
          role: 'content_creator',
          depends_on: ['st-content-calendar'],
          priority: 'high',
          outputType: 'content_assets',
          estimatedDuration: 600,
          acceptanceCriteria: [
            '产出不少于5篇核心内容',
            '涵盖至少3种内容形式',
            '内容质量符合品牌调性',
            '包含标题优化和关键词布局',
          ],
        },
        {
          id: 'st-channel-strategy',
          title: '渠道分发策略',
          description: '制定{{brandName}}的多平台内容分发和推广策略',
          role: 'marketing_specialist',
          depends_on: ['st-content-strategy'],
          priority: 'high',
          outputType: 'channel_plan',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '至少覆盖3个主要平台',
            '各平台内容适配策略明确',
            '推广节奏和预算规划清晰',
            'KOL/达人合作策略明确',
          ],
        },
        {
          id: 'st-data-setup',
          title: '数据监测体系搭建',
          description: '建立{{brandName}}内容营销的数据监测和效果评估体系',
          role: 'data_analyst',
          depends_on: ['st-channel-strategy'],
          priority: 'medium',
          outputType: 'analytics_setup',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '核心指标定义清晰',
            '数据埋点和追踪方案完整',
            '数据看板设计完成',
            '周报/月报模板确定',
          ],
        },
        {
          id: 'st-execution-plan',
          title: '执行方案与团队分工',
          description: '制定{{brandName}}内容营销的具体执行方案和团队分工',
          role: 'marketing_specialist',
          depends_on: ['st-content-creation', 'st-channel-strategy', 'st-data-setup'],
          priority: 'medium',
          outputType: 'execution_plan',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '执行时间表清晰',
            '团队分工明确',
            '审批流程确定',
            '应急预案完整',
          ],
        },
        {
          id: 'st-effect-forecast',
          title: '效果预测与KPI设定',
          description: '基于策略预测{{brandName}}内容营销效果，设定合理KPI',
          role: 'data_analyst',
          depends_on: ['st-execution-plan'],
          priority: 'medium',
          outputType: 'kpi_report',
          estimatedDuration: 120,
          acceptanceCriteria: [
            'KPI指标可量化',
            '分阶段目标明确',
            '预测模型和假设清晰',
            '优化方向预判',
          ],
        },
      ],
    },
  },

  // 3. 功能开发全流程
  {
    id: 'feature_development',
    name: '功能开发全流程',
    description: '从需求到上线的完整功能开发流程，包含设计、开发、测试和发布',
    category: '产品开发',
    estimatedDuration: '2-4 周',
    tags: ['功能开发', '技术架构', '测试', '项目管理', '迭代'],
    roles: [
      {
        roleId: 'product_planner',
        name: '产品策划师',
        description: '负责需求澄清和验收标准定义',
        count: 1,
        capabilities: ['需求分析', '产品规划', '验收标准', '用户故事'],
      },
      {
        roleId: 'tech_architect',
        name: '技术架构师',
        description: '负责技术方案设计和架构决策',
        count: 1,
        capabilities: ['系统架构', '技术选型', '方案设计', '性能优化', '代码审查'],
      },
      {
        roleId: 'test_engineer',
        name: '测试工程师',
        description: '负责测试用例设计和质量保证',
        count: 1,
        capabilities: ['测试设计', '自动化测试', '缺陷管理', '性能测试', '安全测试'],
      },
      {
        roleId: 'project_manager',
        name: '项目经理',
        description: '负责项目进度和风险管理',
        count: 1,
        capabilities: ['项目管理', '进度管控', '风险管理', '团队协调'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{featureName}}功能开发项目',
      descriptionPattern: '完成{{featureName}}功能的完整开发流程，从需求澄清到上线发布',
      acceptanceCriteria: [
        '功能实现完整，符合需求规格',
        '代码质量达标，通过代码审查',
        '测试覆盖率达标，缺陷率可控',
        '文档完整，可维护性好',
        '上线顺利，无重大线上问题',
      ],
      subTasks: [
        {
          id: 'st-requirement-clarify',
          title: '需求澄清与验收标准',
          description: '澄清{{featureName}}的详细需求，定义明确的验收标准',
          role: 'product_planner',
          depends_on: [],
          priority: 'high',
          outputType: 'requirement_spec',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '用户故事完整清晰',
            '验收标准可量化可验证',
            '边界条件和异常场景明确',
            '依赖和约束说明清楚',
          ],
        },
        {
          id: 'st-tech-design',
          title: '技术方案设计',
          description: '设计{{featureName}}的技术实现方案和架构',
          role: 'tech_architect',
          depends_on: ['st-requirement-clarify'],
          priority: 'high',
          outputType: 'tech_design',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '架构设计满足功能和非功能需求',
            '技术选型有充分理由',
            '接口定义清晰完整',
            '性能和安全方案完备',
          ],
        },
        {
          id: 'st-dev-plan',
          title: '开发计划与任务拆分',
          description: '制定{{featureName}}的开发计划和任务分解',
          role: 'project_manager',
          depends_on: ['st-tech-design'],
          priority: 'high',
          outputType: 'dev_plan',
          estimatedDuration: 120,
          acceptanceCriteria: [
            '任务拆解到天粒度',
            '里程碑清晰明确',
            '关键路径识别清楚',
            '资源分配合理',
          ],
        },
        {
          id: 'st-test-plan',
          title: '测试方案设计',
          description: '设计{{featureName}}的测试策略和测试用例',
          role: 'test_engineer',
          depends_on: ['st-requirement-clarify'],
          priority: 'high',
          outputType: 'test_plan',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '测试策略完整',
            '用例覆盖主要功能和边界',
            '测试数据准备方案明确',
            '自动化测试规划清晰',
          ],
        },
        {
          id: 'st-code-review',
          title: '代码实现与审查',
          description: '完成{{featureName}}的代码实现和质量审查',
          role: 'tech_architect',
          depends_on: ['st-dev-plan'],
          priority: 'high',
          outputType: 'code_implementation',
          estimatedDuration: 960,
          acceptanceCriteria: [
            '功能实现完整',
            '代码通过静态检查',
            '完成代码审查',
            '单元测试覆盖率达标',
          ],
        },
        {
          id: 'st-test-execution',
          title: '测试执行与缺陷跟踪',
          description: '执行{{featureName}}的全面测试，跟踪缺陷修复',
          role: 'test_engineer',
          depends_on: ['st-code-review', 'st-test-plan'],
          priority: 'high',
          outputType: 'test_report',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '所有测试用例已执行',
            '严重缺陷全部修复',
            '回归测试通过',
            '测试报告完整',
          ],
        },
        {
          id: 'st-uat',
          title: 'UAT 验收测试',
          description: '组织{{featureName}}的用户验收测试',
          role: 'product_planner',
          depends_on: ['st-test-execution'],
          priority: 'high',
          outputType: 'uat_report',
          estimatedDuration: 240,
          acceptanceCriteria: [
            'UAT 用例全部通过',
            '产品经理签字确认',
            '验收问题已闭环',
            'UAT 报告完整',
          ],
        },
        {
          id: 'st-release',
          title: '发布与上线',
          description: '制定{{featureName}}的发布方案并执行上线',
          role: 'project_manager',
          depends_on: ['st-uat'],
          priority: 'high',
          outputType: 'release_plan',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '发布计划详细可行',
            '回滚方案完备',
            '上线成功无重大问题',
            '发布后监控正常',
          ],
        },
      ],
    },
  },

  // 4. 市场调研分析
  {
    id: 'market_research',
    name: '市场调研分析',
    description: '系统性的市场调研和分析，输出深度洞察和策略建议',
    category: '数据分析',
    estimatedDuration: '1-2 周',
    tags: ['市场调研', '数据分析', '竞品分析', '用户研究', '行业报告'],
    roles: [
      {
        roleId: 'data_analyst',
        name: '数据分析师',
        description: '负责数据收集、分析和洞察提炼',
        count: 1,
        capabilities: ['数据收集', '统计分析', '趋势预测', '数据可视化', '洞察提炼'],
      },
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责市场策略研究和竞争分析',
        count: 1,
        capabilities: ['市场分析', '竞品研究', '营销策略', '行业洞察', '消费者行为'],
      },
      {
        roleId: 'product_planner',
        name: '产品策划师',
        description: '负责用户研究和产品机会识别',
        count: 1,
        capabilities: ['用户研究', '需求分析', '产品机会', '市场定位'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{industry}}市场调研分析报告',
      descriptionPattern: '对{{industry}}行业进行系统性市场调研，输出深度分析报告和策略建议',
      acceptanceCriteria: [
        '市场数据全面可靠',
        '竞争格局分析深入',
        '用户洞察有深度',
        '趋势预判有依据',
        '策略建议可执行',
      ],
      subTasks: [
        {
          id: 'st-research-design',
          title: '调研方案设计',
          description: '设计{{industry}}市场调研的整体方案和研究框架',
          role: 'marketing_specialist',
          depends_on: [],
          priority: 'high',
          outputType: 'research_design',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '研究目标清晰明确',
            '调研方法科学合理',
            '样本设计有代表性',
            '时间进度安排合理',
          ],
        },
        {
          id: 'st-secondary-research',
          title: '案头研究与数据收集',
          description: '收集{{industry}}行业的二手数据和公开信息',
          role: 'data_analyst',
          depends_on: ['st-research-design'],
          priority: 'high',
          outputType: 'data_collection',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '数据来源可靠可追溯',
            '覆盖市场规模、增长、格局等维度',
            '数据时间跨度充足',
            '数据整理规范',
          ],
        },
        {
          id: 'st-competitor-analysis',
          title: '竞品深度分析',
          description: '对{{industry}}主要竞争对手进行深度分析',
          role: 'marketing_specialist',
          depends_on: ['st-secondary-research'],
          priority: 'high',
          outputType: 'competitor_analysis',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '至少分析5个主要竞品',
            '产品、价格、渠道、促销多维分析',
            '竞争优劣势清晰',
            '竞争策略洞察深入',
          ],
        },
        {
          id: 'st-user-research',
          title: '用户调研与洞察',
          description: '调研{{industry}}的目标用户，提炼用户洞察',
          role: 'product_planner',
          depends_on: ['st-research-design'],
          priority: 'high',
          outputType: 'user_insights',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '用户细分清晰',
            '用户画像具体生动',
            '用户痛点和需求明确',
            '洞察有深度有启发',
          ],
        },
        {
          id: 'st-trend-analysis',
          title: '趋势分析与预测',
          description: '分析{{industry}}的发展趋势和未来预测',
          role: 'data_analyst',
          depends_on: ['st-secondary-research'],
          priority: 'medium',
          outputType: 'trend_forecast',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '识别至少3个关键趋势',
            '趋势驱动因素分析到位',
            '有量化的预测数据',
            '不确定性分析充分',
          ],
        },
        {
          id: 'st-swot-analysis',
          title: 'SWOT分析与机会识别',
          description: '进行{{industry}}的SWOT分析，识别市场机会',
          role: 'product_planner',
          depends_on: ['st-competitor-analysis', 'st-user-research', 'st-trend-analysis'],
          priority: 'high',
          outputType: 'swot_analysis',
          estimatedDuration: 240,
          acceptanceCriteria: [
            'SWOT四象限分析完整',
            '机会点识别清晰',
            '威胁应对策略明确',
            '战略方向建议具体',
          ],
        },
        {
          id: 'st-final-report',
          title: '调研报告撰写与汇总',
          description: '撰写{{industry}}市场调研最终报告',
          role: 'data_analyst',
          depends_on: ['st-swot-analysis'],
          priority: 'high',
          outputType: 'final_report',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '报告结构完整逻辑清晰',
            '数据图表呈现专业',
            '结论有数据支撑',
            '建议具体可执行',
          ],
        },
      ],
    },
  },

  // 5. 品牌形象设计
  {
    id: 'brand_design',
    name: '品牌形象设计',
    description: '从品牌策略到视觉设计的完整品牌形象打造',
    category: '内容创作',
    estimatedDuration: '3-4 周',
    tags: ['品牌设计', '视觉设计', 'Logo设计', '品牌策略', 'VI系统'],
    roles: [
      {
        roleId: 'ui_designer',
        name: 'UI设计师',
        description: '负责品牌视觉设计和VI系统设计',
        count: 1,
        capabilities: ['品牌设计', 'Logo设计', 'VI设计', '视觉创意', '平面设计'],
      },
      {
        roleId: 'content_creator',
        name: '内容创作者',
        description: '负责品牌文案和品牌故事创作',
        count: 1,
        capabilities: ['品牌文案', '故事叙述', 'slogan创作', '内容策划', '调性把控'],
      },
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责品牌策略和市场定位',
        count: 1,
        capabilities: ['品牌策略', '市场定位', '竞争分析', '品牌传播', '用户洞察'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{brandName}}品牌形象设计',
      descriptionPattern: '为{{brandName}}打造完整的品牌形象，包含品牌策略、视觉设计和应用系统',
      acceptanceCriteria: [
        '品牌定位清晰独特',
        '视觉识别系统完整',
        '品牌调性统一一致',
        '应用场景覆盖全面',
        '有差异化竞争力',
      ],
      subTasks: [
        {
          id: 'st-brand-strategy',
          title: '品牌策略与定位',
          description: '制定{{brandName}}的品牌战略和市场定位',
          role: 'marketing_specialist',
          depends_on: [],
          priority: 'high',
          outputType: 'brand_strategy',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '品牌愿景和使命明确',
            '目标受众定位精准',
            '品牌核心价值清晰',
            '差异化定位突出',
          ],
        },
        {
          id: 'st-brand-story',
          title: '品牌故事与文案',
          description: '创作{{brandName}}的品牌故事和核心文案',
          role: 'content_creator',
          depends_on: ['st-brand-strategy'],
          priority: 'high',
          outputType: 'brand_copy',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '品牌故事生动有感染力',
            'Slogan简洁有力',
            '品牌调性定义清晰',
            '核心文案体系完整',
          ],
        },
        {
          id: 'st-logo-concept',
          title: 'Logo概念设计',
          description: '设计{{brandName}}的Logo概念方案',
          role: 'ui_designer',
          depends_on: ['st-brand-strategy'],
          priority: 'high',
          outputType: 'logo_concepts',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '提供至少3个不同方向的方案',
            '设计理念阐述清晰',
            '符合品牌定位和调性',
            '有差异化记忆点',
          ],
        },
        {
          id: 'st-logo-finalize',
          title: 'Logo优化定稿',
          description: '基于反馈优化{{brandName}}Logo设计并定稿',
          role: 'ui_designer',
          depends_on: ['st-logo-concept', 'st-brand-story'],
          priority: 'high',
          outputType: 'logo_final',
          estimatedDuration: 240,
          acceptanceCriteria: [
            'Logo最终方案确认',
            '提供标准色和反白版本',
            '提供多种格式源文件',
            '最小使用场景验证',
          ],
        },
        {
          id: 'st-vi-system',
          title: 'VI视觉系统设计',
          description: '设计{{brandName}}的完整VI视觉识别系统',
          role: 'ui_designer',
          depends_on: ['st-logo-finalize'],
          priority: 'high',
          outputType: 'vi_system',
          estimatedDuration: 600,
          acceptanceCriteria: [
            '基础系统完整（色彩、字体、图形）',
            '应用系统覆盖主要场景',
            '使用规范清晰明确',
            '视觉风格统一协调',
          ],
        },
        {
          id: 'st-brand-applications',
          title: '品牌应用设计',
          description: '设计{{brandName}}的主要品牌应用物料',
          role: 'ui_designer',
          depends_on: ['st-vi-system'],
          priority: 'medium',
          outputType: 'brand_applications',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '名片、信纸等办公物料',
            '社交媒体头像和封面',
            '包装设计（如适用）',
            '宣传物料模板',
          ],
        },
        {
          id: 'st-brand-guidelines',
          title: '品牌手册编制',
          description: '编制{{brandName}}的品牌使用规范手册',
          role: 'content_creator',
          depends_on: ['st-brand-applications'],
          priority: 'medium',
          outputType: 'brand_manual',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '品牌理念部分完整',
            '视觉规范清晰易懂',
            '使用示例丰富',
            '格式便于查阅使用',
          ],
        },
      ],
    },
  },
];

// ==================== 宠物行业专用模板 ====================

const PET_INDUSTRY_TEMPLATES: TemplateInput[] = [
  // 1. 宠物新品上市全案
  {
    id: 'pet_product_launch',
    name: '宠物新品上市全案',
    description: '宠物产品从策划到上市的完整营销方案，针对宠物行业特点定制',
    category: '营销策划',
    estimatedDuration: '4-6 周',
    tags: ['宠物', '新品上市', '产品营销', '宠物用品', '品牌推广'],
    isIndustryTemplate: true,
    industry: '宠物行业',
    roles: [
      {
        roleId: 'product_planner',
        name: '产品策划师',
        description: '负责宠物产品定位和卖点提炼',
        count: 1,
        capabilities: ['产品策划', '卖点提炼', '用户研究', '竞品分析', '宠物行业洞察'],
      },
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责宠物产品营销策略和推广执行',
        count: 1,
        capabilities: ['新品营销', '渠道运营', '活动策划', 'KOL合作', '宠物行业营销'],
      },
      {
        roleId: 'content_creator',
        name: '内容创作者',
        description: '负责宠物内容创作和社媒运营',
        count: 2,
        capabilities: ['宠物内容', '短视频脚本', '图文创作', '种草文案', '宠物社群运营'],
      },
      {
        roleId: 'data_analyst',
        name: '数据分析师',
        description: '负责营销效果监测和用户行为分析',
        count: 1,
        capabilities: ['数据分析', '效果追踪', '用户画像', '销售分析', '数据可视化'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{productName}}宠物新品上市全案',
      descriptionPattern: '为{{productName}}宠物产品打造完整的上市营销方案，实现品牌声量和销售转化双增长',
      acceptanceCriteria: [
        '产品定位清晰，卖点突出',
        '上市节奏规划合理',
        '营销渠道覆盖全面',
        '宠物KOL资源到位',
        '销售目标和ROI明确',
      ],
      subTasks: [
        {
          id: 'st-pet-product-positioning',
          title: '宠物产品定位与卖点提炼',
          description: '分析{{productName}}的目标宠物主人画像，提炼核心卖点和差异化优势',
          role: 'product_planner',
          depends_on: [],
          priority: 'high',
          outputType: 'product_positioning',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '目标养宠人群画像清晰',
            '产品核心卖点不少于3个',
            '差异化优势明确',
            '价格策略有竞争力',
          ],
        },
        {
          id: 'st-pet-market-analysis',
          title: '宠物市场与竞品分析',
          description: '研究宠物用品市场格局和主要竞品情况',
          role: 'data_analyst',
          depends_on: [],
          priority: 'high',
          outputType: 'market_analysis',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '宠物细分市场数据清晰',
            'Top竞品分析到位',
            '消费者偏好洞察深入',
            '市场机会点明确',
          ],
        },
        {
          id: 'st-pet-launch-strategy',
          title: '上市营销策略制定',
          description: '制定{{productName}}的整体上市营销策略和节奏规划',
          role: 'marketing_specialist',
          depends_on: ['st-pet-product-positioning', 'st-pet-market-analysis'],
          priority: 'high',
          outputType: 'launch_strategy',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '上市三阶段节奏清晰（预热/爆发/延续）',
            '营销预算分配合理',
            '渠道组合策略明确',
            'KOL/达人规划到位',
          ],
        },
        {
          id: 'st-pet-content-matrix',
          title: '宠物内容矩阵规划',
          description: '规划{{productName}}的多平台内容矩阵和选题方向',
          role: 'content_creator',
          depends_on: ['st-pet-launch-strategy'],
          priority: 'high',
          outputType: 'content_matrix',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '覆盖小红书/抖音/微信等主平台',
            '内容形式多样化（测评/种草/日常）',
            '选题库不少于30个',
            '宠物人设定位清晰',
          ],
        },
        {
          id: 'st-pet-kol-seeding',
          title: '宠物KOL种草策划',
          description: '策划宠物KOL/达人合作方案，执行种草推广',
          role: 'marketing_specialist',
          depends_on: ['st-pet-content-matrix'],
          priority: 'high',
          outputType: 'kol_plan',
          estimatedDuration: 480,
          acceptanceCriteria: [
            'KOL分层策略明确',
            '至少筛选20个合作达人',
            '合作形式和brief清晰',
            '效果追踪机制完善',
          ],
        },
        {
          id: 'st-pet-campaign-creative',
          title: '营销活动创意策划',
          description: '策划{{productName}}上市期间的核心营销活动',
          role: 'content_creator',
          depends_on: ['st-pet-launch-strategy'],
          priority: 'high',
          outputType: 'campaign_creative',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '活动主题有吸引力',
            '活动机制清晰有趣',
            '宠物元素融合自然',
            '传播路径设计完整',
          ],
        },
        {
          id: 'st-pet-ecommerce-setup',
          title: '电商渠道准备',
          description: '准备{{productName}}的电商销售渠道和详情页',
          role: 'product_planner',
          depends_on: ['st-pet-product-positioning'],
          priority: 'high',
          outputType: 'ecommerce_setup',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '产品详情页文案完成',
            '主图/视频脚本规划完成',
            '促销策略明确',
            '客服话术准备到位',
          ],
        },
        {
          id: 'st-pet-launch-execution',
          title: '上市执行与项目管理',
          description: '统筹{{productName}}上市执行，协调各方资源',
          role: 'marketing_specialist',
          depends_on: ['st-pet-kol-seeding', 'st-pet-campaign-creative', 'st-pet-ecommerce-setup'],
          priority: 'high',
          outputType: 'execution_management',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '执行时间表精确到天',
            '各方职责明确',
            '风险预案完整',
            '复盘机制确定',
          ],
        },
        {
          id: 'st-pet-data-tracking',
          title: '数据监测与效果评估',
          description: '建立{{productName}}上市的数据监测体系和效果评估方案',
          role: 'data_analyst',
          depends_on: ['st-pet-launch-execution'],
          priority: 'medium',
          outputType: 'data_tracking',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '核心指标体系完整',
            '数据看板设计完成',
            '周报模板确定',
            '优化迭代机制明确',
          ],
        },
      ],
    },
  },

  // 2. 宠物营销活动策划
  {
    id: 'pet_marketing_campaign',
    name: '宠物营销活动策划',
    description: '宠物品牌营销活动全案策划，包含线上线下联动',
    category: '营销策划',
    estimatedDuration: '2-3 周',
    tags: ['宠物', '营销活动', '活动策划', '用户增长', '品牌活动'],
    isIndustryTemplate: true,
    industry: '宠物行业',
    roles: [
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责活动整体策划和资源协调',
        count: 1,
        capabilities: ['活动策划', '资源整合', '预算管理', '效果追踪', '宠物营销'],
      },
      {
        roleId: 'content_creator',
        name: '内容创作者',
        description: '负责活动创意和内容产出',
        count: 2,
        capabilities: ['创意策划', '文案撰写', '视觉设计', '短视频', '宠物内容'],
      },
      {
        roleId: 'data_analyst',
        name: '数据分析师',
        description: '负责活动数据监测和效果分析',
        count: 1,
        capabilities: ['数据分析', '效果评估', '用户行为', 'A/B测试', '数据报告'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{campaignName}}宠物营销活动策划',
      descriptionPattern: '为{{brandName}}策划{{campaignName}}宠物主题营销活动，提升品牌影响力和用户参与度',
      acceptanceCriteria: [
        '活动主题有宠物特色',
        '玩法新颖有趣',
        '传播路径清晰',
        '预算可控ROI可预期',
        '数据监测完善',
      ],
      subTasks: [
        {
          id: 'st-campaign-theme',
          title: '活动主题与创意策划',
          description: '确定{{campaignName}}的活动主题和核心创意',
          role: 'marketing_specialist',
          depends_on: [],
          priority: 'high',
          outputType: 'campaign_theme',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '主题贴合宠物特性',
            '创意有记忆点和传播性',
            '提供至少3个创意方向',
            '与品牌调性一致',
          ],
        },
        {
          id: 'st-campaign-mechanism',
          title: '活动机制与玩法设计',
          description: '设计{{campaignName}}的活动规则和用户参与路径',
          role: 'marketing_specialist',
          depends_on: ['st-campaign-theme'],
          priority: 'high',
          outputType: 'campaign_mechanism',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '活动规则简单清晰',
            '用户参与门槛低',
            '裂变/分享机制合理',
            '奖励设置有吸引力',
          ],
        },
        {
          id: 'st-campaign-content',
          title: '活动内容物料制作',
          description: '创作{{campaignName}}的活动宣传内容和物料',
          role: 'content_creator',
          depends_on: ['st-campaign-mechanism'],
          priority: 'high',
          outputType: 'campaign_content',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '活动海报/主视觉完成',
            '活动详情页文案完成',
            '短视频脚本至少3条',
            '社媒推文模板齐全',
          ],
        },
        {
          id: 'st-campaign-channels',
          title: '渠道推广策略',
          description: '制定{{campaignName}}的多渠道推广策略',
          role: 'marketing_specialist',
          depends_on: ['st-campaign-mechanism'],
          priority: 'high',
          outputType: 'channel_strategy',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '渠道组合策略明确',
            '宠物KOL合作规划',
            '社群推广方案',
            '付费投放计划',
          ],
        },
        {
          id: 'st-campaign-pet-kol',
          title: '宠物达人合作策划',
          description: '策划宠物KOL/达人参与活动的方案',
          role: 'content_creator',
          depends_on: ['st-campaign-channels'],
          priority: 'high',
          outputType: 'kol_cooperation',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '达人筛选标准明确',
            '合作形式多样化',
            '内容brief清晰',
            '效果追踪机制完善',
          ],
        },
        {
          id: 'st-campaign-data',
          title: '数据监测方案设计',
          description: '设计{{campaignName}}的数据监测和效果评估方案',
          role: 'data_analyst',
          depends_on: ['st-campaign-mechanism'],
          priority: 'medium',
          outputType: 'data_plan',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '核心KPI指标明确',
            '数据埋点方案完整',
            '实时看板设计',
            '复盘报告模板',
          ],
        },
        {
          id: 'st-campaign-execution',
          title: '执行方案与时间表',
          description: '制定{{campaignName}}的详细执行方案和时间节点',
          role: 'marketing_specialist',
          depends_on: ['st-campaign-content', 'st-campaign-pet-kol', 'st-campaign-data'],
          priority: 'high',
          outputType: 'execution_plan',
          estimatedDuration: 180,
          acceptanceCriteria: [
            '时间节点精确到天',
            '各方职责清晰',
            '应急预案完整',
            '预算分配合理',
          ],
        },
      ],
    },
  },

  // 3. 宠物品牌战略规划
  {
    id: 'pet_brand_strategy',
    name: '宠物品牌战略规划',
    description: '宠物品牌长期战略规划，包含品牌定位、发展路径和竞争策略',
    category: '产品开发',
    estimatedDuration: '3-4 周',
    tags: ['宠物', '品牌战略', '市场定位', '竞争策略', '长期规划'],
    isIndustryTemplate: true,
    industry: '宠物行业',
    roles: [
      {
        roleId: 'product_planner',
        name: '产品策划师',
        description: '负责产品战略和品类规划',
        count: 1,
        capabilities: ['产品战略', '品类规划', '用户研究', '竞品分析', '宠物行业洞察'],
      },
      {
        roleId: 'marketing_specialist',
        name: '营销专家',
        description: '负责品牌战略和营销策略',
        count: 1,
        capabilities: ['品牌战略', '市场定位', '竞争策略', '营销规划', '宠物品牌'],
      },
      {
        roleId: 'project_manager',
        name: '项目经理',
        description: '负责战略落地规划和项目管理',
        count: 1,
        capabilities: ['战略规划', '项目管理', '资源协调', '进度管控', '风险管理'],
      },
    ],
    taskTemplate: {
      titlePattern: '{{brandName}}宠物品牌战略规划',
      descriptionPattern: '为{{brandName}}制定3年品牌战略规划，明确发展方向和实施路径',
      acceptanceCriteria: [
        '品牌愿景清晰',
        '市场定位精准',
        '竞争策略明确',
        '发展路径可落地',
        '财务模型合理',
      ],
      subTasks: [
        {
          id: 'st-pet-industry-analysis',
          title: '宠物行业深度分析',
          description: '深入分析宠物行业现状、趋势和竞争格局',
          role: 'marketing_specialist',
          depends_on: [],
          priority: 'high',
          outputType: 'industry_analysis',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '行业规模和增长预测',
            '细分赛道分析',
            '政策法规影响',
            '技术发展趋势',
          ],
        },
        {
          id: 'st-pet-competitor-map',
          title: '竞争格局与对标分析',
          description: '绘制宠物行业竞争格局，深度分析主要竞品',
          role: 'product_planner',
          depends_on: ['st-pet-industry-analysis'],
          priority: 'high',
          outputType: 'competitor_map',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '竞争格局图谱清晰',
            '核心竞品深度分析',
            '成功/失败案例研究',
            '差异化机会识别',
          ],
        },
        {
          id: 'st-pet-user-insight',
          title: '宠物主洞察与用户分层',
          description: '深入洞察宠物主人群特征和消费行为',
          role: 'product_planner',
          depends_on: [],
          priority: 'high',
          outputType: 'user_insight',
          estimatedDuration: 480,
          acceptanceCriteria: [
            '宠物主人群分层清晰',
            '消费行为分析深入',
            '未满足需求明确',
            '用户画像具体生动',
          ],
        },
        {
          id: 'st-pet-brand-positioning',
          title: '品牌定位与价值主张',
          description: '确定{{brandName}}的品牌定位和核心价值主张',
          role: 'marketing_specialist',
          depends_on: ['st-pet-competitor-map', 'st-pet-user-insight'],
          priority: 'high',
          outputType: 'brand_positioning',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '品牌定位清晰独特',
            '核心价值主张明确',
            '品牌人格化设定',
            '差异化优势突出',
          ],
        },
        {
          id: 'st-pet-product-strategy',
          title: '产品战略与品类规划',
          description: '制定{{brandName}}的产品战略和品类拓展路径',
          role: 'product_planner',
          depends_on: ['st-pet-brand-positioning'],
          priority: 'high',
          outputType: 'product_strategy',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '产品矩阵规划清晰',
            '品类拓展路径明确',
            '产品迭代路线图',
            '创新产品储备',
          ],
        },
        {
          id: 'st-pet-marketing-strategy',
          title: '营销战略与渠道规划',
          description: '制定{{brandName}}的营销战略和渠道布局',
          role: 'marketing_specialist',
          depends_on: ['st-pet-brand-positioning'],
          priority: 'high',
          outputType: 'marketing_strategy',
          estimatedDuration: 360,
          acceptanceCriteria: [
            '营销战略方向明确',
            '渠道布局策略清晰',
            '品牌传播策略',
            '用户增长策略',
          ],
        },
        {
          id: 'st-pet-roadmap',
          title: '3年发展路线图',
          description: '制定{{brandName}}未来3年的发展路线图和里程碑',
          role: 'project_manager',
          depends_on: ['st-pet-product-strategy', 'st-pet-marketing-strategy'],
          priority: 'high',
          outputType: 'roadmap',
          estimatedDuration: 300,
          acceptanceCriteria: [
            '年度目标清晰可衡量',
            '关键里程碑明确',
            '资源需求评估',
            '风险识别与应对',
          ],
        },
        {
          id: 'st-pet-financial-model',
          title: '财务预测与投入规划',
          description: '建立{{brandName}}的财务预测模型和投入产出规划',
          role: 'project_manager',
          depends_on: ['st-pet-roadmap'],
          priority: 'medium',
          outputType: 'financial_model',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '收入预测模型合理',
            '成本结构清晰',
            '投入产出比分析',
            '盈亏平衡点测算',
          ],
        },
        {
          id: 'st-pet-strategy-report',
          title: '战略报告撰写与汇报',
          description: '撰写完整的品牌战略规划报告',
          role: 'marketing_specialist',
          depends_on: ['st-pet-financial-model'],
          priority: 'high',
          outputType: 'strategy_report',
          estimatedDuration: 240,
          acceptanceCriteria: [
            '报告结构完整',
            '数据支撑充分',
            '战略逻辑清晰',
            '落地性强',
          ],
        },
      ],
    },
  },
];

// ==================== CollaborationTemplateManager 类 ====================

/**
 * 协作模板管理器
 *
 * 提供模板的查询、实例化、推荐等功能
 */
export class CollaborationTemplateManager {
  private templates: Map<string, CollaborationTemplate>;

  constructor() {
    this.templates = new Map();
    this.loadBuiltinTemplates();
  }

  /**
   * 加载内置模板
   */
  private loadBuiltinTemplates(): void {
    const allTemplates = [...BUILTIN_TEMPLATES, ...PET_INDUSTRY_TEMPLATES];
    for (const template of allTemplates) {
      const enrichedTemplate = enrichWithLegacyFields(template);
      this.templates.set(template.id, enrichedTemplate);
    }
  }

  /**
   * 获取单个模板
   */
  getTemplate(id: string): CollaborationTemplate | undefined {
    return this.templates.get(id);
  }

  /**
   * 列出模板
   * @param category 可选，按分类筛选
   */
  listTemplates(category?: string): CollaborationTemplate[] {
    const allTemplates = Array.from(this.templates.values());

    if (category) {
      return allTemplates.filter(t => t.category === category);
    }

    return allTemplates;
  }

  /**
   * 获取所有分类
   */
  getCategories(): string[] {
    const categories = new Set<string>();
    for (const template of this.templates.values()) {
      categories.add(template.category);
    }
    return Array.from(categories).sort();
  }

  /**
   * 实例化模板
   * 替换模板中的变量，生成可执行的任务结构
   */
  instantiateTemplate(
    templateId: string,
    options: TemplateInstantiateOptions
  ): InstantiatedTask | null {
    const template = this.templates.get(templateId);
    if (!template) return null;

    const { variables, taskIdPrefix = 'task' } = options;

    const replaceVariables = (text: string): string => {
      let result = text;
      for (const [key, value] of Object.entries(variables)) {
        const pattern = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
        result = result.replace(pattern, value);
      }
      return result;
    };

    const idCounter: Record<string, number> = {};
    const generateSubTaskId = (originalId: string): string => {
      if (!idCounter[originalId]) {
        idCounter[originalId] = 0;
      }
      idCounter[originalId]++;
      return `${taskIdPrefix}-${originalId}-${Date.now()}-${idCounter[originalId]}`;
    };

    const idMapping = new Map<string, string>();
    const subTasks = template.taskTemplate.subTasks.map(st => {
      const newId = generateSubTaskId(st.id);
      idMapping.set(st.id, newId);
      return { ...st, newId };
    });

    const instantiatedSubTasks: InstantiatedSubTask[] = subTasks.map(st => ({
      id: st.newId,
      title: replaceVariables(st.title),
      description: replaceVariables(st.description),
      role: st.role,
      depends_on: st.depends_on.map(depId => idMapping.get(depId) || depId),
      priority: st.priority,
      outputType: st.outputType,
      acceptanceCriteria: st.acceptanceCriteria.map(c => replaceVariables(c)),
      estimatedDuration: st.estimatedDuration,
    }));

    return {
      title: replaceVariables(template.taskTemplate.titlePattern),
      description: replaceVariables(template.taskTemplate.descriptionPattern),
      subTasks: instantiatedSubTasks,
      acceptanceCriteria: template.taskTemplate.acceptanceCriteria.map(c => replaceVariables(c)),
      templateId: template.id,
      templateName: template.name,
    };
  }

  /**
   * 根据任务描述推荐模板
   * 使用关键词匹配算法
   */
  recommendTemplates(taskDescription: string): TemplateRecommendation[] {
    const lowerDesc = taskDescription.toLowerCase();

    const keywordWeights: Record<string, Record<string, string[]>> = {
      product_planning: {
        high: ['产品策划', '产品规划', 'prd', '需求分析', '功能设计', '原型设计', '产品方案'],
        medium: ['产品', '策划', '设计', '需求', '功能'],
      },
      content_marketing: {
        high: ['内容营销', '内容运营', '新媒体营销', '社媒运营', '内容种草', '品牌传播'],
        medium: ['内容', '营销', '文案', '推广', '社交媒体', '小红书', '抖音'],
      },
      feature_development: {
        high: ['功能开发', '需求开发', '技术开发', '迭代开发', '功能实现', '代码开发'],
        medium: ['开发', '功能', '技术', '测试', '上线', '迭代'],
      },
      market_research: {
        high: ['市场调研', '市场分析', '竞品分析', '行业研究', '市场研究', '用户调研'],
        medium: ['调研', '分析', '研究', '市场', '数据', '报告'],
      },
      brand_design: {
        high: ['品牌设计', 'vi设计', 'logo设计', '品牌形象', '视觉设计', '品牌升级'],
        medium: ['品牌', '设计', '视觉', 'logo', 'vi', '平面设计'],
      },
      pet_product_launch: {
        high: ['宠物新品', '宠物产品上市', '宠物用品推广', '宠物食品上市', '宠物新品发布'],
        medium: ['宠物', '新品', '上市', '宠物用品', '宠物食品', '宠物玩具'],
      },
      pet_marketing_campaign: {
        high: ['宠物活动', '宠物营销活动', '萌宠活动', '宠物节日', '宠物主题活动'],
        medium: ['宠物', '活动', '营销活动', '萌宠', '铲屎官', '毛孩子'],
      },
      pet_brand_strategy: {
        high: ['宠物品牌战略', '宠物品牌规划', '宠物品牌定位', '宠物行业战略'],
        medium: ['宠物', '品牌战略', '战略规划', '宠物行业', '长期规划'],
      },
    };

    const recommendations: TemplateRecommendation[] = [];

    for (const template of this.templates.values()) {
      let score = 0;
      const matchedKeywords: string[] = [];

      const weights = keywordWeights[template.id];
      if (weights) {
        for (const kw of weights.high) {
          if (lowerDesc.includes(kw.toLowerCase())) {
            score += 15;
            matchedKeywords.push(kw);
          }
        }
        for (const kw of weights.medium) {
          if (lowerDesc.includes(kw.toLowerCase())) {
            score += 8;
            matchedKeywords.push(kw);
          }
        }
      }

      for (const tag of template.tags) {
        if (lowerDesc.includes(tag.toLowerCase())) {
          score += 5;
          if (!matchedKeywords.includes(tag)) {
            matchedKeywords.push(tag);
          }
        }
      }

      if (lowerDesc.includes(template.name.toLowerCase())) {
        score += 20;
        matchedKeywords.push(template.name);
      }

      if (score > 0) {
        score = Math.min(score, 100);
        recommendations.push({
          template,
          matchScore: score,
          matchedKeywords: [...new Set(matchedKeywords)],
        });
      }
    }

    recommendations.sort((a, b) => b.matchScore - a.matchScore);

    return recommendations;
  }

  /**
   * 获取宠物行业专用模板
   */
  getPetIndustryTemplates(): CollaborationTemplate[] {
    return Array.from(this.templates.values()).filter(
      t => t.isIndustryTemplate && t.industry === '宠物行业'
    );
  }

  /**
   * 获取通用模板（非行业专用）
   */
  getGenericTemplates(): CollaborationTemplate[] {
    return Array.from(this.templates.values()).filter(t => !t.isIndustryTemplate);
  }

  /**
   * 按行业获取模板
   */
  getIndustryTemplates(industry: string): CollaborationTemplate[] {
    return Array.from(this.templates.values()).filter(
      t => t.isIndustryTemplate && t.industry === industry
    );
  }

  /**
   * 获取所有行业
   */
  getIndustries(): string[] {
    const industries = new Set<string>();
    for (const template of this.templates.values()) {
      if (template.isIndustryTemplate && template.industry) {
        industries.add(template.industry);
      }
    }
    return Array.from(industries).sort();
  }

  /**
   * 搜索模板
   */
  searchTemplates(keyword: string): CollaborationTemplate[] {
    const lowerKeyword = keyword.toLowerCase();
    return Array.from(this.templates.values()).filter(t => {
      return (
        t.name.toLowerCase().includes(lowerKeyword) ||
        t.description.toLowerCase().includes(lowerKeyword) ||
        t.tags.some(tag => tag.toLowerCase().includes(lowerKeyword)) ||
        t.category.toLowerCase().includes(lowerKeyword)
      );
    });
  }

  /**
   * 获取模板统计信息
   */
  getStats(): {
    total: number;
    categories: string[];
    industries: string[];
    genericCount: number;
    industryCount: number;
  } {
    const generic = this.getGenericTemplates();
    const industry = Array.from(this.templates.values()).filter(t => t.isIndustryTemplate);

    return {
      total: this.templates.size,
      categories: this.getCategories(),
      industries: this.getIndustries(),
      genericCount: generic.length,
      industryCount: industry.length,
    };
  }
}

// ==================== 单例和便捷函数 ====================

let defaultManager: CollaborationTemplateManager | null = null;

/**
 * 获取模板管理器单例
 */
export function getTemplateManager(): CollaborationTemplateManager {
  if (!defaultManager) {
    defaultManager = new CollaborationTemplateManager();
  }
  return defaultManager;
}

/**
 * 便捷函数：获取模板
 */
export function getTemplate(id: string): CollaborationTemplate | undefined {
  return getTemplateManager().getTemplate(id);
}

/**
 * 便捷函数：列出模板
 */
export function listTemplates(category?: string): CollaborationTemplate[] {
  return getTemplateManager().listTemplates(category);
}

/**
 * 便捷函数：实例化模板
 */
export function instantiateTemplate(
  templateId: string,
  options: TemplateInstantiateOptions
): InstantiatedTask | null {
  return getTemplateManager().instantiateTemplate(templateId, options);
}

/**
 * 便捷函数：推荐模板
 */
export function recommendTemplates(taskDescription: string): TemplateRecommendation[] {
  return getTemplateManager().recommendTemplates(taskDescription);
}

/**
 * 便捷函数：获取宠物行业模板
 */
export function getPetIndustryTemplates(): CollaborationTemplate[] {
  return getTemplateManager().getPetIndustryTemplates();
}

// ==================== 导出常量（向后兼容） ====================

function enrichWithLegacyFields(template: TemplateInput): CollaborationTemplate {
  const iconMap: Record<string, string> = {
    '产品开发': '📦',
    '营销策划': '📣',
    '数据分析': '📊',
    '内容创作': '🎨',
  };

  const roleNameMap = new Map<string, string>();
  for (const role of template.roles) {
    roleNameMap.set(role.roleId, role.name);
  }

  const roles: TemplateRole[] = template.roles.map(role => ({
    roleId: role.roleId,
    name: role.name,
    agentRole: role.roleId,
    description: role.description,
    count: role.count,
    prompt: `你是${role.name}，负责${role.description}。核心能力：${role.capabilities.join('、')}。`,
    capabilities: [...role.capabilities],
  }));

  const flow: CollaborationFlowStep[] = template.taskTemplate.subTasks.map((st, index) => ({
    step: index + 1,
    role: roleNameMap.get(st.role) || st.role,
    action: st.title,
    inputFrom: st.depends_on
      .map(depId => {
        const depTask = template.taskTemplate.subTasks.find(t => t.id === depId);
        return depTask ? roleNameMap.get(depTask.role) || depTask.role : undefined;
      })
      .filter(Boolean) as string[],
  }));

  return {
    id: template.id,
    name: template.name,
    description: template.description,
    category: template.category,
    estimatedDuration: template.estimatedDuration,
    tags: [...template.tags],
    isIndustryTemplate: template.isIndustryTemplate,
    industry: template.industry,
    roles,
    taskTemplate: template.taskTemplate,
    icon: iconMap[template.category] || '📋',
    flow,
    outputFormat: template.description,
  };
}

export const COLLABORATION_TEMPLATES: Record<string, CollaborationTemplate> = {};

const allTemplates = [...BUILTIN_TEMPLATES, ...PET_INDUSTRY_TEMPLATES];
for (const t of allTemplates) {
  COLLABORATION_TEMPLATES[t.id] = enrichWithLegacyFields(t);
}

// ==================== 向后兼容导出 ====================

export function getAllTemplates(): CollaborationTemplate[] {
  return getTemplateManager().listTemplates();
}

export function getTemplateById(id: string): CollaborationTemplate | undefined {
  return getTemplateManager().getTemplate(id);
}

export function recommendTemplate(taskDescription: string): CollaborationTemplate[] {
  return getTemplateManager()
    .recommendTemplates(taskDescription)
    .map(r => r.template);
}

export function getTemplateRoles(templateId: string): TemplateRole[] {
  const template = getTemplateManager().getTemplate(templateId);
  return template ? template.roles : [];
}

export function getTemplateFlow(templateId: string): CollaborationFlowStep[] {
  const template = getTemplateManager().getTemplate(templateId);
  if (!template) return [];

  return template.taskTemplate.subTasks.map((st, index) => ({
    step: index + 1,
    role: st.role,
    action: st.title,
    inputFrom: st.depends_on.map(depId => {
      const depTask = template.taskTemplate.subTasks.find(t => t.id === depId);
      return depTask?.role || '';
    }).filter(Boolean),
  }));
}

export function getRolePrompt(templateId: string, roleName: string): string | undefined {
  const template = getTemplateManager().getTemplate(templateId);
  if (!template) return undefined;
  const role = template.roles.find(r => r.name === roleName || r.roleId === roleName);
  return role ? `你是${role.name}，负责${role.description}` : undefined;
}

export function getRoleCapabilities(templateId: string, roleName: string): string[] {
  const template = getTemplateManager().getTemplate(templateId);
  if (!template) return [];
  const role = template.roles.find(r => r.name === roleName || r.roleId === roleName);
  return role?.capabilities || [];
}

export type {
  CollaborationTemplate as LegacyCollaborationTemplate,
  TemplateRole as LegacyTemplateRole,
};

export default CollaborationTemplateManager;
