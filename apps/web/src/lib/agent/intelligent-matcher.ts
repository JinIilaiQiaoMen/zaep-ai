export interface TaskRequirements {
  role?: string;
  department?: string;
  capabilities: string[];
  taskType: string;
  priority: string;
}

export interface AgentPerformance {
  successRate: number;
  avgQualityScore: number;
  totalTasks: number;
}

export interface AgentLoad {
  currentLoad: number;
  maxCapacity: number;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  department: string;
  capabilities: string[];
  isActive: boolean;
  performance?: AgentPerformance;
  load?: AgentLoad;
  experience?: Record<string, number>;
}

export interface CapabilityMatchDetail {
  score: number;
  matchedKeywords: string[];
  details: string;
}

export interface PerformanceMatchDetail {
  score: number;
  details: string;
}

export interface WorkloadMatchDetail {
  score: number;
  details: string;
}

export interface ExperienceMatchDetail {
  score: number;
  details: string;
}

export interface MatchDimensions {
  capabilityMatch: CapabilityMatchDetail;
  performance: PerformanceMatchDetail;
  workload: WorkloadMatchDetail;
  experience: ExperienceMatchDetail;
}

export interface MatchResult {
  agent: Agent;
  totalScore: number;
  dimensions: MatchDimensions;
  matched: boolean;
}

const DEPARTMENT_KEYWORD_MAP: Record<string, string[]> = {
  技术部: ['技术', '开发', '代码', '架构', 'bug', '系统', '实现', '部署', '接口', '重构', '编程', '研发'],
  产品部: ['产品', '需求', '功能', '用户体验', 'ux', '原型', 'prd', '产品设计', '需求分析'],
  设计部: ['设计', 'ui', 'ux', '界面', '视觉', '原型', '切图', '美工', '交互'],
  市场部: ['营销', '推广', '广告', '投放', '增长', 'gmv', '曝光', '转化', '市场', '品牌'],
  销售部: ['销售', '线索', '成单', 'crm', '签约', '客户开发', '商务'],
  客服部: ['客服', '工单', '投诉', '回复', '支持', 'faq', '售后', '客户服务'],
  财务部: ['财务', '发票', '对账', '成本', '利润', '预算', '结算', '会计', '出纳'],
  运维部: ['运维', 'devops', '部署', '监控', '服务器', '告警', '运维保障', '系统维护'],
  质量部: ['测试', 'qa', '用例', '回归', 'bug', '质量保证', '测试用例'],
  采集部: ['采集', '爬取', '抓取', 'crawl', '数据采集', '搜索', '爬虫', '数据抓取'],
  外贸部: ['外贸', '订单', '客户', '库存', '供应商', '跨境', '出口', '贸易', '国际业务'],
};

const WEIGHTS = {
  capabilityMatch: 0.40,
  performance: 0.25,
  workload: 0.20,
  experience: 0.15,
};

const MATCH_THRESHOLD = 60;

const DEFAULT_PERFORMANCE: AgentPerformance = {
  successRate: 0.7,
  avgQualityScore: 70,
  totalTasks: 0,
};

const DEFAULT_LOAD: AgentLoad = {
  currentLoad: 0,
  maxCapacity: 10,
};

export class IntelligentAgentMatcher {
  matchAgents(taskRequirements: TaskRequirements, availableAgents: Agent[]): MatchResult[] {
    const results = availableAgents
      .filter(agent => agent.isActive)
      .map(agent => this.getMatchedDetails(agent, taskRequirements))
      .sort((a, b) => b.totalScore - a.totalScore);

    return results;
  }

  matchBestAgent(taskRequirements: TaskRequirements, availableAgents: Agent[]): MatchResult | null {
    const matchedAgents = this.matchAgents(taskRequirements, availableAgents);
    if (matchedAgents.length === 0) return null;

    const bestMatch = matchedAgents[0];
    return bestMatch.matched ? bestMatch : null;
  }

  scoreAgent(agent: Agent, taskRequirements: TaskRequirements): number {
    const details = this.getMatchedDetails(agent, taskRequirements);
    return details.totalScore;
  }

  getMatchedDetails(agent: Agent, taskRequirements: TaskRequirements): MatchResult {
    const capabilityMatch = this.calculateCapabilityMatch(agent, taskRequirements);
    const performance = this.calculatePerformanceScore(agent);
    const workload = this.calculateWorkloadScore(agent);
    const experience = this.calculateExperienceScore(agent, taskRequirements);

    const totalScore = Math.round(
      capabilityMatch.score * WEIGHTS.capabilityMatch +
      performance.score * WEIGHTS.performance +
      workload.score * WEIGHTS.workload +
      experience.score * WEIGHTS.experience
    );

    return {
      agent,
      totalScore,
      dimensions: {
        capabilityMatch,
        performance,
        workload,
        experience,
      },
      matched: totalScore >= MATCH_THRESHOLD,
    };
  }

  private calculateCapabilityMatch(agent: Agent, task: TaskRequirements): CapabilityMatchDetail {
    const matchedKeywords: string[] = [];
    let roleMatchScore = 0;
    let departmentMatchScore = 0;
    let capabilityMatchScore = 0;

    if (task.role && agent.role) {
      const taskRoleLower = task.role.toLowerCase();
      const agentRoleLower = agent.role.toLowerCase();
      if (agentRoleLower.includes(taskRoleLower) || taskRoleLower.includes(agentRoleLower)) {
        roleMatchScore = 25;
        matchedKeywords.push(`角色匹配: ${agent.role}`);
      }
    }

    if (task.department && agent.department) {
      const taskDeptLower = task.department.toLowerCase();
      const agentDeptLower = agent.department.toLowerCase();
      if (agentDeptLower.includes(taskDeptLower) || taskDeptLower.includes(agentDeptLower)) {
        departmentMatchScore = 25;
        matchedKeywords.push(`部门匹配: ${agent.department}`);
      }
    }

    const taskCapsLower = task.capabilities.map(c => c.toLowerCase());
    const agentCapsLower = agent.capabilities.map(c => c.toLowerCase());

    for (const taskCap of taskCapsLower) {
      for (const agentCap of agentCapsLower) {
        if (agentCap.includes(taskCap) || taskCap.includes(agentCap)) {
          if (!matchedKeywords.some(k => k.toLowerCase().includes(taskCap))) {
            matchedKeywords.push(`能力匹配: ${taskCap}`);
          }
          break;
        }
      }
    }

    const matchedCapabilityCount = taskCapsLower.filter(taskCap =>
      agentCapsLower.some(agentCap => agentCap.includes(taskCap) || taskCap.includes(agentCap))
    ).length;

    if (taskCapsLower.length > 0) {
      capabilityMatchScore = (matchedCapabilityCount / taskCapsLower.length) * 50;
    }

    const taskText = `${task.role || ''} ${task.department || ''} ${task.capabilities.join(' ')} ${task.taskType}`.toLowerCase();
    const agentDept = agent.department || '';
    const agentDeptLower = agentDept.toLowerCase();

    for (const [dept, keywords] of Object.entries(DEPARTMENT_KEYWORD_MAP)) {
      const deptLower = dept.toLowerCase();
      const deptMatches = agentDeptLower.includes(deptLower) ||
        agent.role.toLowerCase().includes(deptLower) ||
        agentCapsLower.some(c => c.includes(deptLower));

      if (deptMatches) {
        const keywordMatches = keywords.filter(kw => taskText.includes(kw.toLowerCase()));
        if (keywordMatches.length > 0) {
          for (const kw of keywordMatches) {
            if (!matchedKeywords.some(k => k.toLowerCase().includes(kw.toLowerCase()))) {
              matchedKeywords.push(`领域关键词: ${kw}`);
            }
          }
        }
      }
    }

    const rawScore = roleMatchScore + departmentMatchScore + capabilityMatchScore;
    const score = Math.min(100, Math.round(rawScore));

    const details = [
      `角色匹配: ${roleMatchScore > 0 ? '是' : '否'}`,
      `部门匹配: ${departmentMatchScore > 0 ? '是' : '否'}`,
      `能力匹配: ${matchedCapabilityCount}/${task.capabilities.length} 项`,
    ].join(' | ');

    return {
      score,
      matchedKeywords,
      details,
    };
  }

  private calculatePerformanceScore(agent: Agent): PerformanceMatchDetail {
    const perf = agent.performance || DEFAULT_PERFORMANCE;
    const successRate = Math.max(0, Math.min(1, perf.successRate));
    const qualityScore = Math.max(0, Math.min(100, perf.avgQualityScore));

    const successRateScore = successRate * 60;
    const qualityScoreComponent = qualityScore * 0.4;

    const score = Math.round(successRateScore + qualityScoreComponent);

    const details = `成功率: ${(successRate * 100).toFixed(1)}% | 平均质量分: ${qualityScore.toFixed(1)} | 总任务数: ${perf.totalTasks}`;

    return {
      score,
      details,
    };
  }

  private calculateWorkloadScore(agent: Agent): WorkloadMatchDetail {
    const load = agent.load || DEFAULT_LOAD;
    const { currentLoad, maxCapacity } = load;

    if (maxCapacity <= 0) {
      return {
        score: 50,
        details: '无负载数据，使用默认分',
      };
    }

    const loadRatio = currentLoad / maxCapacity;
    const score = Math.round(Math.max(0, (1 - loadRatio) * 100));

    const details = `当前负载: ${currentLoad}/${maxCapacity} | 负载率: ${(loadRatio * 100).toFixed(1)}%`;

    return {
      score,
      details,
    };
  }

  private calculateExperienceScore(agent: Agent, task: TaskRequirements): ExperienceMatchDetail {
    const experience = agent.experience || {};
    const taskType = task.taskType;

    const taskCount = experience[taskType] || 0;

    let score = 0;
    if (taskCount > 0) {
      score = Math.min(100, Math.round(40 + Math.log10(taskCount + 1) * 30));
      if (taskCount >= 10) {
        score = Math.min(100, score + 20);
      }
      if (taskCount >= 50) {
        score = 100;
      }
    }

    const details = taskCount > 0
      ? `同类任务经验: ${taskCount} 次 | 任务类型: ${taskType}`
      : `无同类任务经验 | 任务类型: ${taskType}`;

    return {
      score,
      details,
    };
  }
}

export const intelligentAgentMatcher = new IntelligentAgentMatcher();
