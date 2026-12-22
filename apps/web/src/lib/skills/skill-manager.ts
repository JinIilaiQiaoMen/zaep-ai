/**
 * Skill 管理核心
 *
 * 启用/禁用 skill、版本管理、搜索分类、使用统计
 */

import type { SkillDefinition } from './skill-engine';
import { SKILLS, SKILL_CATEGORIES } from './skill-engine';

// ==================== 类型定义 ====================

/**
 * Skill 状态
 */
export type SkillStatus = 'enabled' | 'disabled' | 'deprecated' | 'beta';

/**
 * Skill 版本信息
 */
export interface SkillVersionInfo {
  /** Skill 名称 */
  skillName: string;
  /** 当前版本 */
  currentVersion: string;
  /** 版本历史 */
  history: SkillVersionRecord[];
}

/**
 * 版本记录
 */
export interface SkillVersionRecord {
  /** 版本号 */
  version: string;
  /** 变更说明 */
  changelog: string;
  /** 发布时间 */
  releaseDate: string;
  /** 是否为当前版本 */
  isCurrent: boolean;
}

/**
 * Skill 使用统计
 */
export interface SkillUsageStats {
  /** Skill 名称 */
  skillName: string;
  /** 总使用次数 */
  totalUses: number;
  /** 成功次数 */
  successCount: number;
  /** 失败次数 */
  failureCount: number;
  /** 成功率 */
  successRate: number;
  /** 平均执行时长（毫秒） */
  averageDuration: number;
  /** 最近使用时间 */
  lastUsedAt?: string;
  /** 最近 7 天使用次数 */
  recentUses: number;
  /** 使用趋势（最近 7 天每日使用数） */
  dailyTrend: number[];
}

/**
 * Skill 管理信息（包含状态和统计）
 */
export interface SkillManagedInfo {
  /** Skill 定义 */
  definition: SkillDefinition;
  /** 状态 */
  status: SkillStatus;
  /** 版本信息 */
  version: SkillVersionInfo;
  /** 使用统计 */
  stats: SkillUsageStats;
  /** 是否为内置 */
  isBuiltin: boolean;
  /** 是否为自定义 */
  isCustom: boolean;
}

/**
 * Skill 搜索选项
 */
export interface SkillSearchOptions {
  /** 关键词 */
  keyword?: string;
  /** 分类 */
  category?: string;
  /** 状态 */
  status?: SkillStatus;
  /** 是否包含禁用的 */
  includeDisabled?: boolean;
  /** 排序方式 */
  sortBy?: 'name' | 'category' | 'uses' | 'successRate';
  /** 排序方向 */
  sortOrder?: 'asc' | 'desc';
  /** 最大返回数 */
  limit?: number;
}

// ==================== Skill 管理器 ====================

/**
 * Skill 状态存储
 */
const skillStatuses: Map<string, SkillStatus> = new Map();
const skillStats: Map<string, SkillUsageStats> = new Map();
const skillVersions: Map<string, SkillVersionInfo> = new Map();
const customSkills: Map<string, SkillDefinition> = new Map();

/**
 * 初始化内置 Skills 的状态和版本信息
 */
function initializeBuiltinSkills(): void {
  for (const [name, skill] of Object.entries(SKILLS)) {
    skillStatuses.set(name, 'enabled');

    skillVersions.set(name, {
      skillName: name,
      currentVersion: '1.0.0',
      history: [
        {
          version: '1.0.0',
          changelog: '初始版本',
          releaseDate: '2024-01-01',
          isCurrent: true,
        },
      ],
    });

    skillStats.set(name, {
      skillName: name,
      totalUses: 0,
      successCount: 0,
      failureCount: 0,
      successRate: 0,
      averageDuration: 0,
      recentUses: 0,
      dailyTrend: [0, 0, 0, 0, 0, 0, 0],
    });
  }
}

// 自动初始化
initializeBuiltinSkills();

/**
 * 获取 Skill 管理器实例
 */
export function getSkillManager() {
  return {
    // ==================== 启用/禁用 ====================

    /**
     * 启用 Skill
     */
    enableSkill(skillName: string): boolean {
      if (!this.hasSkill(skillName)) return false;
      skillStatuses.set(skillName, 'enabled');
      return true;
    },

    /**
     * 禁用 Skill
     */
    disableSkill(skillName: string): boolean {
      if (!this.hasSkill(skillName)) return false;
      skillStatuses.set(skillName, 'disabled');
      return true;
    },

    /**
     * 设置 Skill 状态
     */
    setSkillStatus(skillName: string, status: SkillStatus): boolean {
      if (!this.hasSkill(skillName)) return false;
      skillStatuses.set(skillName, status);
      return true;
    },

    /**
     * 获取 Skill 状态
     */
    getSkillStatus(skillName: string): SkillStatus {
      return skillStatuses.get(skillName) || 'disabled';
    },

    /**
     * 批量启用 Skills
     */
    enableSkills(skillNames: string[]): number {
      let count = 0;
      for (const name of skillNames) {
        if (this.enableSkill(name)) count++;
      }
      return count;
    },

    /**
     * 批量禁用 Skills
     */
    disableSkills(skillNames: string[]): number {
      let count = 0;
      for (const name of skillNames) {
        if (this.disableSkill(name)) count++;
      }
      return count;
    },

    /**
     * 启用分类下的所有 Skills
     */
    enableCategory(category: string): number {
      const categorySkills = SKILL_CATEGORIES[category as keyof typeof SKILL_CATEGORIES];
      if (!categorySkills) return 0;
      return this.enableSkills(categorySkills.skills);
    },

    /**
     * 禁用分类下的所有 Skills
     */
    disableCategory(category: string): number {
      const categorySkills = SKILL_CATEGORIES[category as keyof typeof SKILL_CATEGORIES];
      if (!categorySkills) return 0;
      return this.disableSkills(categorySkills.skills);
    },

    /**
     * 获取所有已启用的 Skills
     */
    getEnabledSkills(): SkillDefinition[] {
      return this.getAllSkills({ status: 'enabled' });
    },

    /**
     * 获取所有已禁用的 Skills
     */
    getDisabledSkills(): SkillDefinition[] {
      return this.getAllSkills({ status: 'disabled' });
    },

    // ==================== 版本管理 ====================

    /**
     * 获取 Skill 版本信息
     */
    getSkillVersion(skillName: string): SkillVersionInfo | undefined {
      return skillVersions.get(skillName);
    },

    /**
     * 更新 Skill 版本
     */
    updateSkillVersion(
      skillName: string,
      newVersion: string,
      changelog: string
    ): boolean {
      const versionInfo = skillVersions.get(skillName);
      if (!versionInfo) return false;

      // 将当前版本标记为非当前
      versionInfo.history.forEach(v => v.isCurrent = false);

      // 添加新版本
      versionInfo.history.push({
        version: newVersion,
        changelog,
        releaseDate: new Date().toISOString().split('T')[0],
        isCurrent: true,
      });

      versionInfo.currentVersion = newVersion;
      return true;
    },

    /**
     * 获取版本历史
     */
    getVersionHistory(skillName: string): SkillVersionRecord[] {
      const versionInfo = skillVersions.get(skillName);
      return versionInfo ? versionInfo.history : [];
    },

    // ==================== 自定义 Skill 管理 ====================

    /**
     * 注册自定义 Skill
     */
    registerCustomSkill(skill: SkillDefinition): boolean {
      if (SKILLS[skill.name]) {
        console.warn(`[SkillManager] Cannot register custom skill with name "${skill.name}" - conflicts with builtin`);
        return false;
      }

      customSkills.set(skill.name, skill);
      skillStatuses.set(skill.name, 'enabled');

      skillVersions.set(skill.name, {
        skillName: skill.name,
        currentVersion: '0.1.0',
        history: [
          {
            version: '0.1.0',
            changelog: '初始注册',
            releaseDate: new Date().toISOString().split('T')[0],
            isCurrent: true,
          },
        ],
      });

      skillStats.set(skill.name, {
        skillName: skill.name,
        totalUses: 0,
        successCount: 0,
        failureCount: 0,
        successRate: 0,
        averageDuration: 0,
        recentUses: 0,
        dailyTrend: [0, 0, 0, 0, 0, 0, 0],
      });

      return true;
    },

    /**
     * 更新自定义 Skill
     */
    updateCustomSkill(skillName: string, updatedSkill: Partial<SkillDefinition>): boolean {
      const existing = customSkills.get(skillName);
      if (!existing) return false;

      const merged: SkillDefinition = {
        ...existing,
        ...updatedSkill,
        name: existing.name, // 名称不可更改
        command: existing.command, // 命令不可更改
      };

      customSkills.set(skillName, merged);
      this.updateSkillVersion(skillName, '0.2.0', '自定义更新');
      return true;
    },

    /**
     * 移除自定义 Skill
     */
    removeCustomSkill(skillName: string): boolean {
      if (!customSkills.has(skillName)) return false;

      customSkills.delete(skillName);
      skillStatuses.delete(skillName);
      skillStats.delete(skillName);
      skillVersions.delete(skillName);

      return true;
    },

    // ==================== 搜索和分类 ====================

    /**
     * 搜索 Skills
     */
    searchSkills(options: SkillSearchOptions): SkillDefinition[] {
      const allSkills = this.getAllSkillDefinitions(options.includeDisabled);
      let filtered = allSkills;

      // 关键词搜索
      if (options.keyword) {
        const keyword = options.keyword.toLowerCase();
        filtered = filtered.filter(skill =>
          skill.name.toLowerCase().includes(keyword) ||
          skill.description.toLowerCase().includes(keyword) ||
          skill.command.toLowerCase().includes(keyword) ||
          skill.prompt.toLowerCase().includes(keyword)
        );
      }

      // 分类筛选
      if (options.category) {
        filtered = filtered.filter(skill => skill.category === options.category);
      }

      // 状态筛选
      if (options.status) {
        filtered = filtered.filter(skill =>
          skillStatuses.get(skill.name) === options.status
        );
      }

      // 排序
      if (options.sortBy) {
        filtered.sort((a, b) => {
          switch (options.sortBy) {
            case 'name':
              return options.sortOrder === 'desc'
                ? b.name.localeCompare(a.name)
                : a.name.localeCompare(b.name);
            case 'category':
              return options.sortOrder === 'desc'
                ? b.category.localeCompare(a.category)
                : a.category.localeCompare(b.category);
            case 'uses':
              const usesA = skillStats.get(a.name)?.totalUses ?? 0;
              const usesB = skillStats.get(b.name)?.totalUses ?? 0;
              return options.sortOrder === 'desc' ? usesB - usesA : usesA - usesB;
            case 'successRate':
              const rateA = skillStats.get(a.name)?.successRate ?? 0;
              const rateB = skillStats.get(b.name)?.successRate ?? 0;
              return options.sortOrder === 'desc' ? rateB - rateA : rateA - rateB;
            default:
              return 0;
          }
        });
      }

      // 限制数量
      if (options.limit) {
        filtered = filtered.slice(0, options.limit);
      }

      return filtered;
    },

    /**
     * 按分类获取 Skills
     */
    getSkillsByCategory(): Record<string, SkillDefinition[]> {
      const result: Record<string, SkillDefinition[]> = {};

      for (const [categoryId, category] of Object.entries(SKILL_CATEGORIES)) {
        result[categoryId] = category.skills
          .map(name => {
            const builtin = SKILLS[name];
            const custom = customSkills.get(name);
            return builtin || custom;
          })
          .filter((skill): skill is SkillDefinition => skill !== undefined)
          .filter(skill => skillStatuses.get(skill.name) !== 'disabled');
      }

      // 添加自定义分类
      for (const [name, skill] of customSkills.entries()) {
        if (!result[skill.category]) {
          result[skill.category] = [];
        }
        if (!result[skill.category].some(s => s.name === name)) {
          result[skill.category].push(skill);
        }
      }

      return result;
    },

    /**
     * 获取所有 Skill 定义
     */
    getAllSkillDefinitions(includeDisabled = false): SkillDefinition[] {
      const allDefs: SkillDefinition[] = [];

      // 内置 Skills
      for (const [name, skill] of Object.entries(SKILLS)) {
        const status = skillStatuses.get(name);
        if (includeDisabled || status === 'enabled' || status === 'beta') {
          allDefs.push(skill);
        }
      }

      // 自定义 Skills
      for (const [name, skill] of customSkills.entries()) {
        const status = skillStatuses.get(name);
        if (includeDisabled || status === 'enabled' || status === 'beta') {
          allDefs.push(skill);
        }
      }

      return allDefs;
    },

    /**
     * 获取所有 Skills（含管理信息）
     */
    getAllSkills(options?: SkillSearchOptions): SkillDefinition[] {
      return this.searchSkills(options || {});
    },

    /**
     * 获取 Skill 完整管理信息
     */
    getSkillManagedInfo(skillName: string): SkillManagedInfo | undefined {
      const definition = SKILLS[skillName] || customSkills.get(skillName);
      if (!definition) return undefined;

      return {
        definition,
        status: skillStatuses.get(skillName) || 'disabled',
        version: skillVersions.get(skillName) || {
          skillName,
          currentVersion: 'unknown',
          history: [],
        },
        stats: skillStats.get(skillName) || {
          skillName,
          totalUses: 0,
          successCount: 0,
          failureCount: 0,
          successRate: 0,
          averageDuration: 0,
          recentUses: 0,
          dailyTrend: [0, 0, 0, 0, 0, 0, 0],
        },
        isBuiltin: !!SKILLS[skillName],
        isCustom: !!customSkills.get(skillName),
      };
    },

    /**
     * 检查 Skill 是否存在
     */
    hasSkill(skillName: string): boolean {
      return !!SKILLS[skillName] || !!customSkills.get(skillName);
    },

    // ==================== 使用统计 ====================

    /**
     * 记录 Skill 使用
     */
    recordUsage(skillName: string, success: boolean, duration: number): void {
      const stats = skillStats.get(skillName);
      if (!stats) return;

      stats.totalUses++;
      if (success) {
        stats.successCount++;
      } else {
        stats.failureCount++;
      }

      stats.successRate = stats.totalUses > 0
        ? stats.successCount / stats.totalUses
        : 0;

      // 更新平均时长
      const prevAvg = stats.averageDuration;
      const prevCount = stats.successCount + stats.failureCount - 1;
      if (prevCount > 0) {
        stats.averageDuration = (prevAvg * prevCount + duration) / (prevCount + 1);
      } else {
        stats.averageDuration = duration;
      }

      stats.lastUsedAt = new Date().toISOString();

      // 更新每日趋势
      const todayIndex = new Date().getDay();
      stats.dailyTrend[todayIndex]++;
      stats.recentUses = stats.dailyTrend.reduce((sum, count) => sum + count, 0);
    },

    /**
     * 获取 Skill 使用统计
     */
    getSkillStats(skillName: string): SkillUsageStats | undefined {
      return skillStats.get(skillName);
    },

    /**
     * 获取所有 Skills 的统计
     */
    getAllStats(): SkillUsageStats[] {
      return Array.from(skillStats.values());
    },

    /**
     * 获取使用最频繁的 Skills
     */
    getMostUsedSkills(limit: number = 10): SkillUsageStats[] {
      return Array.from(skillStats.values())
        .sort((a, b) => b.totalUses - a.totalUses)
        .slice(0, limit);
    },

    /**
     * 获取成功率最高的 Skills
     */
    getMostSuccessfulSkills(limit: number = 10): SkillUsageStats[] {
      return Array.from(skillStats.values())
        .filter(s => s.totalUses > 0)
        .sort((a, b) => b.successRate - a.successRate)
        .slice(0, limit);
    },

    /**
     * 获取管理统计概览
     */
    getOverview(): {
      totalSkills: number;
      builtinSkills: number;
      customSkills: number;
      enabledSkills: number;
      disabledSkills: number;
      totalUses: number;
      overallSuccessRate: number;
      categoryStats: Record<string, { count: number; uses: number }>;
    } {
      const builtinCount = Object.keys(SKILLS).length;
      const customCount = customSkills.size;
      const enabledCount = Array.from(skillStatuses.values()).filter(s => s === 'enabled').length;
      const disabledCount = Array.from(skillStatuses.values()).filter(s => s === 'disabled').length;
      const totalUses = Array.from(skillStats.values()).reduce((sum, s) => sum + s.totalUses, 0);
      const overallSuccessRate = totalUses > 0
        ? Array.from(skillStats.values()).reduce((sum, s) => sum + s.successCount, 0) / totalUses
        : 0;

      const categoryStats: Record<string, { count: number; uses: number }> = {};
      for (const [category, skills] of Object.entries(SKILL_CATEGORIES)) {
        const uses = skills.skills.reduce((sum, name) => sum + (skillStats.get(name)?.totalUses ?? 0), 0);
        categoryStats[category] = { count: skills.skills.length, uses };
      }

      return {
        totalSkills: builtinCount + customCount,
        builtinSkills: builtinCount,
        customSkills: customCount,
        enabledSkills: enabledCount,
        disabledSkills: disabledCount,
        totalUses,
        overallSuccessRate,
        categoryStats,
      };
    },

    /**
     * 生成统计报告
     */
    generateStatsReport(): string {
      const overview = this.getOverview();
      const mostUsed = this.getMostUsedSkills(5);
      const mostSuccessful = this.getMostSuccessfulSkills(5);

      const lines: string[] = [];
      lines.push('## Skill 系统统计报告');
      lines.push('');
      lines.push(`### 概览`);
      lines.push(`- 总技能数：${overview.totalSkills}`);
      lines.push(`- 内置技能：${overview.builtinSkills}`);
      lines.push(`- 自定义技能：${overview.customSkills}`);
      lines.push(`- 已启用：${overview.enabledSkills}`);
      lines.push(`- 已禁用：${overview.disabledSkills}`);
      lines.push(`- 总使用次数：${overview.totalUses}`);
      lines.push(`- 整体成功率：${(overview.overallSuccessRate * 100).toFixed(1)}%`);
      lines.push('');

      lines.push(`### 分类统计`);
      for (const [category, stat] of Object.entries(overview.categoryStats)) {
        lines.push(`- ${category}: ${stat.count} 个技能, ${stat.uses} 次使用`);
      }
      lines.push('');

      lines.push(`### 最常用技能`);
      for (const stat of mostUsed) {
        lines.push(`- ${stat.skillName}: ${stat.totalUses} 次 (成功率 ${(stat.successRate * 100).toFixed(1)}%)`);
      }
      lines.push('');

      lines.push(`### 最高成功率技能`);
      for (const stat of mostSuccessful) {
        lines.push(`- ${stat.skillName}: ${(stat.successRate * 100).toFixed(1)}% (${stat.successCount}/${stat.totalUses})`);
      }

      return lines.join('\n');
    },

    // ==================== 分类管理 ====================

    /**
     * 获取所有分类
     */
    getCategories(): Record<string, { name: string; skills: string[] }> {
      return SKILL_CATEGORIES;
    },

    /**
     * 获取分类下的 Skills
     */
    getCategorySkills(category: string): SkillDefinition[] {
      const categoryInfo = SKILL_CATEGORIES[category as keyof typeof SKILL_CATEGORIES];
      if (!categoryInfo) return [];

      return categoryInfo.skills
        .map(name => SKILLS[name] || customSkills.get(name))
        .filter((skill): skill is SkillDefinition => skill !== undefined)
        .filter(skill => skillStatuses.get(skill.name) !== 'disabled');
    },

    /**
     * 添加自定义分类
     */
    addCustomCategory(name: string, skills: string[]): boolean {
      // 注意：SKILL_CATEGORIES 是 const，无法直接添加
      // 自定义分类信息通过 customSkills 的 category 字段维护
      return true;
    },
  };
}

export default {
  getSkillManager,
};
