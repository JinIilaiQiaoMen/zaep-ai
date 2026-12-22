import { describe, it, expect, beforeEach } from "vitest";
import {
  IntelligentAgentMatcher,
  Agent,
  TaskRequirements,
} from "../../lib/agent/intelligent-matcher";

describe("IntelligentAgentMatcher", () => {
  let matcher: IntelligentAgentMatcher;

  const productAgent: Agent = {
    id: "agent-1",
    name: "产品经理小王",
    role: "产品经理",
    department: "产品部",
    capabilities: ["需求分析", "产品设计", "原型设计", "用户调研", "PRD"],
    isActive: true,
    performance: {
      successRate: 0.9,
      avgQualityScore: 85,
      totalTasks: 50,
    },
    load: {
      currentLoad: 2,
      maxCapacity: 10,
    },
    experience: {
      "产品设计": 30,
      "需求分析": 25,
    },
  };

  const techAgent: Agent = {
    id: "agent-2",
    name: "技术开发小李",
    role: "高级开发工程师",
    department: "技术部",
    capabilities: ["Java开发", "系统架构", "API设计", "数据库优化", "代码重构"],
    isActive: true,
    performance: {
      successRate: 0.95,
      avgQualityScore: 90,
      totalTasks: 80,
    },
    load: {
      currentLoad: 5,
      maxCapacity: 10,
    },
    experience: {
      "系统开发": 60,
      "API开发": 40,
    },
  };

  const designAgent: Agent = {
    id: "agent-3",
    name: "UI设计师小张",
    role: "UI设计师",
    department: "设计部",
    capabilities: ["UI设计", "视觉设计", "原型设计", "切图", "交互设计"],
    isActive: true,
    performance: {
      successRate: 0.85,
      avgQualityScore: 88,
      totalTasks: 40,
    },
    load: {
      currentLoad: 1,
      maxCapacity: 10,
    },
    experience: {
      "UI设计": 35,
    },
  };

  const marketingAgent: Agent = {
    id: "agent-4",
    name: "营销专员小陈",
    role: "营销专员",
    department: "市场部",
    capabilities: ["营销策划", "广告投放", "数据分析", "品牌推广", "增长黑客"],
    isActive: true,
    performance: {
      successRate: 0.8,
      avgQualityScore: 75,
      totalTasks: 30,
    },
    load: {
      currentLoad: 8,
      maxCapacity: 10,
    },
    experience: {
      "营销推广": 20,
    },
  };

  const inactiveAgent: Agent = {
    id: "agent-5",
    name: "离职人员",
    role: "测试工程师",
    department: "质量部",
    capabilities: ["测试", "QA", "自动化测试"],
    isActive: false,
    performance: {
      successRate: 0.7,
      avgQualityScore: 70,
      totalTasks: 10,
    },
    load: {
      currentLoad: 0,
      maxCapacity: 10,
    },
    experience: {},
  };

  const noPerfAgent: Agent = {
    id: "agent-6",
    name: "新人员工",
    role: "初级开发",
    department: "技术部",
    capabilities: ["前端开发", "HTML", "CSS"],
    isActive: true,
    experience: {},
  };

  const allAgents: Agent[] = [
    productAgent,
    techAgent,
    designAgent,
    marketingAgent,
    inactiveAgent,
    noPerfAgent,
  ];

  beforeEach(() => {
    matcher = new IntelligentAgentMatcher();
  });

  describe("scoreAgent", () => {
    it("完全匹配的Agent应该得高分", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计", "PRD"],
        taskType: "产品设计",
        priority: "high",
      };

      const score = matcher.scoreAgent(productAgent, task);
      expect(score).toBeGreaterThan(80);
    });

    it("完全不匹配的Agent应该得低分", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计", "PRD"],
        taskType: "产品设计",
        priority: "high",
      };

      const score = matcher.scoreAgent(marketingAgent, task);
      expect(score).toBeLessThan(60);
    });

    it("角色匹配应该占40%权重", () => {
      const taskWithRole: TaskRequirements = {
        role: "产品经理",
        department: "",
        capabilities: [],
        taskType: "产品设计",
        priority: "high",
      };

      const taskWithoutRole: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "产品设计",
        priority: "high",
      };

      const scoreWithRole = matcher.scoreAgent(productAgent, taskWithRole);
      const scoreWithoutRole = matcher.scoreAgent(productAgent, taskWithoutRole);

      expect(scoreWithRole).toBeGreaterThan(scoreWithoutRole);
    });
  });

  describe("capability score", () => {
    it("角色匹配得分", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);
      expect(result.dimensions.capabilityMatch.score).toBeGreaterThan(0);
      expect(result.dimensions.capabilityMatch.matchedKeywords).toContainEqual(
        expect.stringContaining("角色匹配")
      );
    });

    it("部门匹配得分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "技术部",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(techAgent, task);
      expect(result.dimensions.capabilityMatch.score).toBeGreaterThan(0);
      expect(result.dimensions.capabilityMatch.matchedKeywords).toContainEqual(
        expect.stringContaining("部门匹配")
      );
    });

    it("能力关键词匹配得分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: ["UI设计", "视觉设计"],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(designAgent, task);
      expect(result.dimensions.capabilityMatch.score).toBeGreaterThan(0);
      expect(result.dimensions.capabilityMatch.matchedKeywords.length).toBeGreaterThan(0);
    });

    it("总分为百分制", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计", "PRD"],
        taskType: "产品设计",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);
      expect(result.dimensions.capabilityMatch.score).toBeGreaterThanOrEqual(0);
      expect(result.dimensions.capabilityMatch.score).toBeLessThanOrEqual(100);
    });
  });

  describe("performance score", () => {
    it("高成功率和完成数应该得高分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(techAgent, task);
      expect(result.dimensions.performance.score).toBeGreaterThan(80);
    });

    it("无历史数据应该有基础分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(noPerfAgent, task);
      expect(result.dimensions.performance.score).toBeGreaterThan(0);
      expect(result.dimensions.performance.score).toBeLessThanOrEqual(100);
    });
  });

  describe("workload score", () => {
    it("空闲Agent应该得高分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(designAgent, task);
      expect(result.dimensions.workload.score).toBeGreaterThan(80);
    });

    it("高负载Agent应该得低分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "general",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(marketingAgent, task);
      expect(result.dimensions.workload.score).toBeLessThan(50);
    });
  });

  describe("experience score", () => {
    it("相关行业经验应该加分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "产品设计",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);
      expect(result.dimensions.experience.score).toBeGreaterThan(0);
    });

    it("类似任务完成数应该加分", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "系统开发",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(techAgent, task);
      expect(result.dimensions.experience.score).toBeGreaterThan(50);
    });

    it("无经验时得分为0", () => {
      const task: TaskRequirements = {
        role: "",
        department: "",
        capabilities: [],
        taskType: "太空探索",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);
      expect(result.dimensions.experience.score).toBe(0);
    });
  });

  describe("matchAgents", () => {
    it("应该按分数排序返回", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计"],
        taskType: "产品设计",
        priority: "high",
      };

      const results = matcher.matchAgents(task, allAgents);
      expect(results.length).toBeGreaterThan(1);

      for (let i = 1; i < results.length; i++) {
        expect(results[i - 1].totalScore).toBeGreaterThanOrEqual(results[i].totalScore);
      }
    });

    it("应该过滤掉低于阈值的Agent", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计", "PRD", "用户调研", "原型设计"],
        taskType: "产品设计",
        priority: "high",
      };

      const results = matcher.matchAgents(task, allAgents);
      const matchedResults = results.filter((r) => r.matched);
      const unmatchedResults = results.filter((r) => !r.matched);

      matchedResults.forEach((r) => {
        expect(r.totalScore).toBeGreaterThanOrEqual(60);
      });

      if (unmatchedResults.length > 0) {
        unmatchedResults.forEach((r) => {
          expect(r.totalScore).toBeLessThan(60);
        });
      }
    });

    it("应该返回匹配详情", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析"],
        taskType: "产品设计",
        priority: "high",
      };

      const results = matcher.matchAgents(task, [productAgent]);
      expect(results.length).toBe(1);

      const result = results[0];
      expect(result.agent).toBeDefined();
      expect(result.totalScore).toBeDefined();
      expect(result.matched).toBeDefined();
      expect(result.dimensions).toBeDefined();
      expect(result.dimensions.capabilityMatch).toBeDefined();
      expect(result.dimensions.performance).toBeDefined();
      expect(result.dimensions.workload).toBeDefined();
      expect(result.dimensions.experience).toBeDefined();
    });

    it("应该过滤掉不活跃的Agent", () => {
      const task: TaskRequirements = {
        role: "测试工程师",
        department: "质量部",
        capabilities: ["测试"],
        taskType: "测试",
        priority: "high",
      };

      const results = matcher.matchAgents(task, allAgents);
      const agentIds = results.map((r) => r.agent.id);
      expect(agentIds).not.toContain(inactiveAgent.id);
    });
  });

  describe("matchBestAgent", () => {
    it("应该返回最佳匹配的单个Agent", () => {
      const task: TaskRequirements = {
        role: "高级开发工程师",
        department: "技术部",
        capabilities: ["Java开发", "系统架构", "API设计"],
        taskType: "系统开发",
        priority: "high",
      };

      const result = matcher.matchBestAgent(task, allAgents);
      expect(result).not.toBeNull();
      expect(result?.agent.id).toBe(techAgent.id);
      expect(result?.matched).toBe(true);
    });

    it("无合适匹配时返回null", () => {
      const task: TaskRequirements = {
        role: "宇航员",
        department: "太空部",
        capabilities: ["太空行走", "火箭驾驶"],
        taskType: "太空探索",
        priority: "high",
      };

      const result = matcher.matchBestAgent(task, allAgents);
      expect(result).toBeNull();
    });

    it("空Agent列表返回null", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析"],
        taskType: "产品设计",
        priority: "high",
      };

      const result = matcher.matchBestAgent(task, []);
      expect(result).toBeNull();
    });
  });

  describe("getMatchedDetails", () => {
    it("应该返回完整的匹配维度信息", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计"],
        taskType: "产品设计",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);

      expect(result.totalScore).toBeGreaterThan(0);
      expect(result.totalScore).toBeLessThanOrEqual(100);
      expect(result.dimensions.capabilityMatch.score).toBeGreaterThan(0);
      expect(result.dimensions.performance.score).toBeGreaterThan(0);
      expect(result.dimensions.workload.score).toBeGreaterThan(0);
      expect(result.dimensions.experience.score).toBeGreaterThan(0);
    });

    it("总分应为各维度加权之和", () => {
      const task: TaskRequirements = {
        role: "产品经理",
        department: "产品部",
        capabilities: ["需求分析", "产品设计"],
        taskType: "产品设计",
        priority: "high",
      };

      const result = matcher.getMatchedDetails(productAgent, task);
      const { capabilityMatch, performance, workload, experience } = result.dimensions;

      const calculatedScore = Math.round(
        capabilityMatch.score * 0.4 +
          performance.score * 0.25 +
          workload.score * 0.2 +
          experience.score * 0.15
      );

      expect(result.totalScore).toBe(calculatedScore);
    });
  });
});
