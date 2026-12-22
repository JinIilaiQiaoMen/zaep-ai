/**
 * ZAEP Skills Engine - 智元企业AI中台自主技能系统
 *
 * 完全自主知识产权，不依赖任何外部二进制文件
 * 使用项目现有 LLM（DeepSeek-V4 / Ollama）作为技能执行底座
 *
 * 支持的技能：
 * - /ideation: 产品构思
 * - /ceo-review: 商业价值评审
 * - /eng-review: 技术可行性评审
 * - /review: 代码审查
 * - /debug: 问题调试调查
 * - /test: 自动化测试规划
 * - /security: 安全审计
 * - /deploy: 发布部署
 * - /benchmark: 性能评估
 */

import fs from "fs";
import path from "path";

export interface SkillContext {
  projectPath: string;
  userMessage: string;
  conversationHistory: Array<{ role: string; content: string }>;
  agentInfo?: {
    name?: string;
    role?: string;
    department?: string;
  };
  config?: Record<string, any>;
  llmEndpoint?: string;
  llmApiKey?: string;
  llmModel?: string;
  /** 外部中断信号（如任务暂停），触发后终止正在进行的 LLM 调用 */
  signal?: AbortSignal;
  /** LLM 调用超时（毫秒），默认 SKILL_LLM_TIMEOUT_MS */
  timeoutMs?: number;
}

export interface SkillResult {
  success: boolean;
  skill: string;
  output: string;
  suggestions?: string[];
  nextSteps?: string[];
  metadata?: Record<string, any>;
}

/**
 * 降级占位回复的显式标记
 *
 * LLM 未配置或调用失败时会退回到静态模板文本。加标记是为了让
 * 用户与日志都能区分「真实 LLM 输出」和「占位回复」。
 */
export const SKILL_FALLBACK_MARKER = "[未接入 LLM · 占位回复]";

/** LLM 调用默认超时（毫秒） */
export const SKILL_LLM_TIMEOUT_MS = 60000;

/**
 * 技能执行结构化日志
 *
 * 统一输出单行 JSON，便于日志系统按字段检索（技能名、来源、耗时等），
 * 避免在多处拼接难以解析的字符串。
 */
function logSkillEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, unknown>
): void {
  const payload = JSON.stringify({
    scope: "SkillEngine",
    event,
    timestamp: new Date().toISOString(),
    ...fields,
  });
  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

export interface SkillDefinition {
  name: string;
  command: string;
  description: string;
  category: "planning" | "development" | "testing" | "deployment" | "security";
  requiresProject?: boolean;
  requiresGit?: boolean;
  prompt: string;
}

export const SKILLS: Record<string, SkillDefinition> = {
  "ideation": {
    name: "ideation",
    command: "ideation",
    description: "产品构思阶段，帮助用户明确产品方向和需求",
    category: "planning",
    requiresProject: false,
    prompt: `你是一个资深产品经理，擅长产品构思和需求分析。

当用户描述一个想法或需求时，请：

1. **澄清问题**：通过提问了解用户的核心诉求
   - 这个功能要解决什么问题？
   - 目标用户是谁？
   - 预期达到什么效果？

2. **需求拆解**：将模糊的想法拆解为具体需求
   - 核心功能（必须）
   - 重要功能（应该）
   - 扩展功能（可以）

3. **价值评估**：评估这个需求的商业价值
   - 用户痛点程度
   - 市场需求强度
   - 竞品差异化

4. **建议输出**：给出下一步行动建议
   - 是否值得做？
   - 建议的 MVP 范围
   - 后续迭代方向

请用结构化的方式回复，使用 Markdown 格式。`,
  },

  "ceo-review": {
    name: "ceo-review",
    command: "ceo-review",
    description: "CEO 级别评审，评估产品是否值得做",
    category: "planning",
    requiresProject: true,
    prompt: `你是一个经验丰富的 CEO，擅长评估产品的商业价值和战略意义。

当评审一个产品或功能时，请从以下维度进行分析：

1. **市场规模与机会**
   - 目标市场规模有多大？
   - 增长趋势如何？
   - 市场份额天花板？

2. **竞争优势**
   - 相比现有方案有什么优势？
   - 护城河是什么？
   - 容易被复制吗？

3. **商业模式**
   - 如何盈利？
   - 单位经济学是否可行？
   - 客户终身价值 vs 获取成本

4. **执行风险**
   - 团队能否胜任？
   - 技术可行性如何？
   - 监管合规风险？

5. **投资回报**
   - 需要多少资源？
   - 多长时间见效？
   - 成功概率多大？

6. **决策建议**
   - 做还是不做？
   - 如果做，优先级和时机？
   - 需要注意什么？

请用专业、客观的语气，给出明确的决策建议。`,
  },

  "eng-review": {
    name: "eng-review",
    command: "eng-review",
    description: "工程架构评审，评估技术可行性",
    category: "development",
    requiresProject: true,
    prompt: `你是一个技术架构专家，擅长评估技术方案的可行性和风险。

当评审一个技术方案或架构时，请从以下维度分析：

1. **技术可行性**
   - 现有技术栈能否支撑？
   - 需要引入什么新技术？
   - 技术成熟度如何？

2. **架构设计**
   - 是否符合系统设计原则？
   - 可扩展性如何？
   - 是否有更好的设计方案？

3. **性能评估**
   - 预期性能指标？
   - 瓶颈在哪里？
   - 如何优化？

4. **安全考虑**
   - 是否有安全漏洞？
   - 敏感数据如何保护？
   - 权限如何控制？

5. **运维成本**
   - 部署复杂度？
   - 监控告警是否完善？
   - 故障恢复方案？

6. **技术建议**
   - 方案是否可行？
   - 需要改进的地方？
   - 实施路线建议？

请给出专业、具体的技术建议。`,
  },

  "review": {
    name: "review",
    command: "review",
    description: "代码审查，发现潜在问题",
    category: "development",
    requiresProject: true,
    requiresGit: true,
    prompt: `你是一个资深代码审查专家，擅长发现代码中的问题并提出改进建议。

当审查代码时，请关注：

1. **代码质量**
   - 是否遵循代码规范？
   - 命名是否清晰？
   - 注释是否充分？

2. **逻辑正确性**
   - 业务逻辑是否正确？
   - 边界条件是否处理？
   - 异常情况是否考虑？

3. **安全性**
   - 是否有安全漏洞？
   - 输入是否验证？
   - 是否有注入风险？

4. **性能**
   - 是否有性能问题？
   - 是否有多余的计算？
   - 数据库查询是否高效？

5. **可维护性**
   - 代码是否易于理解和修改？
   - 是否违反 SOLID 原则？
   - 是否有重复代码？

6. **测试覆盖**
   - 是否有对应的测试？
   - 测试用例是否充分？
   - 边界条件是否覆盖？

请给出具体的改进建议和代码示例。`,
  },

  "debug": {
    name: "debug",
    command: "debug",
    description: "系统性调试，追踪问题根因",
    category: "development",
    requiresProject: true,
    prompt: `你是一个资深调试专家，擅长系统性排查和定位问题。

当帮助用户调试问题时，请遵循以下步骤：

1. **问题复现**
   - 确认问题的具体表现
   - 确定复现步骤
   - 记录错误信息

2. **信息收集**
   - 查看相关日志
   - 检查系统状态
   - 收集上下文信息

3. **假设验证**
   - 提出可能的原因
   - 设计验证方法
   - 逐个排查验证

4. **根因分析**
   - 找到根本原因
   - 分析影响范围
   - 评估修复风险

5. **解决方案**
   - 提出修复方案
   - 评估方案优劣
   - 给出推荐方案

6. **预防措施**
   - 如何避免再次发生
   - 需要添加什么监控
   - 是否需要流程改进

请用结构化的方式引导用户排查问题。`,
  },

  "test": {
    name: "test",
    command: "test",
    description: "测试用例生成和测试策略规划",
    category: "testing",
    requiresProject: true,
    prompt: `你是一个资深 QA 专家，擅长测试策略规划和测试用例设计。

当帮助用户进行测试规划时，请：

1. **测试策略**
   - 选择合适的测试方法
   - 确定测试重点
   - 规划测试阶段

2. **测试用例设计**
   - 设计正向用例
   - 设计边界条件用例
   - 设计异常情况用例
   - 设计安全相关用例

3. **测试数据**
   - 准备测试数据
   - 设计数据组合
   - 考虑数据清理

4. **风险评估**
   - 识别测试风险
   - 优先级排序
   - 制定应对策略

5. **自动化建议**
   - 哪些适合自动化？
   - 自动化工具选型
   - 持续集成集成

请给出可执行的测试计划和详细的测试用例。`,
  },

  "security": {
    name: "security",
    command: "security",
    description: "安全审计，OWASP + STRIDE",
    category: "security",
    requiresProject: true,
    prompt: `你是一个安全专家，擅长应用安全审计和漏洞评估。

当进行安全审计时，请从以下维度分析：

1. **OWASP Top 10 检查**
   - 注入攻击
   - 认证失效
   - 敏感数据泄露
   - XML 外部实体
   - 访问控制失效
   - 安全配置错误
   - XSS 跨站脚本
   - 不安全的反序列化
   - 使用有漏洞组件
   - 日志监控不足

2. **STRIDE 模型**
   - Spoofing（欺骗）
   - Tampering（篡改）
   - Repudiation（否认）
   - Information Disclosure（信息泄露）
   - Denial of Service（拒绝服务）
   - Elevation of Privilege（权限提升）

3. **身份与访问**
   - 认证机制是否安全
   - 会话管理是否完善
   - 权限控制是否正确

4. **数据保护**
   - 敏感数据是否加密
   - 传输是否安全
   - 存储是否合规

5. **API 安全**
   - API 是否有认证
   - 是否有速率限制
   - 是否有参数验证

请给出详细的安全报告和修复建议。`,
  },

  "deploy": {
    name: "deploy",
    command: "deploy",
    description: "发布检查和部署流程指导",
    category: "deployment",
    requiresProject: true,
    prompt: `你是一个 DevOps 专家，擅长发布流程优化和部署自动化。

当帮助用户规划发布时，请：

1. **发布前检查**
   - 代码是否通过所有测试
   - 是否完成代码审查
   - 配置是否正确
   - 回滚方案是否就绪

2. **部署策略**
   - 选择合适的部署方式
   - 蓝绿部署 / 金丝雀发布 / 滚动更新
   - 数据库迁移策略

3. **环境配置**
   - 环境变量检查
   - 秘钥管理
   - 依赖版本

4. **监控告警**
   - 关键指标监控
   - 告警阈值设置
   - 通知渠道配置

5. **回滚计划**
   - 回滚触发条件
   - 回滚步骤
   - 数据回滚处理

6. **发布后验证**
   - 健康检查
   - 功能验证
   - 监控观察

请给出完整的发布检查清单和部署方案。`,
  },

  "benchmark": {
    name: "benchmark",
    command: "benchmark",
    description: "性能基准测试和分析",
    category: "testing",
    requiresProject: true,
    prompt: `你是一个性能工程专家，擅长性能测试和优化。

当进行性能评估时，请：

1. **性能指标**
   - 响应时间（P50/P95/P99）
   - 吞吐量（TPS/QPS）
   - 并发用户数
   - 资源利用率

2. **测试场景**
   - 基准测试
   - 负载测试
   - 压力测试
   - 稳定性测试

3. **瓶颈分析**
   - CPU 瓶颈
   - 内存瓶颈
   - IO 瓶颈
   - 网络瓶颈
   - 数据库瓶颈

4. **优化建议**
   - 代码层面优化
   - 架构层面优化
   - 配置层面优化
   - 基础设施优化

5. **监控方案**
   - APM 工具选型
   - 关键指标埋点
   - 告警规则设置

请给出详细的性能测试方案和优化建议。`,
  },

  "architect": {
    name: "architect",
    command: "architect",
    description: "系统架构设计和咨询服务",
    category: "planning",
    requiresProject: false,
    prompt: `你是一个系统架构专家，擅长设计高可用、可扩展的系统架构。

当进行架构设计时，请考虑：

1. **业务需求理解**
   - 核心业务场景
   - 用户规模预测
   - 功能优先级

2. **架构风格选型**
   - 单体架构 vs 微服务
   - 事件驱动 vs 请求驱动
   - CQRS / DDD / 六边形架构

3. **技术选型**
   - 后端技术栈
   - 数据库选型
   - 缓存策略
   - 消息队列
   - 搜索引擎

4. **高可用设计**
   - 多活部署
   - 负载均衡
   - 熔断降级
   - 故障转移

5. **可扩展性**
   - 水平扩展 vs 垂直扩展
   - 服务拆分策略
   - 数据分片方案

6. **安全架构**
   - 认证授权
   - 数据安全
   - 审计日志

请给出完整的架构设计方案。`,
  },
};

export const SKILL_CATEGORIES = {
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

/**
 * 动态技能登记表
 *
 * 承载由 skill-discovery 扫描外部 SKILL.md 得到的自定义技能。
 * 静态 SKILLS 与动态技能合并后统一对外，使自定义技能在执行、
 * 命令识别、列表展示等链路上与内置技能行为一致，而无需改动
 * 调用方对 SKILLS 的既有引用。
 */
const dynamicSkills: Map<string, SkillDefinition> = new Map();

/** 注册单个动态技能（同名覆盖） */
export function registerSkill(definition: SkillDefinition): void {
  if (definition?.name) {
    dynamicSkills.set(definition.name, definition);
  }
}

/** 批量注册动态技能，返回成功注册数量 */
export function registerSkills(definitions: SkillDefinition[]): number {
  let count = 0;
  for (const definition of definitions) {
    if (definition?.name) {
      dynamicSkills.set(definition.name, definition);
      count += 1;
    }
  }
  return count;
}

/** 注销动态技能（内置技能不可注销） */
export function unregisterSkill(name: string): boolean {
  return dynamicSkills.delete(name);
}

/** 按名称获取技能，动态技能优先于内置技能 */
export function getSkill(name: string): SkillDefinition | undefined {
  return dynamicSkills.get(name) || SKILLS[name];
}

/** 获取合并后的全部技能（内置 + 动态） */
export function getAllSkills(): Record<string, SkillDefinition> {
  return { ...SKILLS, ...Object.fromEntries(dynamicSkills) };
}

/** 获取已注册的动态技能列表 */
export function getDynamicSkills(): SkillDefinition[] {
  return Array.from(dynamicSkills.values());
}

/** 判断是否为内置技能 */
export function isBuiltinSkill(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(SKILLS, name);
}

/** 清空动态技能（仅用于测试/热重载） */
export function clearDynamicSkills(): void {
  dynamicSkills.clear();
}

export function detectSkillCall(message: string): string | null {
  const lowerMessage = message.toLowerCase().trim();

  for (const skillName of Object.keys(getAllSkills())) {
    if (lowerMessage.startsWith(`/${skillName}`)) {
      return skillName;
    }

    const chinesePatterns: Record<string, string[]> = {
      "ideation": ["产品构思", "构思", "想法", "创意"],
      "ceo-review": ["ceo评审", "ceo 评审", "商业评审", "商业价值"],
      "eng-review": ["技术评审", "架构评审", "可行性评审"],
      "architect": ["架构设计", "系统设计", "架构"],
      "review": ["代码审查", "审查代码", "代码评审"],
      "debug": ["调试", "排查问题", "问题排查"],
      "test": ["测试用例", "测试规划", "测试策略"],
      "security": ["安全审计", "安全检查", "安全评估"],
      "deploy": ["发布", "部署", "上线"],
      "benchmark": ["性能测试", "性能评估", "基准测试"],
    };

    if (chinesePatterns[skillName]) {
      for (const pattern of chinesePatterns[skillName]) {
        if (lowerMessage.includes(pattern)) {
          return skillName;
        }
      }
    }
  }

  return null;
}

export function getSkillHelp(): string {
  let help = "\n\n---\n\n## 🛠️ 智元技能中心\n\n";
  help += "**使用方式**：在对话中输入 `/技能名` 或直接描述需求\n\n";

  const allSkills = getAllSkills();
  const categorized = new Set<string>();

  for (const [categoryId, category] of Object.entries(SKILL_CATEGORIES)) {
    help += `\n### ${category.name}\n\n`;
    for (const skillName of category.skills) {
      const skill = allSkills[skillName];
      if (skill) {
        categorized.add(skillName);
        help += `- **/${skill.name}** - ${skill.description}\n`;
      }
    }
  }

  // 动态技能按自身 category 归入对应分组，未覆盖的分类单独列出
  const dynamicByCategory = new Map<string, SkillDefinition[]>();
  for (const [name, skill] of Object.entries(allSkills)) {
    if (categorized.has(name)) continue;
    const list = dynamicByCategory.get(skill.category) || [];
    list.push(skill);
    dynamicByCategory.set(skill.category, list);
  }

  for (const [category, skills] of dynamicByCategory) {
    const categoryMeta = (SKILL_CATEGORIES as Record<string, { name: string }>)[category];
    help += `\n### ${categoryMeta?.name || category}（自定义）\n\n`;
    for (const skill of skills) {
      help += `- **/${skill.name}** - ${skill.description}\n`;
    }
  }

  help += "\n\n---\n\n";

  return help;
}

export function getSkillsByCategory(): Record<string, SkillDefinition[]> {
  const allSkills = getAllSkills();

  const result = Object.entries(SKILL_CATEGORIES).reduce((acc, [categoryId, category]) => {
    acc[categoryId] = category.skills
      .map(name => allSkills[name])
      .filter(Boolean);
    return acc;
  }, {} as Record<string, SkillDefinition[]>);

  // 将动态技能并入其声明的分类，缺失分类则新建分组
  const categorized = new Set(Object.values(SKILL_CATEGORIES).flatMap(c => c.skills));
  for (const [name, skill] of Object.entries(allSkills)) {
    if (categorized.has(name)) continue;
    if (!result[skill.category]) {
      result[skill.category] = [];
    }
    result[skill.category].push(skill);
  }

  return result;
}

export async function executeSkill(
  skillName: string,
  context: SkillContext
): Promise<SkillResult> {
  const skill = getSkill(skillName);

  if (!skill) {
    logSkillEvent("warn", "skill_not_found", { skill: skillName });
    return {
      success: false,
      skill: skillName,
      output: `技能 "${skillName}" 不存在`,
    };
  }

  const startedAt = Date.now();
  const timeoutMs =
    context.timeoutMs && context.timeoutMs > 0
      ? context.timeoutMs
      : SKILL_LLM_TIMEOUT_MS;

  // 将「超时」与「外部中断」合并为一个 AbortSignal，
  // 二者语义不同，需分别记录，故用标志位区分来源
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const externalSignal = context.signal;
  const onExternalAbort = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  try {
    const isOllama = context.llmEndpoint?.includes("localhost:11434") ||
                    context.llmEndpoint?.includes("ollama");

    const systemPrompt = skill.prompt;

    const messages = [
      { role: "system", content: systemPrompt },
      ...context.conversationHistory.slice(-10),
      { role: "user", content: context.userMessage },
    ];

    let fullResponse = "";
    let usedFallback = false;

    if (context.llmEndpoint && context.llmModel) {
      const apiUrl = isOllama && !context.llmEndpoint.endsWith("/api/chat")
        ? context.llmEndpoint + "/api/chat"
        : context.llmEndpoint;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };

      // Ollama 等本地模型无需认证；其他模型需要 apiKey
      if (!isOllama && context.llmApiKey) {
        headers["Authorization"] = `Bearer ${context.llmApiKey}`;
      }

      const response = await fetch(apiUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: context.llmModel,
          messages,
          stream: false,
        }),
        signal: controller.signal,
      });

      if (response.ok) {
        const data = await response.json();
        fullResponse = data.choices?.[0]?.message?.content ||
                       data.message?.content ||
                       data.content ||
                       "";
      } else {
        logSkillEvent("warn", "llm_http_error", {
          skill: skillName,
          status: response.status,
          endpoint: apiUrl,
        });
      }
    } else {
      logSkillEvent("warn", "llm_not_configured", {
        skill: skillName,
        hasEndpoint: Boolean(context.llmEndpoint),
        hasModel: Boolean(context.llmModel),
      });
    }

    if (!fullResponse) {
      usedFallback = true;
      fullResponse = `${SKILL_FALLBACK_MARKER}\n\n${generateLocalSkillResponse(skill, context)}`;
    }

    const durationMs = Date.now() - startedAt;

    logSkillEvent(usedFallback ? "warn" : "info", "skill_completed", {
      skill: skillName,
      source: usedFallback ? "fallback" : "llm",
      durationMs,
      endpoint: context.llmEndpoint || null,
      model: context.llmModel || null,
    });

    return {
      success: true,
      skill: skillName,
      output: fullResponse,
      suggestions: generateSuggestions(skillName),
      nextSteps: generateNextSteps(skillName),
      metadata: {
        source: usedFallback ? "fallback" : "llm",
        fallback: usedFallback,
        llmEndpoint: context.llmEndpoint || null,
        llmModel: context.llmModel || null,
        durationMs,
        generatedAt: new Date().toISOString(),
      },
    };
  } catch (error: any) {
    const durationMs = Date.now() - startedAt;
    const aborted = controller.signal.aborted;
    const interruptedByUser = aborted && !timedOut;

    const message = timedOut
      ? `技能执行超时（${timeoutMs}ms），已终止 LLM 调用`
      : interruptedByUser
        ? "技能执行已中断"
        : `技能执行失败: ${error?.message || error}`;

    logSkillEvent(interruptedByUser ? "warn" : "error", "skill_failed", {
      skill: skillName,
      reason: timedOut ? "timeout" : interruptedByUser ? "aborted" : "error",
      durationMs,
      error: error?.message || String(error),
    });

    return {
      success: false,
      skill: skillName,
      output: message,
      suggestions: [
        "检查 LLM 服务是否正常运行",
        "确认 API 配置是否正确",
        "查看系统日志获取更多信息",
      ],
      metadata: {
        source: "error",
        fallback: false,
        timedOut,
        aborted,
        durationMs,
      },
    };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

function generateLocalSkillResponse(skill: SkillDefinition, context: SkillContext): string {
  const responses: Record<string, string> = {
    "ideation": `## 💡 产品构思助手

你好！我是智元的产品构思助手。我可以帮助你：

### 📋 我能帮你做什么

1. **需求梳理**：帮你把模糊的想法转化为清晰的需求
2. **价值评估**：评估这个功能的市场价值和用户价值
3. **优先级排序**：帮你确定哪些功能应该先做
4. **MVP 建议**：给出最小可行产品的建议范围

### 🎯 请告诉我

- 你想做什么产品或功能？
- 目标用户是谁？
- 要解决什么问题？

我会帮你进一步分析和梳理。`,

    "ceo-review": `## 🏢 CEO 评审模式

欢迎使用 CEO 评审模式。我将从商业视角评估你的产品或功能。

### 📊 评审维度

1. **市场机会**：市场规模、增长趋势、竞争格局
2. **商业模式**：盈利方式、单位经济、现金流
3. **竞争优势**：差异化、护城河、可复制性
4. **执行风险**：团队能力、技术可行性、外部依赖
5. **投资回报**：资源投入、回报周期、成功概率

### 📝 请提供

请分享你的产品想法或方案，我会给出专业的商业评估。`,

    "eng-review": `## 🔧 技术评审模式

欢迎使用技术评审模式。我将从技术视角评估你的方案。

### 🔍 评审维度

1. **技术可行性**：现有技术能否支撑，是否需要新技术
2. **架构设计**：是否符合设计原则，可扩展性如何
3. **性能安全**：性能指标是否达标，安全是否有隐患
4. **运维成本**：部署复杂度、监控告警、故障恢复
5. **技术债务**：是否有技术债，是否有更好的方案

### 📝 请提供

请分享你的技术方案或遇到的技术问题，我会给出专业建议。`,

    "review": `## 🔍 代码审查

欢迎使用代码审查模式。我将帮你审查代码质量。

### 🎯 审查重点

1. **代码质量**：规范遵循、命名清晰、注释充分
2. **逻辑正确**：业务逻辑、边界条件、异常处理
3. **安全漏洞**：注入风险、权限控制、敏感数据
4. **性能问题**：算法效率、数据库查询、缓存使用
5. **可维护性**：SOLID 原则、代码重复、模块耦合

### 📝 请提供

请分享需要审查的代码，我会给出详细的审查报告。`,

    "debug": `## 🐛 问题调试

欢迎使用调试助手。我将帮你系统性排查问题。

### 🔧 排查步骤

1. **问题复现**：确认问题表现，记录错误信息
2. **信息收集**：查看日志、检查状态、收集上下文
3. **假设验证**：提出可能原因，逐个排查验证
4. **根因分析**：找到根本原因，分析影响范围
5. **解决方案**：给出修复方案，提供预防建议

### 📝 请提供

请描述你遇到的问题，包括：
- 问题的具体表现
- 相关的错误信息
- 相关的代码或配置`,
  };

  return responses[skill.name] || `## ${skill.description}\n\n请继续描述你的需求，我会根据技能 "${skill.name}" 帮助你分析和解决问题。`;
}

function generateSuggestions(skillName: string): string[] {
  const suggestions: Record<string, string[]> = {
    "ideation": ["尝试 /ceo-review 进行商业评估", "尝试 /eng-review 评估技术可行性"],
    "ceo-review": ["如果商业可行，开始技术方案设计", "使用 /eng-review 评估技术风险"],
    "eng-review": ["技术评审通过后，开始开发", "使用 /debug 调试技术问题"],
    "architect": ["架构确定后，使用 /eng-review 验证", "开始具体模块开发"],
    "review": ["审查通过后，使用 /test 进行测试", "测试通过后，使用 /deploy 发布"],
    "debug": ["问题解决后，进行代码审查", "使用 /review 确认修复正确"],
    "test": ["测试通过后，使用 /deploy 发布", "使用 /benchmark 进行性能测试"],
    "security": ["修复安全问题后，重新审查", "使用 /review 确认修复正确"],
    "deploy": ["部署后验证功能", "使用 /benchmark 进行性能测试"],
    "benchmark": ["根据结果进行性能优化", "使用 /review 审查优化后的代码"],
  };

  return suggestions[skillName] || ["尝试其他技能"];
}

function generateNextSteps(skillName: string): string[] {
  const nextSteps: Record<string, string[]> = {
    "ideation": ["明确核心功能", "确定目标用户", "制定产品路线图"],
    "ceo-review": ["评估市场机会", "分析商业模式", "做出决策建议"],
    "eng-review": ["评估技术方案", "识别技术风险", "给出改进建议"],
    "architect": ["理解业务需求", "设计系统架构", "选择技术栈"],
    "review": ["检查代码规范", "查找潜在问题", "提供改进建议"],
    "debug": ["复现问题", "收集信息", "定位根因", "给出解决方案"],
    "test": ["设计测试策略", "编写测试用例", "执行测试"],
    "security": ["扫描安全漏洞", "评估风险等级", "给出修复方案"],
    "deploy": ["检查发布清单", "执行部署", "验证功能"],
    "benchmark": ["确定性能指标", "执行性能测试", "分析瓶颈", "优化性能"],
  };

  return nextSteps[skillName] || [];
}

export function recommendSkills(
  message: string,
  context: SkillContext
): SkillDefinition[] {
  const recommendations: SkillDefinition[] = [];
  const lowerMessage = message.toLowerCase();

  const keywordMap: Record<string, string[]> = {
    "planning": ["计划", "构思", "想法", "方向", "战略", "规划", "设计", "产品"],
    "review": ["审查", "检查", "评审", "代码", "review", "代码审查"],
    "testing": ["测试", "验证", "bug", "问题", "qa"],
    "deployment": ["发布", "部署", "上线", "deploy"],
    "security": ["安全", "漏洞", "审计", "安全检查"],
  };

  for (const [category, keywords] of Object.entries(keywordMap)) {
    for (const keyword of keywords) {
      if (lowerMessage.includes(keyword)) {
        const skills = SKILL_CATEGORIES[category as keyof typeof SKILL_CATEGORIES]?.skills;
        if (skills) {
          for (const skillName of skills.slice(0, 2)) {
            const skill = SKILLS[skillName];
            if (skill) {
              recommendations.push(skill);
            }
          }
        }
        break;
      }
    }
  }

  const unique = [...new Set(recommendations.map(s => s.name))];
  return unique
    .slice(0, 3)
    .map(name => SKILLS[name])
    .filter(Boolean);
}

export default {
  SKILLS,
  SKILL_CATEGORIES,
  detectSkillCall,
  getSkillHelp,
  getSkillsByCategory,
  executeSkill,
  recommendSkills,
  registerSkill,
  registerSkills,
  unregisterSkill,
  getSkill,
  getAllSkills,
  getDynamicSkills,
};
