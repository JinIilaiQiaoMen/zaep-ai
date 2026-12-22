/**
 * Skill 工具化适配器
 *
 * 将 Skill 定义转化为 Agent 可调用的工具，
 * 自动生成 JSON Schema 参数定义，注册到 ToolRegistry
 */

import type { SkillDefinition, SkillContext, SkillResult } from './skill-engine';
import type { Tool, ToolDefinition, ToolParameters, ToolResult, ToolExecuteFunction } from '../agent-tools/types';
import { getToolRegistry } from '../agent-tools/registry';

// ==================== 类型定义 ====================

/**
 * Skill 工具适配配置
 */
export interface SkillToolAdapterConfig {
  /** 是否自动注册到 ToolRegistry */
  autoRegister: boolean;
  /** 工具分类标签 */
  categoryTag: string;
  /** 是否启用错误隔离 */
  enableErrorIsolation: boolean;
  /** 工具超时时间（毫秒） */
  timeout: number;
  /** 最大重试次数 */
  maxRetries: number;
  /** 是否在工具描述中包含技能 Prompt 概要 */
  includePromptSummary: boolean;
  /** Prompt 概要最大长度 */
  promptSummaryLength: number;
}

/**
 * Skill 工具化结果
 */
export interface SkillToolConversionResult {
  /** 原始 Skill 名称 */
  skillName: string;
  /** 生成的工具名称 */
  toolName: string;
  /** 生成的 Tool 对象 */
  tool: Tool;
  /** 是否已注册到 ToolRegistry */
  registered: boolean;
  /** 转换时间 */
  timestamp: string;
}

// ==================== Skill 工具适配器 ====================

/**
 * 已转换的工具缓存
 */
const convertedTools: Map<string, SkillToolConversionResult> = new Map();

/**
 * 默认适配配置
 */
const DEFAULT_ADAPTER_CONFIG: SkillToolAdapterConfig = {
  autoRegister: true,
  categoryTag: 'skill',
  enableErrorIsolation: true,
  timeout: 60000,
  maxRetries: 1,
  includePromptSummary: true,
  promptSummaryLength: 100,
};

/**
 * 获取 Skill 工具适配器实例
 */
export function getSkillToolAdapter(config?: Partial<SkillToolAdapterConfig>) {
  const adapterConfig: SkillToolAdapterConfig = {
    ...DEFAULT_ADAPTER_CONFIG,
    ...config,
  };

  return {
    /**
     * 获取适配配置
     */
    getConfig(): SkillToolAdapterConfig {
      return adapterConfig;
    },

    // ==================== Skill → Tool 转换 ====================

    /**
     * 将 Skill 定义转换为 Tool
     */
    convertSkillToTool(skill: SkillDefinition): Tool {
      const toolName = `skill_${skill.command}`;

      // 生成参数定义
      const parameters = this.generateParameters(skill);

      // 生成工具描述
      const description = this.generateDescription(skill);

      // 生成执行函数
      const executeFn = this.generateExecuteFunction(skill);

      const tool: Tool = {
        definition: {
          name: toolName,
          description,
          parameters,
        },
        execute: executeFn,
        category: adapterConfig.categoryTag,
        tags: ['skill', skill.category, skill.command],
        version: '1.0.0',
        enabled: true,
        timeout: adapterConfig.timeout,
        maxRetries: adapterConfig.maxRetries,
      };

      return tool;
    },

    /**
     * 批量转换 Skills 为 Tools
     */
    convertSkillsToTools(skills: SkillDefinition[]): SkillToolConversionResult[] {
      const results: SkillToolConversionResult[] = [];
      const registry = getToolRegistry();

      for (const skill of skills) {
        const tool = this.convertSkillToTool(skill);
        const toolName = tool.definition.name;

        const result: SkillToolConversionResult = {
          skillName: skill.name,
          toolName,
          tool,
          registered: false,
          timestamp: new Date().toISOString(),
        };

        // 自动注册
        if (adapterConfig.autoRegister) {
          try {
            registry.register(tool, { override: true });
            result.registered = true;
          } catch (error) {
            console.warn(`[SkillToolAdapter] Failed to register tool "${toolName}": ${(error as Error).message}`);
          }
        }

        convertedTools.set(skill.name, result);
        results.push(result);
      }

      return results;
    },

    /**
     * 转换单个 Skill 并注册
     */
    convertAndRegister(skill: SkillDefinition): SkillToolConversionResult {
      const tool = this.convertSkillToTool(skill);
      const toolName = tool.definition.name;

      const result: SkillToolConversionResult = {
        skillName: skill.name,
        toolName,
        tool,
        registered: false,
        timestamp: new Date().toISOString(),
      };

      if (adapterConfig.autoRegister) {
        try {
          const registry = getToolRegistry();
          registry.register(tool, { override: true });
          result.registered = true;
        } catch (error) {
          console.warn(`[SkillToolAdapter] Failed to register tool "${toolName}": ${(error as Error).message}`);
        }
      }

      convertedTools.set(skill.name, result);
      return result;
    },

    // ==================== 参数定义生成 ====================

    /**
     * 自动生成 JSON Schema 参数定义
     */
    generateParameters(skill: SkillDefinition): ToolParameters {
      // 根据 Skill 特征推断需要的参数
      const properties: Record<string, any> = {};
      const required: string[] = [];

      // 所有技能都需要用户消息
      properties['message'] = {
        type: 'string',
        description: `用户请求 /${skill.command} 技能处理的消息内容`,
      };
      required.push('message');

      // 如果需要项目路径
      if (skill.requiresProject) {
        properties['projectPath'] = {
          type: 'string',
          description: '项目根目录路径',
        };
      }

      // 如果需要 Git
      if (skill.requiresGit) {
        properties['gitContext'] = {
          type: 'string',
          description: 'Git 相关上下文信息（如分支名、提交信息）',
        };
      }

      // 通用可选参数
      properties['context'] = {
        type: 'object',
        description: '额外的上下文信息',
        properties: {
          conversationHistory: {
            type: 'array',
            description: '对话历史记录',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string', description: '消息角色' },
                content: { type: 'string', description: '消息内容' },
              },
            },
          },
          agentInfo: {
            type: 'object',
            description: '智能体信息',
            properties: {
              name: { type: 'string', description: '智能体名称' },
              role: { type: 'string', description: '智能体角色' },
              department: { type: 'string', description: '部门' },
            },
          },
          config: {
            type: 'object',
            description: '自定义配置',
          },
        },
      };

      properties['llmConfig'] = {
        type: 'object',
        description: 'LLM 配置（如果需要自定义）',
        properties: {
          endpoint: { type: 'string', description: 'LLM API 地址' },
          apiKey: { type: 'string', description: 'API 密钥' },
          model: { type: 'string', description: '模型名称' },
        },
      };

      return {
        type: 'object',
        properties,
        required,
      };
    },

    // ==================== 描述生成 ====================

    /**
     * 生成工具描述
     */
    generateDescription(skill: SkillDefinition): string {
      let description = skill.description;

      if (adapterConfig.includePromptSummary && skill.prompt) {
        // 提取 Prompt 的第一段作为概要
        const promptLines = skill.prompt.split('\n').filter(l => l.trim());
        const summary = promptLines.slice(0, 3).join(' ').substring(0, adapterConfig.promptSummaryLength);
        description += `\n能力概要：${summary}...`;
      }

      // 添加使用方式说明
      description += `\n调用方式：使用 /${skill.command} 命令或在对话中描述相关需求`;

      return description;
    },

    // ==================== 执行函数生成 ====================

    /**
     * 生成工具执行函数
     */
    generateExecuteFunction(skill: SkillDefinition): ToolExecuteFunction {
      return async (params: Record<string, any>): Promise<ToolResult> => {
        const startTime = Date.now();

        try {
          // 构造 SkillContext
          const context: SkillContext = {
            projectPath: params.projectPath || '',
            userMessage: params.message || '',
            conversationHistory: params.context?.conversationHistory || [],
            agentInfo: params.context?.agentInfo,
            config: params.context?.config,
            llmEndpoint: params.llmConfig?.endpoint,
            llmApiKey: params.llmConfig?.apiKey,
            llmModel: params.llmConfig?.model,
          };

          // 如果启用了错误隔离，捕获 Skill 执行中的所有异常
          if (adapterConfig.enableErrorIsolation) {
            return await this.executeWithIsolation(skill, context, startTime);
          }

          // 直接执行（无隔离）
          // 注意：这里需要动态引用 skill-engine 的 executeSkill
          // 实际运行时会通过 import 动态加载
          const { executeSkill } = await import('./skill-engine');
          const result: SkillResult = await executeSkill(skill.name, context);

          return {
            success: result.success,
            data: {
              skill: result.skill,
              output: result.output,
              suggestions: result.suggestions,
              nextSteps: result.nextSteps,
              metadata: result.metadata,
            },
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: `skill_${skill.command}`,
            },
          };
        } catch (error) {
          return {
            success: false,
            error: `Skill "${skill.name}" 执行失败: ${(error as Error).message}`,
            errorType: 'execution_error',
            metadata: {
              executionTime: Date.now() - startTime,
              toolName: `skill_${skill.command}`,
            },
          };
        }
      };
    },

    /**
     * 带错误隔离的执行
     */
    async executeWithIsolation(
      skill: SkillDefinition,
      context: SkillContext,
      startTime: number
    ): Promise<ToolResult> {
      try {
        const { executeSkill } = await import('./skill-engine');
        const result: SkillResult = await executeSkill(skill.name, context);

        return {
          success: result.success,
          data: {
            skill: result.skill,
            output: result.output,
            suggestions: result.suggestions,
            nextSteps: result.nextSteps,
            metadata: result.metadata,
          },
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: `skill_${skill.command}`,
          },
        };
      } catch (error) {
        // 错误隔离：Skill 执行失败不影响 Agent 主流程
        const errorMessage = (error as Error).message;
        console.warn(`[SkillToolAdapter] Skill "${skill.name}" isolated error: ${errorMessage}`);

        return {
          success: false,
          error: `技能 ${skill.name} 执行异常，已隔离处理。错误信息：${errorMessage}`,
          errorType: 'execution_error',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: `skill_${skill.command}`,
            retryCount: 0,
          },
        };
      }
    },

    // ==================== 注册管理 ====================

    /**
     * 注销 Skill 工具
     */
    unregisterSkillTool(skillName: string): boolean {
      const result = convertedTools.get(skillName);
      if (!result) return false;

      const registry = getToolRegistry();
      registry.unregister(result.toolName);
      convertedTools.delete(skillName);
      return true;
    },

    /**
     * 批量注销所有 Skill 工具
     */
    unregisterAllSkillTools(): number {
      const count = convertedTools.size;
      const registry = getToolRegistry();

      for (const result of convertedTools.values()) {
        registry.unregister(result.toolName);
      }

      convertedTools.clear();
      return count;
    },

    // ==================== 查询 ====================

    /**
     * 获取已转换的工具列表
     */
    getConvertedTools(): SkillToolConversionResult[] {
      return Array.from(convertedTools.values());
    },

    /**
     * 根据 Skill 名称获取转换结果
     */
    getConversionResult(skillName: string): SkillToolConversionResult | undefined {
      return convertedTools.get(skillName);
    },

    /**
     * 获取所有 Skill 工具的定义列表
     */
    getSkillToolDefinitions(): ToolDefinition[] {
      return Array.from(convertedTools.values()).map(r => r.tool.definition);
    },

    /**
     * 检查 Skill 是否已转换为工具
     */
    isSkillConverted(skillName: string): boolean {
      return convertedTools.has(skillName);
    },

    /**
     * 获取转换统计
     */
    getStatistics(): {
      totalConverted: number;
      totalRegistered: number;
      byCategory: Record<string, number>;
    } {
      const results = Array.from(convertedTools.values());
      const byCategory: Record<string, number> = {};

      for (const result of results) {
        const category = result.tool.category || 'unknown';
        byCategory[category] = (byCategory[category] || 0) + 1;
      }

      return {
        totalConverted: results.length,
        totalRegistered: results.filter(r => r.registered).length,
        byCategory,
      };
    },
  };
}

/**
 * 快速转换所有内置 Skills 为 Tools 并注册
 */
export function convertAndRegisterAllBuiltinSkills(): SkillToolConversionResult[] {
  const { SKILLS } = require('./skill-engine');
  const adapter = getSkillToolAdapter();
  return adapter.convertSkillsToTools(Object.values(SKILLS));
}

export default {
  getSkillToolAdapter,
  convertAndRegisterAllBuiltinSkills,
};
