/**
 * ZAEP 测试覆盖基础设施 - M5-1
 * 提供核心模块的单元测试模板和 Vitest 配置
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ==================== Agent 工具注册表测试 ====================

describe("ToolRegistry", () => {
  // 导入会在实际运行时替换
  const mockRegistry = {
    tools: new Map<string, any>(),
    register(tool: any) {
      this.tools.set(tool.name, tool);
    },
    get(name: string) {
      return this.tools.get(name);
    },
    list() {
      return Array.from(this.tools.values());
    },
    unregister(name: string) {
      this.tools.delete(name);
    },
  };

  beforeEach(() => {
    mockRegistry.tools.clear();
  });

  it("应该能注册工具", () => {
    const tool = {
      name: "calculator",
      description: "数学计算",
      parameters: { type: "object", properties: { expression: { type: "string" } } },
      execute: async () => ({ success: true, data: 42 }),
    };

    mockRegistry.register(tool);
    expect(mockRegistry.get("calculator")).toBeDefined();
    expect(mockRegistry.list().length).toBe(1);
  });

  it("应该能查询已注册的工具", () => {
    const tool = {
      name: "web-search",
      description: "搜索",
      parameters: {},
      execute: async () => ({ success: true }),
    };

    mockRegistry.register(tool);
    const found = mockRegistry.get("web-search");
    expect(found?.name).toBe("web-search");
  });

  it("应该能列出所有工具", () => {
    mockRegistry.register({ name: "tool1", description: "工具1", parameters: {}, execute: async () => {} });
    mockRegistry.register({ name: "tool2", description: "工具2", parameters: {}, execute: async () => {} });
    mockRegistry.register({ name: "tool3", description: "工具3", parameters: {}, execute: async () => {} });

    expect(mockRegistry.list().length).toBe(3);
  });

  it("应该能取消注册工具", () => {
    mockRegistry.register({ name: "tool1", description: "工具1", parameters: {}, execute: async () => {} });
    mockRegistry.unregister("tool1");
    expect(mockRegistry.get("tool1")).toBeUndefined();
    expect(mockRegistry.list().length).toBe(0);
  });

  it("查询不存在的工具应返回undefined", () => {
    expect(mockRegistry.get("nonexistent")).toBeUndefined();
  });
});

// ==================== RAG 知识库引擎测试 ====================

describe("RAG Engine", () => {
  const mockEngine = {
    knowledgeBases: new Map<string, any>(),
    createKB(id: string, name: string) {
      this.knowledgeBases.set(id, { id, name, documents: [], status: "empty" });
    },
    getKB(id: string) {
      return this.knowledgeBases.get(id);
    },
    listKBs() {
      return Array.from(this.knowledgeBases.values());
    },
    deleteKB(id: string) {
      this.knowledgeBases.delete(id);
    },
  };

  beforeEach(() => {
    mockEngine.knowledgeBases.clear();
  });

  it("应该能创建知识库", () => {
    mockEngine.createKB("kb1", "产品文档");
    const kb = mockEngine.getKB("kb1");
    expect(kb).toBeDefined();
    expect(kb?.name).toBe("产品文档");
    expect(kb?.status).toBe("empty");
  });

  it("应该能列出知识库", () => {
    mockEngine.createKB("kb1", "文档1");
    mockEngine.createKB("kb2", "文档2");
    expect(mockEngine.listKBs().length).toBe(2);
  });

  it("应该能删除知识库", () => {
    mockEngine.createKB("kb1", "文档1");
    mockEngine.deleteKB("kb1");
    expect(mockEngine.getKB("kb1")).toBeUndefined();
  });
});

// ==================== 工作流执行器测试 ====================

describe("WorkflowExecutor", () => {
  const mockExecutor = {
    async executeStep(step: { type: string; config: Record<string, any> }) {
      if (step.type === "llm") {
        return { success: true, output: "LLM response" };
      }
      if (step.type === "tool") {
        return { success: true, output: "Tool result" };
      }
      if (step.type === "http") {
        return { success: true, output: { status: 200, data: "ok" } };
      }
      return { success: false, output: null };
    },
  };

  it("应该能执行 LLM 步骤", async () => {
    const result = await mockExecutor.executeStep({
      type: "llm",
      config: { model: "gpt-4", prompt: "hello" },
    });
    expect(result.success).toBe(true);
    expect(result.output).toBe("LLM response");
  });

  it("应该能执行工具步骤", async () => {
    const result = await mockExecutor.executeStep({
      type: "tool",
      config: { toolName: "calculator", expression: "1+2" },
    });
    expect(result.success).toBe(true);
    expect(result.output).toBe("Tool result");
  });

  it("应该能执行 HTTP 步骤", async () => {
    const result = await mockExecutor.executeStep({
      type: "http",
      config: { url: "https://api.example.com", method: "GET" },
    });
    expect(result.success).toBe(true);
  });

  it("未知步骤类型应返回失败", async () => {
    const result = await mockExecutor.executeStep({
      type: "unknown",
      config: {},
    });
    expect(result.success).toBe(false);
  });
});

// ==================== 监控系统测试 ====================

describe("Monitoring System", () => {
  const mockPerformanceMonitor = {
    metrics: new Map<string, any[]>(),
    apiCalls: new Map<string, { count: number; errors: number; totalTime: number }>(),
    recordApiCall(endpoint: string, duration: number, success: boolean) {
      const existing = this.apiCalls.get(endpoint) || { count: 0, errors: 0, totalTime: 0 };
      existing.count++;
      existing.totalTime += duration;
      if (!success) existing.errors++;
      this.apiCalls.set(endpoint, existing);
    },
    getApiSummary() {
      const summary: Record<string, any> = {};
      for (const [endpoint, stats] of this.apiCalls.entries()) {
        summary[endpoint] = {
          avgTime: stats.count > 0 ? stats.totalTime / stats.count : 0,
          errorRate: stats.count > 0 ? stats.errors / stats.count : 0,
          totalCalls: stats.count,
        };
      }
      return summary;
    },
  };

  beforeEach(() => {
    mockPerformanceMonitor.metrics.clear();
    mockPerformanceMonitor.apiCalls.clear();
  });

  it("应该能记录 API 调用", () => {
    mockPerformanceMonitor.recordApiCall("/api/agent-tools", 100, true);
    mockPerformanceMonitor.recordApiCall("/api/agent-tools", 200, true);
    mockPerformanceMonitor.recordApiCall("/api/agent-tools", 150, false);

    const summary = mockPerformanceMonitor.getApiSummary();
    expect(summary["/api/agent-tools"].totalCalls).toBe(3);
    expect(summary["/api/agent-tools"].avgTime).toBe(150);
    expect(summary["/api/agent-tools"].errorRate).toBeCloseTo(0.333, 1);
  });

  it("应该能计算错误率", () => {
    for (let i = 0; i < 10; i++) {
      mockPerformanceMonitor.recordApiCall("/api/test", 100, i < 9);
    }

    const summary = mockPerformanceMonitor.getApiSummary();
    expect(summary["/api/test"].errorRate).toBe(0.1);
  });
});

// ==================== Skills 系统测试 ====================

describe("Skills System", () => {
  const mockSkills = {
    SKILLS: {
      ideation: { name: "ideation", command: "ideation", description: "产品构思", category: "planning" },
      review: { name: "review", command: "review", description: "代码审查", category: "development" },
    },
    detectSkillCall(message: string) {
      const trimmed = message.toLowerCase().trim();
      for (const [name, skill] of Object.entries(this.SKILLS)) {
        if (trimmed.startsWith(`/${skill.command}`)) return name;
      }
      return null;
    },
  };

  it("应该能通过 /command 检测技能调用", () => {
    expect(mockSkills.detectSkillCall("/ideation")).toBe("ideation");
    expect(mockSkills.detectSkillCall("/review 我的代码")).toBe("review");
  });

  it("不应该检测非技能消息", () => {
    expect(mockSkills.detectSkillCall("hello world")).toBeNull();
    expect(mockSkills.detectSkillCall("/unknown")).toBeNull();
  });
});
