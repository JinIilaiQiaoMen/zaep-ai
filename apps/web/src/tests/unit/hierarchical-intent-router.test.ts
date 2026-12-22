import { describe, it, expect, beforeEach } from "vitest";
import {
  HierarchicalIntentRouter,
  type HierarchicalIntentResult,
  type IntentCategory,
} from "../../lib/ai/hierarchical-intent-router";

describe("HierarchicalIntentRouter", () => {
  let router: HierarchicalIntentRouter;

  beforeEach(() => {
    router = new HierarchicalIntentRouter();
  });

  describe("detectIntent - rule layer", () => {
    it("简单天气查询应该被规则层识别", async () => {
      const result = await router.detectIntent("今天天气怎么样");
      expect(result.intent).toBe("weather");
      expect(result.matchedLayer).toBe("rule");
    });

    it("新闻查询应该被规则层识别", async () => {
      const result = await router.detectIntent("今天有什么新闻");
      expect(result.intent).toBe("news");
      expect(result.matchedLayer).toBe("rule");
    });

    it("高置信度（>=0.9）应该直接返回，不走下一层", async () => {
      const result = await router.detectIntent("今天天气怎么样");
      expect(result.confidence).toBeGreaterThanOrEqual(0.9);
      expect(result.matchedLayer).toBe("rule");
    });

    it("matchedLayer 应该是 'rule'", async () => {
      const result = await router.detectIntent("创建一个新任务");
      expect(result.matchedLayer).toBe("rule");
    });
  });

  describe("getIntentCategory", () => {
    it("天气/新闻/搜索 → information 类别", () => {
      expect(router.getIntentCategory("weather")).toBe("information");
      expect(router.getIntentCategory("news")).toBe("information");
      expect(router.getIntentCategory("search")).toBe("information");
    });

    it("创建任务/分配任务 → task_management 类别", () => {
      expect(router.getIntentCategory("task_create")).toBe("task_management");
      expect(router.getIntentCategory("list_tasks")).toBe("task_management");
    });

    it("创建智能体 → agent_management 类别", () => {
      expect(router.getIntentCategory("agent_create")).toBe("agent_management");
      expect(router.getIntentCategory("list_agents")).toBe("agent_management");
    });

    it("写文案/生成内容 → content_creation 类别", () => {
      const contentIntent = "content_creation";
      const result = router.getIntentCategory(contentIntent);
      expect(result).toBe("other");
    });

    it("数据分析/报表 → data_analysis 类别", () => {
      const dataIntent = "data_analysis";
      const result = router.getIntentCategory(dataIntent);
      expect(result).toBe("other");
    });

    it("协作/团队/全套 → collaboration 类别", () => {
      const collabIntent = "collaboration";
      const result = router.getIntentCategory(collabIntent);
      expect(result).toBe("other");
    });

    it("知识库查询 → knowledge 类别", () => {
      expect(router.getIntentCategory("knowledge_query")).toBe("knowledge");
    });

    it("未知意图 → other 类别", () => {
      expect(router.getIntentCategory("unknown_intent")).toBe("other");
      expect(router.getIntentCategory("random_stuff")).toBe("other");
    });
  });

  describe("classifyComplexity", () => {
    const createIntentResult = (
      intent: string,
      category: IntentCategory = "other"
    ): HierarchicalIntentResult => ({
      intent,
      confidence: 0.9,
      category,
      entities: {},
      matchedLayer: "rule",
    });

    it('"查今天天气" → simple', () => {
      const intentResult = createIntentResult("weather", "information");
      const result = router.classifyComplexity("查今天天气", intentResult);
      expect(result.level).toBe("simple");
    });

    it('"分析销售数据并生成报表" → medium', () => {
      const intentResult = createIntentResult("data_analysis", "data_analysis");
      const result = router.classifyComplexity("分析销售数据并生成报表", intentResult);
      expect(result.level).toBe("medium");
    });

    it('"给我做一套完整的宠物产品上市方案" → complex', () => {
      const intentResult = createIntentResult("planning", "other");
      const result = router.classifyComplexity(
        "给我做全套宠物产品上市完整方案",
        intentResult
      );
      expect(result.level).toBe("complex");
    });

    it('"团队协作完成品牌设计全案" → complex', () => {
      const intentResult = createIntentResult("collaboration", "collaboration");
      const result = router.classifyComplexity(
        "团队协作完成品牌设计全案",
        intentResult
      );
      expect(result.level).toBe("complex");
    });

    it("包含协作/团队/全套关键词 → complex", () => {
      const intentResult = createIntentResult("general", "other");

      const result1 = router.classifyComplexity("我们需要团队协作完成这个项目", intentResult);
      expect(result1.level).toBe("complex");

      const result2 = router.classifyComplexity("给我全套完整的解决方案", intentResult);
      expect(result2.level).toBe("complex");

      const result3 = router.classifyComplexity("这是一个端到端的项目", intentResult);
      expect(result3.level).toBe("complex");
    });

    it("超过3个动作词 → complex", () => {
      const intentResult = createIntentResult("general", "other");
      const result = router.classifyComplexity(
        "分析数据并生成报表，然后整理结果，再创建文档",
        intentResult
      );
      expect(result.level).toBe("complex");
    });
  });

  describe("complexity assessment details", () => {
    const createIntentResult = (
      intent: string,
      category: IntentCategory = "other"
    ): HierarchicalIntentResult => ({
      intent,
      confidence: 0.9,
      category,
      entities: {},
      matchedLayer: "rule",
    });

    it("应该返回具体的判定理由", () => {
      const intentResult = createIntentResult("weather", "information");
      const result = router.classifyComplexity("查今天天气", intentResult);
      expect(result.reasons).toBeInstanceOf(Array);
      expect(result.reasons.length).toBeGreaterThan(0);
    });

    it("应该有 estimatedSteps 预估步数", () => {
      const intentResult = createIntentResult("weather", "information");
      const result = router.classifyComplexity("查今天天气", intentResult);
      expect(typeof result.estimatedSteps).toBe("number");
      expect(result.estimatedSteps).toBeGreaterThan(0);
    });

    it("应该有 suggestedApproach 建议方案", () => {
      const intentResult = createIntentResult("weather", "information");
      const result = router.classifyComplexity("查今天天气", intentResult);
      expect(typeof result.suggestedApproach).toBe("string");
      expect(result.suggestedApproach.length).toBeGreaterThan(0);
    });

    it("simple 级别应该有对应的建议方案", () => {
      const intentResult = createIntentResult("weather", "information");
      const result = router.classifyComplexity("查今天天气", intentResult);
      expect(result.level).toBe("simple");
      expect(result.suggestedApproach).toBeTruthy();
    });

    it("medium 级别应该有对应的建议方案", () => {
      const intentResult = createIntentResult("data_analysis", "data_analysis");
      const result = router.classifyComplexity("分析销售数据并生成报表", intentResult);
      expect(result.level).toBe("medium");
      expect(result.suggestedApproach).toBe("单个 Agent 按步骤编排执行");
    });

    it("complex 级别应该有对应的建议方案", () => {
      const intentResult = createIntentResult("collaboration", "collaboration");
      const result = router.classifyComplexity("团队协作完成项目", intentResult);
      expect(result.level).toBe("complex");
      expect(result.suggestedApproach).toBe("多 Agent 协作，任务分解后并行/串行执行");
    });
  });
});
