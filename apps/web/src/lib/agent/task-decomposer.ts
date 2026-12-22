/**
 * 任务拆解器
 *
 * 提供多策略任务拆解功能，支持模板匹配优先、LLM拆解、规则兜底三级策略
 */

import {
  COLLABORATION_TEMPLATES,
  recommendTemplate,
  getTemplateById,
  type CollaborationTemplate,
  type CollaborationTemplateRole,
  type CollaborationFlowStep,
} from './collaboration-templates';

// ==================== 类型定义 ====================

/**
 * 拆解策略
 */
export type DecompositionStrategy = 'template' | 'llm' | 'rule';

/**
 * 子任务优先级
 */
export type SubTaskPriority = 'low' | 'medium' | 'high' | 'urgent';

/**
 * 子任务输出类型
 */
export type OutputType = 'document' | 'code' | 'analysis' | 'design' | 'report' | 'plan' | 'other';

/**
 * 子任务数据结构
 */
export interface DecomposedSubTask {
  /** 子任务 ID */
  id: string;
  /** 子任务标题 */
  title: string;
  /** 子任务描述 */
  description: string;
  /** 负责角色 */
  role: string;
  /** 需要的能力列表 */
  capabilities: string[];
  /** 依赖的子任务 ID 列表 */
  depends_on: string[];
  /** 优先级 */
  priority: SubTaskPriority;
  /** 预计时长（分钟） */
  estimatedDuration: number;
  /** 需要的工具列表 */
  tools: string[];
  /** 输出类型 */
  outputType: OutputType;
  /** 验收标准列表 */
  acceptanceCriteria: string[];
}

/**
 * 拆解结果
 */
export interface DecompositionResult {
  /** 原始任务描述 */
  originalTask: string;
  /** 使用的策略 */
  strategy: DecompositionStrategy;
  /** 匹配的模板 ID（如果使用模板策略） */
  templateId?: string;
  /** 子任务列表 */
  subTasks: DecomposedSubTask[];
  /** 拆解理由 */
  rationale: string;
  /** 质量检查结果 */
  qualityCheck: QualityCheckResult;
  /** 拆解时间 */
  timestamp: string;
}

/**
 * 质量检查结果
 */
export interface QualityCheckResult {
  /** 是否通过检查 */
  passed: boolean;
  /** DAG 环检测结果 */
  dagCheck: {
    passed: boolean;
    cycles: string[][];
  };
  /** 依赖完整性检查结果 */
  dependencyCheck: {
    passed: boolean;
    missingDependencies: string[];
  };
  /** 验收标准检查结果 */
  acceptanceCriteriaCheck: {
    passed: boolean;
    tasksWithoutCriteria: string[];
  };
  /** 问题列表 */
  issues: string[];
  /** 警告列表 */
  warnings: string[];
}

/**
 * 流式拆解事件类型
 */
export type StreamEventType =
  | 'start'
  | 'strategy_selected'
  | 'template_matched'
  | 'subtask_generated'
  | 'quality_check_start'
  | 'quality_check_result'
  | 'complete'
  | 'error';

/**
 * 流式拆解事件
 */
export interface DecompositionStreamEvent {
  /** 事件类型 */
  type: StreamEventType;
  /** 事件数据 */
  data?: unknown;
  /** 事件时间 */
  timestamp: string;
}

/**
 * LLM 拆解接口
 */
export interface LLMDecomposer {
  decompose(task: string): Promise<DecomposedSubTask[]>;
  decomposeStream?(task: string): AsyncGenerator<DecomposedSubTask>;
}

// ==================== 常量定义 ====================

/**
 * 默认工具映射
 */
const DEFAULT_TOOLS: Record<string, string[]> = {
  ideation: ['web-search', 'brainstorming'],
  writer: ['document-editor', 'text-generation'],
  reviewer: ['text-analysis', 'fact-checker'],
  formatter: ['format-converter', 'document-editor'],
  researcher: ['web-search', 'data-collection'],
  analyst: ['data-analysis', 'chart-visualization'],
  'report-writer': ['document-editor', 'report-generator'],
  pm: ['prd-generator', 'user-story-tool'],
  architect: ['architecture-tool', 'system-designer'],
  developer: ['code-editor', 'debugger', 'version-control'],
  tester: ['test-framework', 'bug-tracker'],
  'data-engineer': ['etl-tool', 'data-cleaner'],
  'data-analyst': ['statistics-tool', 'modeling-tool'],
  'visualization-engineer': ['chart-library', 'dashboard-builder'],
  'project-manager': ['project-planner', 'gantt-chart'],
  'execution-assistant': ['task-tracker', 'progress-reporter'],
  monitor: ['monitoring-tool', 'alert-system'],
};

/**
 * 默认输出类型映射
 */
const DEFAULT_OUTPUT_TYPES: Record<string, OutputType> = {
  ideation: 'plan',
  writer: 'document',
  reviewer: 'report',
  formatter: 'document',
  researcher: 'analysis',
  analyst: 'analysis',
  'report-writer': 'report',
  pm: 'document',
  architect: 'design',
  developer: 'code',
  tester: 'report',
  'data-engineer': 'other',
  'data-analyst': 'analysis',
  'visualization-engineer': 'report',
  'project-manager': 'plan',
  'execution-assistant': 'report',
  monitor: 'report',
};

/**
 * 规则引擎关键词映射
 */
const RULE_KEYWORDS: Record<string, { role: string; capabilities: string[]; keywords: string[] }> = {
  content: {
    role: 'writer',
    capabilities: ['文案撰写', '内容创作'],
    keywords: ['内容', '文章', '文案', '写作', '博客', '公众号'],
  },
  research: {
    role: 'researcher',
    capabilities: ['信息检索', '研究分析'],
    keywords: ['研究', '调研', '分析', '报告', '调查'],
  },
  development: {
    role: 'developer',
    capabilities: ['代码实现', '功能开发'],
    keywords: ['开发', '代码', '功能', '系统', '软件', '编程'],
  },
  design: {
    role: 'architect',
    capabilities: ['架构设计', '方案设计'],
    keywords: ['设计', '架构', '方案', '技术选型'],
  },
  data: {
    role: 'data-analyst',
    capabilities: ['数据分析', '统计建模'],
    keywords: ['数据', '统计', '可视化', '图表', '报表'],
  },
  planning: {
    role: 'project-manager',
    capabilities: ['项目规划', '任务分解'],
    keywords: ['项目', '规划', '计划', '排期', '里程碑'],
  },
  review: {
    role: 'reviewer',
    capabilities: ['质量审核', '内容校对'],
    keywords: ['审核', '校对', '评审', '检查', '质量'],
  },
  testing: {
    role: 'tester',
    capabilities: ['测试设计', '质量保证'],
    keywords: ['测试', '用例', '缺陷', 'bug', '验证'],
  },
};

// ==================== TaskDecomposer 类 ====================

/**
 * 任务拆解器
 *
 * 支持三种拆解策略，按优先级依次尝试：
 * 1. 模板匹配优先 - 使用预定义的协作模板
 * 2. LLM拆解 - 使用大语言模型智能拆解
 * 3. 规则兜底 - 基于关键词的规则引擎拆解
 */
export class TaskDecomposer {
  private llmDecomposer: LLMDecomposer | null = null;
  private taskCounter = 0;

  constructor(llmDecomposer?: LLMDecomposer) {
    if (llmDecomposer) {
      this.llmDecomposer = llmDecomposer;
    }
  }

  // ==================== 公共方法 ====================

  /**
   * 拆解任务（完整结果）
   */
  async decompose(task: string): Promise<DecompositionResult> {
    const startTime = Date.now();

    if (!task || task.trim().length === 0) {
      throw new Error('Task description cannot be empty');
    }

    // 策略1：模板匹配优先
    const templateResult = this.tryTemplateMatch(task);
    if (templateResult) {
      const qualityCheck = this.performQualityCheck(templateResult.subTasks);
      return {
        originalTask: task,
        strategy: 'template',
        templateId: templateResult.templateId,
        subTasks: templateResult.subTasks,
        rationale: `使用模板 "${templateResult.templateName}" 进行任务拆解，共生成 ${templateResult.subTasks.length} 个子任务`,
        qualityCheck,
        timestamp: new Date().toISOString(),
      };
    }

    // 策略2：LLM拆解
    if (this.llmDecomposer) {
      try {
        const llmSubTasks = await this.llmDecomposer.decompose(task);
        if (llmSubTasks && llmSubTasks.length > 0) {
          const qualityCheck = this.performQualityCheck(llmSubTasks);
          return {
            originalTask: task,
            strategy: 'llm',
            subTasks: llmSubTasks,
            rationale: `使用 LLM 进行任务拆解，共生成 ${llmSubTasks.length} 个子任务`,
            qualityCheck,
            timestamp: new Date().toISOString(),
          };
        }
      } catch (error) {
        console.warn('LLM decomposition failed, falling back to rule-based:', error);
      }
    }

    // 策略3：规则兜底
    const ruleSubTasks = this.ruleBasedDecompose(task);
    const qualityCheck = this.performQualityCheck(ruleSubTasks);

    return {
      originalTask: task,
      strategy: 'rule',
      subTasks: ruleSubTasks,
      rationale: `使用规则引擎进行任务拆解，共生成 ${ruleSubTasks.length} 个子任务`,
      qualityCheck,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 流式拆解任务
   */
  async *decomposeStream(task: string): AsyncGenerator<DecompositionStreamEvent> {
    const startTime = Date.now();

    if (!task || task.trim().length === 0) {
      yield this.createStreamEvent('error', { message: 'Task description cannot be empty' });
      return;
    }

    yield this.createStreamEvent('start', { task });

    try {
      // 策略1：模板匹配优先
      const templateResult = this.tryTemplateMatch(task);
      if (templateResult) {
        yield this.createStreamEvent('strategy_selected', { strategy: 'template' });
        yield this.createStreamEvent('template_matched', {
          templateId: templateResult.templateId,
          templateName: templateResult.templateName,
        });

        for (const subTask of templateResult.subTasks) {
          yield this.createStreamEvent('subtask_generated', { subTask });
          await this.delay(50);
        }

        yield this.createStreamEvent('quality_check_start');
        const qualityCheck = this.performQualityCheck(templateResult.subTasks);
        yield this.createStreamEvent('quality_check_result', { qualityCheck });

        yield this.createStreamEvent('complete', {
          originalTask: task,
          strategy: 'template',
          templateId: templateResult.templateId,
          subTasks: templateResult.subTasks,
          rationale: `使用模板 "${templateResult.templateName}" 进行任务拆解，共生成 ${templateResult.subTasks.length} 个子任务`,
          qualityCheck,
          timestamp: new Date().toISOString(),
          duration: Date.now() - startTime,
        });
        return;
      }

      // 策略2：LLM拆解（流式）
      if (this.llmDecomposer?.decomposeStream) {
        try {
          yield this.createStreamEvent('strategy_selected', { strategy: 'llm' });

          const llmSubTasks: DecomposedSubTask[] = [];
          for await (const subTask of this.llmDecomposer.decomposeStream(task)) {
            llmSubTasks.push(subTask);
            yield this.createStreamEvent('subtask_generated', { subTask });
          }

          if (llmSubTasks.length > 0) {
            yield this.createStreamEvent('quality_check_start');
            const qualityCheck = this.performQualityCheck(llmSubTasks);
            yield this.createStreamEvent('quality_check_result', { qualityCheck });

            yield this.createStreamEvent('complete', {
              originalTask: task,
              strategy: 'llm',
              subTasks: llmSubTasks,
              rationale: `使用 LLM 进行任务拆解，共生成 ${llmSubTasks.length} 个子任务`,
              qualityCheck,
              timestamp: new Date().toISOString(),
              duration: Date.now() - startTime,
            });
            return;
          }
        } catch (error) {
          console.warn('LLM stream decomposition failed, falling back to rule-based:', error);
        }
      }

      // 策略3：规则兜底
      yield this.createStreamEvent('strategy_selected', { strategy: 'rule' });

      const ruleSubTasks = this.ruleBasedDecompose(task);
      for (const subTask of ruleSubTasks) {
        yield this.createStreamEvent('subtask_generated', { subTask });
        await this.delay(50);
      }

      yield this.createStreamEvent('quality_check_start');
      const qualityCheck = this.performQualityCheck(ruleSubTasks);
      yield this.createStreamEvent('quality_check_result', { qualityCheck });

      yield this.createStreamEvent('complete', {
        originalTask: task,
        strategy: 'rule',
        subTasks: ruleSubTasks,
        rationale: `使用规则引擎进行任务拆解，共生成 ${ruleSubTasks.length} 个子任务`,
        qualityCheck,
        timestamp: new Date().toISOString(),
        duration: Date.now() - startTime,
      });
    } catch (error) {
      yield this.createStreamEvent('error', {
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  /**
   * 执行质量检查
   */
  performQualityCheck(subTasks: DecomposedSubTask[]): QualityCheckResult {
    const issues: string[] = [];
    const warnings: string[] = [];

    // DAG 环检测
    const dagCheck = this.detectCycles(subTasks);
    if (!dagCheck.passed) {
      issues.push(`检测到 ${dagCheck.cycles.length} 个依赖环`);
      dagCheck.cycles.forEach((cycle, i) => {
        issues.push(`  环 ${i + 1}: ${cycle.join(' → ')}`);
      });
    }

    // 依赖完整性检查
    const dependencyCheck = this.checkDependencyIntegrity(subTasks);
    if (!dependencyCheck.passed) {
      issues.push(`存在 ${dependencyCheck.missingDependencies.length} 个缺失的依赖`);
      warnings.push(`缺失的依赖 ID: ${dependencyCheck.missingDependencies.join(', ')}`);
    }

    // 验收标准检查
    const acceptanceCheck = this.checkAcceptanceCriteria(subTasks);
    if (!acceptanceCheck.passed) {
      warnings.push(`有 ${acceptanceCheck.tasksWithoutCriteria.length} 个子任务缺少验收标准`);
    }

    // 其他检查
    if (subTasks.length === 0) {
      issues.push('子任务列表为空');
    }

    if (subTasks.length > 20) {
      warnings.push(`子任务数量较多（${subTasks.length}个），建议进一步合并或分层`);
    }

    const passed = issues.length === 0;

    return {
      passed,
      dagCheck,
      dependencyCheck,
      acceptanceCriteriaCheck: acceptanceCheck,
      issues,
      warnings,
    };
  }

  // ==================== 策略实现 ====================

  /**
   * 尝试模板匹配
   */
  private tryTemplateMatch(task: string): {
    templateId: string;
    templateName: string;
    subTasks: DecomposedSubTask[];
  } | null {
    const templates = recommendTemplate(task);

    if (templates.length === 0) {
      return null;
    }

    // 使用匹配度最高的模板
    const bestTemplate = templates[0];
    const subTasks = this.convertTemplateToSubTasks(bestTemplate, task);

    return {
      templateId: bestTemplate.id,
      templateName: bestTemplate.name,
      subTasks,
    };
  }

  /**
   * 将模板转换为子任务列表
   */
  private convertTemplateToSubTasks(
    template: CollaborationTemplate,
    originalTask: string
  ): DecomposedSubTask[] {
    const subTasks: DecomposedSubTask[] = [];
    const roleMap = new Map<string, CollaborationTemplateRole>();

    // 建立角色映射
    for (const role of template.roles) {
      roleMap.set(role.name, role);
    }

    // 根据流程步骤生成子任务
    for (const step of template.flow) {
      const role = roleMap.get(step.role);
      if (!role) continue;

      const taskId = this.generateTaskId();
      const depends_on: string[] = [];

      // 从 inputFrom 推导依赖
      if (step.inputFrom && step.inputFrom.length > 0) {
        for (const inputRole of step.inputFrom) {
          // 找到该角色最近的前序步骤
          const prevStep = template.flow
            .slice(0, template.flow.indexOf(step))
            .reverse()
            .find(s => s.role === inputRole);
          if (prevStep) {
            const prevTaskIndex = template.flow.indexOf(prevStep);
            const prevTaskId = subTasks[prevTaskIndex]?.id;
            if (prevTaskId && !depends_on.includes(prevTaskId)) {
              depends_on.push(prevTaskId);
            }
          }
        }
      }

      // 根据步骤位置确定优先级
      let priority: SubTaskPriority = 'medium';
      if (step.step <= 2) priority = 'high';
      if (step.step === template.flow.length) priority = 'high';

      // 获取工具和输出类型
      const tools = DEFAULT_TOOLS[role.agentRole] || [];
      const outputType = DEFAULT_OUTPUT_TYPES[role.agentRole] || 'other';

      // 生成验收标准
      const acceptanceCriteria = this.generateAcceptanceCriteria(
        role.agentRole,
        step.action,
        originalTask
      );

      // 估算时长（基于步骤复杂度）
      const baseDuration = 30;
      const estimatedDuration = baseDuration + step.step * 10;

      subTasks.push({
        id: taskId,
        title: `${step.step}. ${step.action}`,
        description: `角色：${role.name}\n职责：${role.description}\n任务：${step.action}`,
        role: role.agentRole,
        capabilities: [...role.capabilities],
        depends_on,
        priority,
        estimatedDuration,
        tools,
        outputType,
        acceptanceCriteria,
      });
    }

    return subTasks;
  }

  /**
   * 基于规则的任务拆解
   */
  private ruleBasedDecompose(task: string): DecomposedSubTask[] {
    const subTasks: DecomposedSubTask[] = [];
    const lowerTask = task.toLowerCase();
    const matchedCategories: string[] = [];

    // 匹配关键词分类
    for (const [category, config] of Object.entries(RULE_KEYWORDS)) {
      const matchedCount = config.keywords.filter(kw => lowerTask.includes(kw)).length;
      if (matchedCount > 0) {
        matchedCategories.push(category);
      }
    }

    // 如果没有匹配到任何分类，创建一个通用任务
    if (matchedCategories.length === 0) {
      subTasks.push(this.createRuleBasedSubTask(
        '通用任务执行',
        task,
        'generalist',
        ['任务执行', '问题解决'],
        [],
        'high',
        60,
        ['general-tool'],
        'other',
        task
      ));
      return subTasks;
    }

    // 根据匹配的分类生成子任务
    let taskIndex = 0;
    const taskIds: string[] = [];

    // 第一步：规划/分析（如果匹配）
    const planningCategory = matchedCategories.find(c =>
      c === 'planning' || c === 'research' || c === 'design'
    );
    if (planningCategory) {
      const config = RULE_KEYWORDS[planningCategory];
      const taskId = this.generateTaskId();
      taskIds.push(taskId);
      taskIndex++;

      subTasks.push(this.createRuleBasedSubTask(
        `${taskIndex}. ${this.getCategoryTitle(planningCategory)}`,
        `对任务进行${this.getCategoryTitle(planningCategory)}：${task}`,
        config.role,
        config.capabilities,
        [],
        'high',
        45,
        DEFAULT_TOOLS[config.role] || [],
        DEFAULT_OUTPUT_TYPES[config.role] || 'plan',
        task
      ));
    }

    // 中间步骤：核心执行任务
    const executionCategories = matchedCategories.filter(c =>
      c !== 'planning' && c !== 'review' && c !== 'testing'
    );

    for (const category of executionCategories) {
      if (category === planningCategory) continue;

      const config = RULE_KEYWORDS[category];
      const taskId = this.generateTaskId();
      const depends_on = taskIds.length > 0 ? [taskIds[taskIds.length - 1]] : [];
      taskIds.push(taskId);
      taskIndex++;

      subTasks.push(this.createRuleBasedSubTask(
        `${taskIndex}. ${this.getCategoryTitle(category)}`,
        `执行${this.getCategoryTitle(category)}相关工作：${task}`,
        config.role,
        config.capabilities,
        depends_on,
        'medium',
        60,
        DEFAULT_TOOLS[config.role] || [],
        DEFAULT_OUTPUT_TYPES[config.role] || 'other',
        task
      ));
    }

    // 最后一步：审核/测试（如果匹配）
    const reviewCategory = matchedCategories.find(c => c === 'review' || c === 'testing');
    if (reviewCategory) {
      const config = RULE_KEYWORDS[reviewCategory];
      const taskId = this.generateTaskId();
      const depends_on = taskIds.length > 0 ? [taskIds[taskIds.length - 1]] : [];
      taskIds.push(taskId);
      taskIndex++;

      subTasks.push(this.createRuleBasedSubTask(
        `${taskIndex}. ${this.getCategoryTitle(reviewCategory)}`,
        `对交付成果进行${this.getCategoryTitle(reviewCategory)}：${task}`,
        config.role,
        config.capabilities,
        depends_on,
        'high',
        30,
        DEFAULT_TOOLS[config.role] || [],
        DEFAULT_OUTPUT_TYPES[config.role] || 'report',
        task
      ));
    }

    return subTasks;
  }

  /**
   * 创建基于规则的子任务
   */
  private createRuleBasedSubTask(
    title: string,
    description: string,
    role: string,
    capabilities: string[],
    depends_on: string[],
    priority: SubTaskPriority,
    estimatedDuration: number,
    tools: string[],
    outputType: OutputType,
    originalTask: string
  ): DecomposedSubTask {
    return {
      id: this.generateTaskId(),
      title,
      description,
      role,
      capabilities,
      depends_on,
      priority,
      estimatedDuration,
      tools,
      outputType,
      acceptanceCriteria: this.generateAcceptanceCriteria(role, title, originalTask),
    };
  }

  // ==================== 质量检查实现 ====================

  /**
   * DAG 环检测（使用 DFS 算法）
   */
  private detectCycles(subTasks: DecomposedSubTask[]): {
    passed: boolean;
    cycles: string[][];
  } {
    const cycles: string[][] = [];
    const taskMap = new Map<string, DecomposedSubTask>();

    for (const task of subTasks) {
      taskMap.set(task.id, task);
    }

    const visited = new Set<string>();
    const recStack = new Set<string>();
    const path: string[] = [];

    const dfs = (taskId: string): boolean => {
      visited.add(taskId);
      recStack.add(taskId);
      path.push(taskId);

      const task = taskMap.get(taskId);
      if (!task) return false;

      for (const depId of task.depends_on) {
        if (!visited.has(depId)) {
          if (dfs(depId)) {
            return true;
          }
        } else if (recStack.has(depId)) {
          // 找到环
          const cycleStart = path.indexOf(depId);
          if (cycleStart !== -1) {
            const cycle = path.slice(cycleStart);
            cycle.push(depId);
            cycles.push([...cycle]);
          }
          return true;
        }
      }

      path.pop();
      recStack.delete(taskId);
      return false;
    };

    for (const task of subTasks) {
      if (!visited.has(task.id)) {
        dfs(task.id);
      }
    }

    return {
      passed: cycles.length === 0,
      cycles,
    };
  }

  /**
   * 依赖完整性检查
   */
  private checkDependencyIntegrity(subTasks: DecomposedSubTask[]): {
    passed: boolean;
    missingDependencies: string[];
  } {
    const taskIds = new Set(subTasks.map(t => t.id));
    const missingDependencies: string[] = [];

    for (const task of subTasks) {
      for (const depId of task.depends_on) {
        if (!taskIds.has(depId) && !missingDependencies.includes(depId)) {
          missingDependencies.push(depId);
        }
      }
    }

    return {
      passed: missingDependencies.length === 0,
      missingDependencies,
    };
  }

  /**
   * 验收标准检查
   */
  private checkAcceptanceCriteria(subTasks: DecomposedSubTask[]): {
    passed: boolean;
    tasksWithoutCriteria: string[];
  } {
    const tasksWithoutCriteria: string[] = [];

    for (const task of subTasks) {
      if (!task.acceptanceCriteria || task.acceptanceCriteria.length === 0) {
        tasksWithoutCriteria.push(task.id);
      }
    }

    return {
      passed: tasksWithoutCriteria.length === 0,
      tasksWithoutCriteria,
    };
  }

  // ==================== 辅助方法 ====================

  /**
   * 生成任务 ID
   */
  private generateTaskId(): string {
    this.taskCounter++;
    return `subtask-${Date.now()}-${this.taskCounter}`;
  }

  /**
   * 创建流式事件
   */
  private createStreamEvent(type: StreamEventType, data?: unknown): DecompositionStreamEvent {
    return {
      type,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 延迟函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 获取分类标题
   */
  private getCategoryTitle(category: string): string {
    const titles: Record<string, string> = {
      content: '内容创作',
      research: '研究分析',
      development: '开发实现',
      design: '设计规划',
      data: '数据处理',
      planning: '项目规划',
      review: '质量审核',
      testing: '测试验证',
    };
    return titles[category] || category;
  }

  /**
   * 生成验收标准
   */
  private generateAcceptanceCriteria(
    role: string,
    action: string,
    originalTask: string
  ): string[] {
    const criteria: string[] = [];

    // 通用验收标准
    criteria.push('完成任务描述中规定的所有工作内容');
    criteria.push('输出内容符合角色职责和专业标准');

    // 根据角色添加特定验收标准
    const roleCriteria: Record<string, string[]> = {
      ideation: [
        '提供至少3个不同的创意方向',
        '包含受众分析和内容定位',
        '输出完整的内容大纲',
      ],
      writer: [
        '文章结构完整，逻辑清晰',
        '字数和深度符合要求',
        '语言风格与目标受众匹配',
      ],
      reviewer: [
        '完成所有维度的审核',
        '列出具体问题和改进建议',
        '给出明确的质量评分',
      ],
      formatter: [
        '格式符合目标平台规范',
        '排版清晰，可读性良好',
        '视觉元素标注完整',
      ],
      researcher: [
        '信息来源可靠，有明确引用',
        '数据完整，覆盖主要方面',
        '初步分析结论有据可依',
      ],
      analyst: [
        '使用了合适的分析方法',
        '洞察结论有数据支撑',
        '识别出关键风险和机会',
      ],
      'report-writer': [
        '报告结构完整，逻辑清晰',
        '数据图表呈现准确',
        '建议具体可执行',
      ],
      pm: [
        'PRD 包含完整的功能需求',
        '用户故事清晰明确',
        '优先级划分合理',
      ],
      architect: [
        '架构设计满足功能和非功能需求',
        '技术选型合理并有说明',
        '模块划分清晰，接口定义明确',
      ],
      developer: [
        '代码实现功能完整',
        '代码规范，有必要的注释',
        '包含单元测试',
      ],
      tester: [
        '测试用例覆盖主要功能和边界情况',
        '缺陷描述清晰，可复现',
        '测试结果有明确记录',
      ],
      'data-engineer': [
        '数据清洗规则明确',
        '数据质量有检查机制',
        '输出数据集格式规范',
      ],
      'data-analyst': [
        '探索性分析全面',
        '统计方法使用正确',
        '洞察结论有数据支撑',
      ],
      'visualization-engineer': [
        '图表类型选择合理',
        '视觉设计清晰美观',
        '交互功能完整可用',
      ],
      'project-manager': [
        '项目计划完整可行',
        '任务分解清晰，责任明确',
        '风险识别和应对方案完整',
      ],
      'execution-assistant': [
        '任务执行进度可追踪',
        '问题记录完整',
        '状态汇报及时准确',
      ],
      monitor: [
        '关键指标监控全覆盖',
        '风险预警及时',
        '质量评估客观准确',
      ],
    };

    const roleSpecific = roleCriteria[role];
    if (roleSpecific) {
      criteria.push(...roleSpecific);
    }

    return criteria;
  }
}

// ==================== 默认实例 ====================

/**
 * 获取任务拆解器单例
 */
let defaultDecomposer: TaskDecomposer | null = null;

export function getTaskDecomposer(llmDecomposer?: LLMDecomposer): TaskDecomposer {
  if (!defaultDecomposer) {
    defaultDecomposer = new TaskDecomposer(llmDecomposer);
  }
  return defaultDecomposer;
}

export default {
  TaskDecomposer,
  getTaskDecomposer,
};
