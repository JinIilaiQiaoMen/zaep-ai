/**
 * Skill 自动发现
 *
 * 扫描指定目录下的 skill 描述文件，解析 SKILL.md 格式，
 * 自动注册到系统，支持热加载和完整性验证
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

import {
  registerSkill,
  registerSkills,
  unregisterSkill,
  type SkillDefinition,
} from './skill-engine';

// ==================== 类型定义 ====================

/**
 * SKILL.md 描述文件格式
 */
export interface SkillManifest {
  /** 技能名称 */
  name: string;
  /** 命令名 */
  command: string;
  /** 描述 */
  description: string;
  /** 分类 */
  category: string;
  /** 是否需要项目 */
  requiresProject?: boolean;
  /** 是否需要 Git */
  requiresGit?: boolean;
  /** 技能 Prompt */
  prompt: string;
  /** 版本 */
  version?: string;
  /** 作者 */
  author?: string;
  /** 标签 */
  tags?: string[];
  /** 依赖的其他技能 */
  dependencies?: string[];
  /** 输入参数定义 */
  inputParams?: SkillInputParam[];
  /** 输出格式 */
  outputFormat?: string;
}

/**
 * 技能输入参数
 */
export interface SkillInputParam {
  /** 参数名 */
  name: string;
  /** 参数类型 */
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  /** 描述 */
  description?: string;
  /** 是否必填 */
  required?: boolean;
  /** 默认值 */
  defaultValue?: unknown;
}

/**
 * 发现结果
 */
export interface DiscoveryResult {
  /** 已发现的技能 */
  discovered: SkillDefinition[];
  /** 验证失败的技能 */
  invalid: InvalidSkill[];
  /** 扫描的目录数 */
  directoriesScanned: number;
  /** 扫描的文件数 */
  filesScanned: number;
  /** 发现耗时（毫秒） */
  duration: number;
  /** 发现时间 */
  timestamp: string;
}

/**
 * 无效技能记录
 */
export interface InvalidSkill {
  /** 文件路径 */
  path: string;
  /** 名称 */
  name?: string;
  /** 缺失字段 */
  missingFields: string[];
  /** 验证错误 */
  errors: string[];
}

/**
 * 发现配置
 */
export interface DiscoveryConfig {
  /** 扫描目录列表 */
  scanDirectories: string[];
  /** 描述文件名模式 */
  manifestPattern: string;
  /** 是否启用热加载 */
  enableHotLoad: boolean;
  /** 热加载检查间隔（毫秒） */
  hotLoadInterval: number;
  /** 是否验证完整性 */
  validateIntegrity: boolean;
  /** 必填字段列表 */
  requiredFields: string[];
}

// ==================== SKILL.md 解析器 ====================

/**
 * 解析 SKILL.md 格式的内容
 *
 * SKILL.md 格式示例：
 * ```
 * ---
 * name: my-skill
 * command: my-skill
 * description: 我的自定义技能
 * category: development
 * version: 1.0.0
 * author: team
 * ---
 *
 * # Skill Prompt
 *
 * 你是一个 XXX 专家...
 * ```
 */
export function parseSkillManifest(content: string): SkillManifest | null {
  try {
    // 提取 YAML front matter
    const frontMatterMatch = content.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
    if (!frontMatterMatch) {
      // 尝试 JSON 格式
      try {
        const jsonManifest = JSON.parse(content);
        if (jsonManifest.name && jsonManifest.command) {
          return jsonManifest as SkillManifest;
        }
      } catch {
        return null;
      }
      return null;
    }

    const frontMatter = frontMatterMatch[1];
    const promptContent = content.substring(frontMatterMatch[0].length).trim();

    // 简单解析 YAML front matter（不依赖外部 YAML 解析库）
    const manifest: Partial<SkillManifest> = {};

    for (const line of frontMatter.split('\n')) {
      const colonIndex = line.indexOf(':');
      if (colonIndex === -1) continue;

      const key = line.substring(0, colonIndex).trim();
      const value = line.substring(colonIndex + 1).trim();

      // 处理列表值（如 tags: [a, b, c]）
      if (value.startsWith('[') && value.endsWith(']')) {
        const listValue = value
          .substring(1, value.length - 1)
          .split(',')
          .map(item => item.trim().replace(/^["']|["']$/g, ''));
        (manifest as any)[key] = listValue;
        continue;
      }

      // 处理布尔值
      if (value === 'true') {
        (manifest as any)[key] = true;
        continue;
      }
      if (value === 'false') {
        (manifest as any)[key] = false;
        continue;
      }

      // 处理数字
      if (/^\d+$/.test(value)) {
        (manifest as any)[key] = parseInt(value);
        continue;
      }

      // 字符串值
      (manifest as any)[key] = value.replace(/^["']|["']$/g, '');
    }

    // 提取 Prompt 内容
    // 如果有 # Skill Prompt 标记，提取标记后的内容
    const promptSection = promptContent.match(/^#\s+.*(?:Prompt|prompt|描述|说明)[^\n]*\n([\s\S]*)/);
    manifest.prompt = promptSection ? promptSection[1].trim() : promptContent || '';

    if (!manifest.name || !manifest.command) {
      return null;
    }

    return manifest as SkillManifest;
  } catch {
    return null;
  }
}

/**
 * 将 SkillManifest 转换为 SkillDefinition
 */
export function manifestToDefinition(manifest: SkillManifest): SkillDefinition {
  return {
    name: manifest.name,
    command: manifest.command,
    description: manifest.description,
    category: manifest.category as SkillDefinition['category'],
    requiresProject: manifest.requiresProject,
    requiresGit: manifest.requiresGit,
    prompt: manifest.prompt,
  };
}

// ==================== Skill 发现器 ====================

/**
 * 已发现的技能缓存
 */
const discoveredSkills: Map<string, SkillDefinition> = new Map();
const fileTimestamps: Map<string, number> = new Map();

/** 目录扫描时跳过的目录名 */
const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  '.next',
  '.turbo',
  'dist',
  'build',
  'out',
  'coverage',
]);

/** 递归深度上限，防御性限制异常目录结构 */
const MAX_SCAN_DEPTH = 8;

/** 把简单通配符模式（如 *.md）转为正则 */
function patternToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i');
}

/**
 * 递归收集匹配模式的文件
 *
 * 返回命中的文件路径与遍历过的目录数，供发现结果统计。
 */
async function collectManifestFiles(
  rootDir: string,
  pattern: string
): Promise<{ files: string[]; directories: number }> {
  const matcher = patternToRegExp(pattern);
  const files: string[] = [];
  let directories = 0;

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > MAX_SCAN_DEPTH) {
      return;
    }

    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return; // 目录不可读，跳过
    }

    directories += 1;

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRECTORIES.has(entry.name)) {
          continue;
        }
        await walk(fullPath, depth + 1);
      } else if (entry.isFile() && matcher.test(entry.name)) {
        files.push(fullPath);
      }
    }
  }

  await walk(rootDir, 0);
  return { files, directories };
}

/** 热加载定时器（模块级，避免重复启动） */
let hotLoadTimer: ReturnType<typeof setInterval> | null = null;

/**
 * 获取 Skill 发现器实例
 */
export function getSkillDiscovery(config?: Partial<DiscoveryConfig>) {
  const discoveryConfig: DiscoveryConfig = {
    scanDirectories: config?.scanDirectories || ['src/lib/skills/custom', 'skills'],
    manifestPattern: config?.manifestPattern || 'SKILL.md',
    enableHotLoad: config?.enableHotLoad ?? true,
    hotLoadInterval: config?.hotLoadInterval ?? 30000,
    validateIntegrity: config?.validateIntegrity ?? true,
    requiredFields: config?.requiredFields || ['name', 'command', 'description', 'category', 'prompt'],
  };

  return {
    // ==================== 发现 ====================

    /**
     * 执行技能发现（扫描文件系统）
     *
     * 遍历 scanDirectories 下所有匹配 manifestPattern 的文件，
     * 解析 SKILL.md 并做完整性校验；解析失败或校验不通过的记录到
     * invalid 中，不影响其余技能加载。仅在服务端（Node 运行时）可用。
     */
    async discover(): Promise<DiscoveryResult> {
      const startTime = Date.now();
      const discovered: SkillDefinition[] = [];
      const invalid: InvalidSkill[] = [];
      let directoriesScanned = 0;
      let filesScanned = 0;

      for (const dir of discoveryConfig.scanDirectories) {
        const rootDir = path.isAbsolute(dir) ? dir : path.resolve(process.cwd(), dir);

        let stat;
        try {
          stat = await fs.stat(rootDir);
        } catch {
          continue; // 目录不存在，跳过
        }
        if (!stat.isDirectory()) {
          continue;
        }

        const { files, directories } = await collectManifestFiles(
          rootDir,
          discoveryConfig.manifestPattern
        );
        directoriesScanned += directories;

        for (const filePath of files) {
          filesScanned += 1;

          let content: string;
          try {
            content = await fs.readFile(filePath, 'utf-8');
          } catch (error) {
            invalid.push({
              path: filePath,
              missingFields: [],
              errors: [`文件读取失败: ${error instanceof Error ? error.message : String(error)}`],
            });
            continue;
          }

          const manifest = parseSkillManifest(content);
          if (!manifest) {
            invalid.push({
              path: filePath,
              missingFields: [],
              errors: ['无法解析 SKILL.md 格式'],
            });
            continue;
          }

          if (discoveryConfig.validateIntegrity) {
            const validation = this.validateManifest(manifest);
            if (!validation.valid) {
              invalid.push({
                path: filePath,
                name: manifest.name,
                missingFields: validation.missingFields,
                errors: validation.errors,
              });
              continue;
            }
          }

          const definition = manifestToDefinition(manifest);
          discoveredSkills.set(definition.name, definition);

          try {
            const fileStat = await fs.stat(filePath);
            fileTimestamps.set(filePath, fileStat.mtimeMs);
          } catch {
            fileTimestamps.set(filePath, Date.now());
          }

          discovered.push(definition);
        }
      }

      // 将本次发现的技能注入引擎动态登记表，
      // 使其可被 executeSkill / detectSkillCall / 技能列表直接使用
      registerSkills(discovered);

      const result: DiscoveryResult = {
        discovered,
        invalid,
        directoriesScanned,
        filesScanned,
        duration: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      };

      console.log(
        `[SkillDiscovery] 扫描完成: 目录 ${directoriesScanned} 个, 文件 ${filesScanned} 个, ` +
          `成功 ${discovered.length} 个, 无效 ${invalid.length} 个, 耗时 ${result.duration}ms`
      );

      return result;
    },

    /**
     * 启动热加载：按 hotLoadInterval 周期性重新扫描
     *
     * @param onUpdate 发现新技能时回调
     * @returns 停止函数
     */
    startHotLoad(onUpdate?: (result: DiscoveryResult) => void): () => void {
      if (!discoveryConfig.enableHotLoad) {
        return () => {};
      }

      this.stopHotLoad();

      hotLoadTimer = setInterval(() => {
        void this.discover()
          .then((result) => {
            if (result.discovered.length > 0) {
              onUpdate?.(result);
            }
          })
          .catch((error) => {
            console.warn(
              `[SkillDiscovery] 热加载扫描失败: ${error instanceof Error ? error.message : String(error)}`
            );
          });
      }, discoveryConfig.hotLoadInterval);

      // 不阻塞进程退出
      (hotLoadTimer as unknown as { unref?: () => void }).unref?.();

      return () => this.stopHotLoad();
    },

    /** 停止热加载 */
    stopHotLoad(): void {
      if (hotLoadTimer) {
        clearInterval(hotLoadTimer);
        hotLoadTimer = null;
      }
    },

    /**
     * 从内容中发现技能（适用于运行时动态加载）
     */
    discoverFromContent(content: string, path: string): SkillDefinition | null {
      const manifest = parseSkillManifest(content);
      if (!manifest) {
        return null;
      }

      // 验证
      if (discoveryConfig.validateIntegrity) {
        const validation = this.validateManifest(manifest);
        if (!validation.valid) {
          console.warn(`[SkillDiscovery] Invalid manifest at ${path}: ${validation.errors.join(', ')}`);
          return null;
        }
      }

      const definition = manifestToDefinition(manifest);
      discoveredSkills.set(definition.name, definition);
      registerSkill(definition);
      fileTimestamps.set(path, Date.now());

      return definition;
    },

    /**
     * 批量从内容中发现技能
     */
    discoverFromContents(contents: Array<{ content: string; path: string }>): DiscoveryResult {
      const startTime = Date.now();
      const discovered: SkillDefinition[] = [];
      const invalid: InvalidSkill[] = [];

      for (const { content, path } of contents) {
        const manifest = parseSkillManifest(content);

        if (!manifest) {
          invalid.push({
            path,
            missingFields: [],
            errors: ['无法解析 SKILL.md 格式'],
          });
          continue;
        }

        if (discoveryConfig.validateIntegrity) {
          const validation = this.validateManifest(manifest);
          if (!validation.valid) {
            invalid.push({
              path,
              name: manifest.name,
              missingFields: validation.missingFields,
              errors: validation.errors,
            });
            continue;
          }
        }

        const definition = manifestToDefinition(manifest);
        discoveredSkills.set(definition.name, definition);
        fileTimestamps.set(path, Date.now());
        discovered.push(definition);
      }

      registerSkills(discovered);

      return {
        discovered,
        invalid,
        directoriesScanned: contents.length,
        filesScanned: contents.length,
        duration: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      };
    },

    // ==================== 热加载 ====================

    /**
     * 检查是否有文件变更需要重新加载
     */
    checkForUpdates(contents: Array<{ content: string; path: string }>): SkillDefinition[] {
      const updated: SkillDefinition[] = [];

      for (const { content, path } of contents) {
        const lastTimestamp = fileTimestamps.get(path);

        // 如果文件是新出现的或内容变化了，重新解析
        if (!lastTimestamp) {
          const definition = this.discoverFromContent(content, path);
          if (definition) updated.push(definition);
        }
      }

      return updated;
    },

    /**
     * 重新加载所有技能
     */
    reload(contents: Array<{ content: string; path: string }>): DiscoveryResult {
      this.clear();
      return this.discoverFromContents(contents);
    },

    // ==================== 验证 ====================

    /**
     * 验证 SkillManifest 的完整性
     */
    validateManifest(manifest: SkillManifest): {
      valid: boolean;
      missingFields: string[];
      errors: string[];
    } {
      const missingFields: string[] = [];
      const errors: string[] = [];

      // 检查必填字段
      for (const field of discoveryConfig.requiredFields) {
        if (!(field in manifest) || !manifest[field as keyof SkillManifest]) {
          missingFields.push(field);
        }
      }

      // 验证名称格式
      if (manifest.name) {
        if (!/^[a-z0-9_-]+$/.test(manifest.name)) {
          errors.push('name 必须只包含小写字母、数字、下划线和连字符');
        }
        if (manifest.name.length > 50) {
          errors.push('name 长度不能超过 50');
        }
      }

      // 验证命令格式
      if (manifest.command) {
        if (!/^[a-z0-9_-]+$/.test(manifest.command)) {
          errors.push('command 必须只包含小写字母、数字、下划线和连字符');
        }
      }

      // 验证分类
      const validCategories = ['planning', 'development', 'testing', 'deployment', 'security'];
      if (manifest.category && !validCategories.includes(manifest.category)) {
        errors.push(`category 必须是以下之一：${validCategories.join(', ')}`);
      }

      // 验证 Prompt
      if (manifest.prompt) {
        if (manifest.prompt.length < 50) {
          errors.push('prompt 内容太短，至少需要 50 个字符');
        }
        if (manifest.prompt.length > 5000) {
          errors.push('prompt 内容太长，不能超过 5000 个字符');
        }
      }

      // 验证版本格式
      if (manifest.version && !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
        errors.push('version 必须符合 semver 格式（如 1.0.0）');
      }

      return {
        valid: missingFields.length === 0 && errors.length === 0,
        missingFields,
        errors,
      };
    },

    // ==================== 查询 ====================

    /**
     * 获取所有已发现的技能
     */
    getDiscoveredSkills(): SkillDefinition[] {
      return Array.from(discoveredSkills.values());
    },

    /**
     * 根据名称获取技能
     */
    getSkillByName(name: string): SkillDefinition | undefined {
      return discoveredSkills.get(name);
    },

    /**
     * 获取配置
     */
    getConfig(): DiscoveryConfig {
      return discoveryConfig;
    },

    /**
     * 获取文件时间戳记录
     */
    getFileTimestamps(): Map<string, number> {
      return new Map(fileTimestamps);
    },

    /**
     * 清除已发现的技能（同时从引擎动态登记表注销）
     */
    clear(): void {
      for (const name of discoveredSkills.keys()) {
        unregisterSkill(name);
      }
      discoveredSkills.clear();
      fileTimestamps.clear();
    },
  };
}

export default {
  getSkillDiscovery,
  parseSkillManifest,
  manifestToDefinition,
};
