/**
 * Intent Engine 单元测试
 */

import { describe, it, expect } from "vitest";
import { detectIntent, shouldAutoInvoke, getSkillForIntent, needsWebSearch } from "../../lib/ai/intent-engine";

describe("Intent Engine", () => {
  describe("detectIntent", () => {
    it("should detect news intent", () => {
      const result = detectIntent("今天有什么热点新闻？");
      expect(result.intent).toBe("news");
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    });

    it("should detect weather intent", () => {
      const result = detectIntent("北京今天天气怎么样？");
      expect(result.intent).toBe("weather");
      expect(result.confidence).toBeGreaterThanOrEqual(0.85);
    });

    it("should detect planning intent", () => {
      const result = detectIntent("我想做一个电商平台");
      expect(result.intent).toBe("planning");
      expect(result.skill).toBe("ideation");
    });

    it("should detect debug intent", () => {
      const result = detectIntent("代码报错了 Cannot read property");
      expect(result.intent).toBe("debug");
      expect(result.skill).toBe("debug");
    });

    it("should detect task creation intent", () => {
      const result = detectIntent("帮我创建一个任务");
      expect(result.intent).toBe("task_create");
      expect(result.action).toBe("create_task");
    });

    it("should detect code review intent", () => {
      const result = detectIntent("帮我审查一下这段代码");
      expect(result.intent).toBe("code_review");
      expect(result.skill).toBe("review");
    });

    it("should detect security intent", () => {
      const result = detectIntent("检查一下系统有没有安全漏洞");
      expect(result.intent).toBe("security");
      expect(result.skill).toBe("security");
    });

    it("should detect architecture intent", () => {
      const result = detectIntent("帮我设计一个微服务架构");
      expect(result.intent).toBe("architecture");
      expect(result.skill).toBe("architect");
    });
  });

  describe("shouldAutoInvoke", () => {
    it("should return true for high confidence intent with skill", () => {
      const intent = detectIntent("帮我构思一个产品");
      expect(shouldAutoInvoke(intent)).toBe(true);
    });

    it("should return true for task creation intent", () => {
      const intent = detectIntent("创建一个任务：完成报告");
      expect(shouldAutoInvoke(intent)).toBe(true);
    });

    it("should return false for low confidence general query", () => {
      const intent = detectIntent("你好");
      expect(shouldAutoInvoke(intent)).toBe(false);
    });
  });

  describe("getSkillForIntent", () => {
    it("should return ideation for planning intent", () => {
      expect(getSkillForIntent("planning")).toBe("ideation");
    });

    it("should return review for code review intent", () => {
      expect(getSkillForIntent("code_review")).toBe("review");
    });

    it("should return debug for debug intent", () => {
      expect(getSkillForIntent("debug")).toBe("debug");
    });

    it("should return null for unknown intent", () => {
      expect(getSkillForIntent("unknown")).toBe(null);
    });
  });

  describe("needsWebSearch", () => {
    it("should return true for news intent", () => {
      expect(needsWebSearch("news")).toBe(true);
    });

    it("should return false for planning intent", () => {
      expect(needsWebSearch("planning")).toBe(false);
    });
  });
});
