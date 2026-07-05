import { describe, it, expect, beforeEach } from "vitest";
import {
  CollaborationTemplateManager,
  getTemplateManager,
} from "../../lib/agent/collaboration-templates";

describe("CollaborationTemplateManager", () => {
  let manager: CollaborationTemplateManager;

  beforeEach(() => {
    manager = new CollaborationTemplateManager();
  });

  describe("getTemplate", () => {
    it("应该能获取存在的模板", () => {
      const template = manager.getTemplate("product_planning");
      expect(template).toBeDefined();
      expect(template?.id).toBe("product_planning");
      expect(template?.name).toBe("产品策划全流程");
    });

    it("获取不存在的模板返回undefined", () => {
      const template = manager.getTemplate("non_existent_template");
      expect(template).toBeUndefined();
    });
  });

  describe("listTemplates", () => {
    it("应该返回所有模板", () => {
      const templates = manager.listTemplates();
      expect(Array.isArray(templates)).toBe(true);
      expect(templates.length).toBeGreaterThan(0);
    });

    it("按分类筛选应该只返回对应分类的模板", () => {
      const productTemplates = manager.listTemplates("产品开发");
      expect(productTemplates.length).toBeGreaterThan(0);
      productTemplates.forEach((t) => {
        expect(t.category).toBe("产品开发");
      });

      const marketingTemplates = manager.listTemplates("营销策划");
      expect(marketingTemplates.length).toBeGreaterThan(0);
      marketingTemplates.forEach((t) => {
        expect(t.category).toBe("营销策划");
      });
    });
  });

  describe("instantiateTemplate", () => {
    it("应该正确替换模板中的变量", () => {
      const result = manager.instantiateTemplate("product_planning", {
        variables: { productName: "测试产品" },
      });

      expect(result).not.toBeNull();
      expect(result?.title).toContain("测试产品");
      expect(result?.description).toContain("测试产品");
    });

    it("应该生成实例化的任务和子任务", () => {
      const result = manager.instantiateTemplate("product_planning", {
        variables: { productName: "测试产品" },
        taskIdPrefix: "test",
      });

      expect(result).not.toBeNull();
      expect(result?.subTasks.length).toBeGreaterThan(0);
      result?.subTasks.forEach((st) => {
        expect(st.id).toContain("test-");
        expect(typeof st.title).toBe("string");
        expect(typeof st.description).toBe("string");
      });
    });

    it("子任务应该保留依赖关系", () => {
      const result = manager.instantiateTemplate("product_planning", {
        variables: { productName: "测试产品" },
      });

      expect(result).not.toBeNull();
      const subTasks = result?.subTasks || [];
      const subTaskIds = new Set(subTasks.map((st) => st.id));

      subTasks.forEach((st) => {
        st.depends_on.forEach((depId) => {
          expect(subTaskIds.has(depId)).toBe(true);
        });
      });
    });

    it("应该保留验收标准", () => {
      const result = manager.instantiateTemplate("product_planning", {
        variables: { productName: "测试产品" },
      });

      expect(result).not.toBeNull();
      expect(result?.acceptanceCriteria.length).toBeGreaterThan(0);
      result?.subTasks.forEach((st) => {
        expect(st.acceptanceCriteria.length).toBeGreaterThan(0);
      });
    });
  });

  describe("recommendTemplates", () => {
    it("包含宠物相关关键词应该推荐宠物行业模板", () => {
      const recommendations = manager.recommendTemplates(
        "我需要做一个宠物新品上市的营销方案"
      );
      expect(recommendations.length).toBeGreaterThan(0);
      const petTemplates = recommendations.filter(
        (r) => r.template.industry === "宠物行业"
      );
      expect(petTemplates.length).toBeGreaterThan(0);
    });

    it("包含产品开发关键词应该推荐产品策划模板", () => {
      const recommendations = manager.recommendTemplates(
        "我需要做一个产品策划方案，包含需求分析和PRD撰写"
      );
      expect(recommendations.length).toBeGreaterThan(0);
      const topTemplate = recommendations[0];
      expect(topTemplate.matchScore).toBeGreaterThan(0);
    });

    it("包含营销关键词应该推荐营销模板", () => {
      const recommendations = manager.recommendTemplates(
        "我需要做一个内容营销全案，包含社交媒体推广"
      );
      expect(recommendations.length).toBeGreaterThan(0);
      const marketingTemplates = recommendations.filter(
        (r) => r.template.category === "营销策划"
      );
      expect(marketingTemplates.length).toBeGreaterThan(0);
    });

    it("应该按匹配度排序", () => {
      const recommendations = manager.recommendTemplates(
        "宠物新品上市营销活动策划"
      );
      expect(recommendations.length).toBeGreaterThan(1);
      for (let i = 0; i < recommendations.length - 1; i++) {
        expect(recommendations[i].matchScore).toBeGreaterThanOrEqual(
          recommendations[i + 1].matchScore
        );
      }
    });
  });

  describe("getPetIndustryTemplates", () => {
    it("应该只返回宠物行业的模板", () => {
      const petTemplates = manager.getPetIndustryTemplates();
      expect(petTemplates.length).toBeGreaterThan(0);
      petTemplates.forEach((t) => {
        expect(t.isIndustryTemplate).toBe(true);
        expect(t.industry).toBe("宠物行业");
      });
    });

    it("至少应该有3个宠物行业模板", () => {
      const petTemplates = manager.getPetIndustryTemplates();
      expect(petTemplates.length).toBeGreaterThanOrEqual(3);
    });

    it("应该包含pet_product_launch", () => {
      const petTemplates = manager.getPetIndustryTemplates();
      const ids = petTemplates.map((t) => t.id);
      expect(ids).toContain("pet_product_launch");
    });

    it("应该包含pet_marketing_campaign", () => {
      const petTemplates = manager.getPetIndustryTemplates();
      const ids = petTemplates.map((t) => t.id);
      expect(ids).toContain("pet_marketing_campaign");
    });
  });

  describe("getCategories", () => {
    it("应该返回所有分类", () => {
      const categories = manager.getCategories();
      expect(Array.isArray(categories)).toBe(true);
      expect(categories.length).toBeGreaterThan(0);
    });

    it("分类应该不重复", () => {
      const categories = manager.getCategories();
      const uniqueCategories = new Set(categories);
      expect(categories.length).toBe(uniqueCategories.size);
    });
  });

  describe("template integrity", () => {
    it("所有模板都应该有id, name, description", () => {
      const templates = manager.listTemplates();
      templates.forEach((t) => {
        expect(t.id).toBeTruthy();
        expect(t.name).toBeTruthy();
        expect(t.description).toBeTruthy();
      });
    });

    it("所有模板都应该至少有1个角色", () => {
      const templates = manager.listTemplates();
      templates.forEach((t) => {
        expect(t.roles.length).toBeGreaterThanOrEqual(1);
      });
    });

    it("所有模板的子任务依赖应该都存在", () => {
      const templates = manager.listTemplates();
      templates.forEach((t) => {
        const subTaskIds = new Set(t.taskTemplate.subTasks.map((st) => st.id));
        t.taskTemplate.subTasks.forEach((st) => {
          st.depends_on.forEach((depId) => {
            expect(subTaskIds.has(depId)).toBe(true);
          });
        });
      });
    });

    it("子任务的role应该在模板角色列表中", () => {
      const templates = manager.listTemplates();
      templates.forEach((t) => {
        const roleIds = new Set(t.roles.map((r) => r.roleId));
        t.taskTemplate.subTasks.forEach((st) => {
          expect(roleIds.has(st.role)).toBe(true);
        });
      });
    });
  });
});
