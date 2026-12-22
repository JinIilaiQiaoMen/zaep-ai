/**
 * 智元技能 API - 完全自主知识产权
 *
 * POST /api/skills - 执行技能
 * GET /api/skills - 获取技能列表
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  detectSkillCall,
  getAllSkills,
  getSkillHelp,
  getSkillsByCategory,
  recommendSkills,
  type SkillContext,
  type SkillResult,
} from "@/lib/skills/skill-engine";
import { getSkillDiscovery } from "@/lib/skills/skill-discovery";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const category = searchParams.get("category");
    const action = searchParams.get("action");

    if (action === "list") {
      const skills = getSkillsByCategory();

      if (category) {
        return NextResponse.json({
          success: true,
          skills: skills[category] || [],
          categories: Object.keys(skills),
        });
      }

      return NextResponse.json({
        success: true,
        skills,
        help: getSkillHelp(),
      });
    }

    if (action === "discover") {
      const discovery = getSkillDiscovery();
      const result = await discovery.discover();
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    if (action === "info") {
      const skillName = searchParams.get("name");
      const allSkills = getAllSkills();

      if (skillName && allSkills[skillName]) {
        return NextResponse.json({
          success: true,
          skill: allSkills[skillName],
        });
      }

      return NextResponse.json({
        success: false,
        error: `技能 "${skillName}" 不存在`,
      }, { status: 404 });
    }

    const allSkills = getAllSkills();

    return NextResponse.json({
      success: true,
      skills: allSkills,
      total: Object.keys(allSkills).length,
      categories: SKILL_CATEGORIES,
    });
  } catch (error) {
    console.error("[Skills API] GET error:", error);
    return NextResponse.json({
      success: false,
      error: "获取技能列表失败",
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      skill,
      message,
      projectPath,
      conversationHistory,
      agentInfo,
      llmEndpoint,
      llmApiKey,
      llmModel,
    } = body;

    if (!message && !skill) {
      return NextResponse.json({
        success: false,
        error: "请提供消息或技能名称",
      }, { status: 400 });
    }

    let skillName = skill;

    if (!skillName && message) {
      skillName = detectSkillCall(message);
    }

    if (!skillName) {
      const context: SkillContext = {
        projectPath: projectPath || process.cwd(),
        userMessage: message,
        conversationHistory: conversationHistory || [],
        agentInfo,
      };

      const recommendations = recommendSkills(message, context);

      return NextResponse.json({
        success: true,
        skillCalled: false,
        recommendations,
        help: getSkillHelp(),
      });
    }

    // 通过 AI 能力中台获取 LLM 配置
    const { getActiveLLMConfig } = await import("@/lib/model-registry");
    const activeConfig = getActiveLLMConfig();

    const context: SkillContext = {
      projectPath: projectPath || process.cwd(),
      userMessage: message,
      conversationHistory: conversationHistory || [],
      agentInfo,
      llmEndpoint: llmEndpoint || activeConfig.endpoint,
      llmApiKey: llmApiKey || activeConfig.apiKey,
      llmModel: llmModel || activeConfig.model,
    };

    const { executeSkill } = await import("@/lib/skills/skill-engine");
    const result: SkillResult = await executeSkill(skillName, context);

    return NextResponse.json({
      success: result.success,
      skillCalled: true,
      skill: result.skill,
      output: result.output,
      suggestions: result.suggestions,
      nextSteps: result.nextSteps,
    });

  } catch (error) {
    console.error("[Skills API] POST error:", error);
    return NextResponse.json({
      success: false,
      error: "技能执行失败",
      details: error instanceof Error ? error.message : "未知错误",
    }, { status: 500 });
  }
}

const SKILL_CATEGORIES = {
  planning: {
    name: "📋 产品规划",
    skills: ["ideation", "ceo-review", "eng-review", "architect"],
  },
  development: {
    name: "💻 代码开发",
    skills: ["review", "debug"],
  },
  testing: {
    name: "🧪 测试",
    skills: ["test", "benchmark"],
  },
  deployment: {
    name: "🚀 部署",
    skills: ["deploy"],
  },
  security: {
    name: "🔒 安全",
    skills: ["security"],
  },
};
