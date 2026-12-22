import { describe, it, expect } from "vitest";

import { PlannerAgent } from "@/lib/agent-collab";
import type { Tool } from "@/lib/agent-collab/types";

/** 暴露 protected 方法用于断言 */
class ExposedPlanner extends PlannerAgent {
  guide(): string {
    return this.getToolCallGuide();
  }
}

const sampleTool: Tool = {
  name: "web_search",
  description: "在网络上搜索信息",
  type: "search",
  parameters: {
    query: { type: "string", description: "搜索查询", required: true },
  },
  execute: async () => ({ success: true }),
};

describe("BaseAgent.getToolCallGuide", () => {
  it("可正常返回且不再无限递归", () => {
    const agent = new ExposedPlanner("a1", "规划者", null);

    // 递归实现会抛 RangeError: Maximum call stack size exceeded
    expect(() => agent.guide()).not.toThrow();
  });

  it("无工具时给出占位说明", () => {
    const agent = new ExposedPlanner("a1", "规划者", null);
    expect(agent.guide()).toContain("无可用工具");
  });

  it("绑定工具后包含工具清单与 tool_call 输出规范", () => {
    const agent = new ExposedPlanner("a1", "规划者", null);
    agent.bindTools([sampleTool]);

    const guide = agent.guide();

    expect(guide).toContain("web_search");
    expect(guide).toContain("在网络上搜索信息");
    expect(guide).toContain("```tool_call");
    expect(guide).toContain('"name"');
    expect(guide).toContain('"params"');
  });
});