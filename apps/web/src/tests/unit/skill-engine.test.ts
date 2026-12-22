/**
 * Skill Engine 单元测试
 */

import { describe, it, expect } from "vitest";
import { detectSkillCall, getSkillHelp, SKILLS } from "../../lib/skills/skill-engine";

describe("Skill Engine", () => {
  describe("SKILLS", () => {
    it("should have ideation skill", () => {
      expect(SKILLS.ideation).toBeDefined();
      expect(SKILLS.ideation.description).toContain("产品构思");
    });

    it("should have review skill", () => {
      expect(SKILLS.review).toBeDefined();
      expect(SKILLS.review.description).toContain("代码审查");
    });

    it("should have debug skill", () => {
      expect(SKILLS.debug).toBeDefined();
      expect(SKILLS.debug.description).toContain("调试");
    });

    it("should have architect skill", () => {
      expect(SKILLS.architect).toBeDefined();
      expect(SKILLS.architect.description).toContain("架构设计");
    });

    it("should have ceo-review skill", () => {
      expect(SKILLS["ceo-review"]).toBeDefined();
      expect(SKILLS["ceo-review"].description).toContain("CEO");
    });

    it("should have security skill", () => {
      expect(SKILLS.security).toBeDefined();
      expect(SKILLS.security.description).toContain("安全");
    });
  });

  describe("detectSkillCall", () => {
    it("should detect /ideation command", () => {
      expect(detectSkillCall("/ideation")).toBe("ideation");
    });

    it("should detect /review command", () => {
      expect(detectSkillCall("/review")).toBe("review");
    });

    it("should detect /debug command", () => {
      expect(detectSkillCall("/debug")).toBe("debug");
    });

    it("should detect /architect command", () => {
      expect(detectSkillCall("/architect")).toBe("architect");
    });

    it("should detect /ceo-review command", () => {
      expect(detectSkillCall("/ceo-review")).toBe("ceo-review");
    });

    it("should detect /eng-review command", () => {
      expect(detectSkillCall("/eng-review")).toBe("eng-review");
    });

    it("should detect chinese patterns for ideation", () => {
      expect(detectSkillCall("我想进行产品构思")).toBe("ideation");
    });

    it("should detect chinese patterns for code review", () => {
      expect(detectSkillCall("帮我进行代码审查")).toBe("review");
    });

    it("should detect chinese patterns for debug", () => {
      expect(detectSkillCall("需要调试一下")).toBe("debug");
    });

    it("should return null for unknown skill", () => {
      expect(detectSkillCall("/unknown-skill")).toBeNull();
    });

    it("should return null for regular message", () => {
      expect(detectSkillCall("你好，今天天气不错")).toBeNull();
    });

    it("should be case insensitive", () => {
      expect(detectSkillCall("/IDEATION")).toBe("ideation");
      expect(detectSkillCall("/Review")).toBe("review");
    });
  });

  describe("getSkillHelp", () => {
    it("should return a string", () => {
      const help = getSkillHelp();
      expect(typeof help).toBe("string");
      expect(help.length).toBeGreaterThan(0);
    });

    it("should contain skill names", () => {
      const help = getSkillHelp();
      expect(help).toContain("/ideation");
      expect(help).toContain("/review");
      expect(help).toContain("/debug");
    });

    it("should contain descriptions", () => {
      const help = getSkillHelp();
      expect(help).toContain("产品构思");
      expect(help).toContain("代码审查");
    });
  });
});
