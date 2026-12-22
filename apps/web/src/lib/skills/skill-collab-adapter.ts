/**
 * Skill → AgentCollab Tool 适配器
 *
 * 把 Skill 定义转换为 AgentCollab 框架可直接调度的 Tool，
 * 注册进框架的 ToolRegistry，使协调者/执行者智能体在任务链路中
 * 能够调用内置技能与外部 SKILL.md 自定义技能。
 *
 * 说明：lib/skills/skill-tool-adapter.ts 面向的是 agent-tools 注册表
 * （另一套 Tool 结构），与本文件服务的 AgentCollab 注册表不通用，
 * 故此处单独适配，参数结构与 mcp/tool-adapter.ts 保持一致。
 */

import type { Tool } from "../agent-collab/types";
import {
  executeSkill,
  getAllSkills,
  isBuiltinSkill,
  type SkillContext,
  type SkillDefinition,
} from "./skill-engine";
import { getSkillDiscovery, type DiscoveryResult } from "./skill-discovery";

const TOOL_PREFIX = "skill";

/** 注册工具所需的最小接口，避免直接依赖 ToolRegistry 具体实现 */
export interface SkillToolRegistrar {
  register(tool: Tool): void;
  get(toolName: string): Tool | undefined;
}

export interface SkillDiscoverySummary {
  discovered: number;
  invalid: number;
  directoriesScanned: number;
  filesScanned: number;
  duration: number;
}

export interface SkillToolStatus {
  /** 参与适配的技能总数 */
  total: number;
  /** 实际注册进 ToolRegistry 的数量 */
  registered: number;
  /** 内置技能数量 */
  builtin: number;
  /** 外部发现的动态技能数量 */
  dynamic: number;
  /** 技能发现摘要（未启用发现时为 undefined） */
  discovery?: SkillDiscoverySummary;
  /** 发现阶段的错误信息（不阻断注册） */
  error?: string;
}

export interface SetupSkillToolsOptions {
  /** 是否执行目录扫描以加载外部 SKILL.md，默认 true */
  enableDiscovery?: boolean;
  /** 是否启动热加载，默认 false（避免在请求生命周期内挂定时器） */
  enableHotLoad?: boolean;
  /** 发现配置覆盖 */
  discoveryConfig?: Parameters<typeof getSkillDiscovery>[0];
}

/** 将技能命令规整为 LLM 友好的工具名 */
export function buildSkillToolName(command: string): string {
  const cleaned = command
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_{2,}/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${TOOL_PREFIX}_${cleaned || "custom"}`;
}

/**
 * 解析技能执行所需的 LLM 配置
 *
 * 优先使用调用方传入的配置，其次从 AI 能力中台读取，
 * 最后回退到环境变量，保证离线/未配置场景下技能仍可降级执行。
 */
function resolveLLMConfig(params: Record<string, any>): {
  endpoint?: string;
  apiKey?: string;
  model?: string;
} {
  const fromParams = params?.llmConfig || {};
  let endpoint: string | undefined = fromParams.endpoint;
  let apiKey: string | undefined = fromParams.apiKey;
  let model: string | undefined = fromParams.model;

  if (!endpoint || !model) {
    try {
      // 延迟引入，避免在非服务端环境加载中台模块
      const { getActiveLLMConfig } = require("../model-registry");
      const active = getActiveLLMConfig();
      endpoint = endpoint || active?.endpoint;
      apiKey = apiKey || active?.apiKey;
      model = model || active?.model;
    } catch {
      endpoint = endpoint || process.env.LLM_API_URL;
      apiKey = apiKey || process.env.LLM_API_KEY;
      model = model || process.env.LLM_MODEL;
    }
  }

  return { endpoint, apiKey, model };
}

/**
 * 将 Skill 定义适配为 AgentCollab Tool
 *
 * 调用时通过 skill-engine 走真实 LLM（未配置时降级为占位回复，
 * 输出带 SKILL_FALLBACK_MARKER 标记），并归一化为框架统一的
 * { success, ... } 结果结构。
 */
export function adaptSkillTool(skill: SkillDefinition): Tool {
  const toolName = buildSkillToolName(skill.command);

  const parameters: Tool["parameters"] = {
    message: {
      type: "string",
      description: `需要 /${skill.command} 技能处理的用户请求内容`,
      required: true,
    },
  };

  if (skill.requiresProject) {
    parameters.projectPath = {
      type: "string",
      description: "项目根目录路径（缺省时使用服务进程工作目录）",
      required: false,
    };
  }

  if (skill.requiresGit) {
    parameters.gitContext = {
      type: "string",
      description: "Git 上下文信息（分支、提交等），用于辅助技能判断",
      required: false,
    };
  }

  return {
    name: toolName,
    description: `${skill.description}（技能 /${skill.command}，分类：${skill.category}）`,
    type: "custom",
    parameters,
    execute: async (params: Record<string, any>) => {
      const startedAt = Date.now();
      const llm = resolveLLMConfig(params);

      const context: SkillContext = {
        projectPath: params?.projectPath || process.cwd(),
        userMessage: params?.message || "",
        conversationHistory: params?.context?.conversationHistory || [],
        agentInfo: params?.context?.agentInfo,
        config: {
          ...(params?.context?.config || {}),
          ...(params?.gitContext ? { gitContext: params.gitContext } : {}),
        },
        llmEndpoint: llm.endpoint,
        llmApiKey: llm.apiKey,
        llmModel: llm.model,
        timeoutMs: params?.timeoutMs,
      };

      try {
        const result = await executeSkill(skill.name, context);
        return {
          success: result.success,
          skill: result.skill,
          output: result.output,
          suggestions: result.suggestions,
          nextSteps: result.nextSteps,
          metadata: {
            ...result.metadata,
            toolName,
            executionTime: Date.now() - startedAt,
          },
        };
      } catch (error) {
        // 错误隔离：单个技能失败不应中断 Agent 主流程
        return {
          success: false,
          skill: skill.name,
          output: "",
          error: error instanceof Error ? error.message : String(error),
          metadata: {
            toolName,
            executionTime: Date.now() - startedAt,
          },
        };
      }
    },
  };
}

/**
 * 将全部技能（内置 + 已发现的外部技能）注册进 AgentCollab 工具注册表
 *
 * 未配置/未发现外部技能时仍会注册内置技能；发现阶段出错会被捕获
 * 并记录在返回结果的 error 字段中，不影响内置技能可用性。
 */
export async function setupSkillTools(
  registry: SkillToolRegistrar,
  options: SetupSkillToolsOptions = {}
): Promise<SkillToolStatus> {
  const { enableDiscovery = true, enableHotLoad = false, discoveryConfig } = options;

  let discovery: SkillDiscoverySummary | undefined;
  let discoveryError: string | undefined;

  if (enableDiscovery) {
    try {
      const discoveryClient = getSkillDiscovery(discoveryConfig);
      const result: DiscoveryResult = await discoveryClient.discover();
      discovery = {
        discovered: result.discovered.length,
        invalid: result.invalid.length,
        directoriesScanned: result.directoriesScanned,
        filesScanned: result.filesScanned,
        duration: result.duration,
      };
      if (enableHotLoad) {
        discoveryClient.startHotLoad();
      }
    } catch (error) {
      discoveryError = error instanceof Error ? error.message : String(error);
      console.warn(`[SkillTools] 技能发现失败，仅注册内置技能: ${discoveryError}`);
    }
  }

  const allSkills = getAllSkills();
  let registered = 0;
  let builtin = 0;
  let dynamic = 0;

  for (const skill of Object.values(allSkills)) {
    const tool = adaptSkillTool(skill);
    if (registry.get(tool.name)) {
      console.warn(`[SkillTools] 工具名冲突，跳过注册: ${tool.name}`);
      continue;
    }
    registry.register(tool);
    registered += 1;

    if (isBuiltinSkill(skill.name)) {
      builtin += 1;
    } else {
      dynamic += 1;
    }
  }

  console.log(
    `[SkillTools] 已注册 ${registered} 个技能工具（内置 ${builtin}，动态 ${dynamic}）`
  );

  return {
    total: Object.keys(allSkills).length,
    registered,
    builtin,
    dynamic,
    discovery,
    error: discoveryError,
  };
}

export default {
  adaptSkillTool,
  buildSkillToolName,
  setupSkillTools,
};