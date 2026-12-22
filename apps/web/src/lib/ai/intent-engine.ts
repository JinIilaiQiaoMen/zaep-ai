/**
 * ZAEP Intent Engine - 智能意图识别与自动技能调用
 *
 * 功能：
 * - 智能意图识别
 * - 自动技能匹配
 * - 外部工具调用
 * - 工作流编排
 */

export interface IntentResult {
  intent: string;
  confidence: number;
  skill?: string;
  action?: string;
  entities?: Record<string, any>;
  parameters?: Record<string, any>;
  needsExternalCall?: boolean;
  externalService?: string;
}

export interface IntentPattern {
  intent: string;
  patterns: RegExp[];
  skill?: string;
  action?: string;
  keywords: string[];
  confidence: number;
  externalService?: string;
  needsWebSearch?: boolean;
}

export const INTENT_PATTERNS: IntentPattern[] = [
  {
    intent: "news",
    patterns: [
      /新闻|热点|头条|今日|最新/i,
      /今天.*什么|今天.*事/i,
      /有什么.*新/i,
    ],
    keywords: ["新闻", "热点", "头条", "今日", "最新消息"],
    confidence: 0.9,
    needsWebSearch: true,
  },
  {
    intent: "weather",
    patterns: [
      /天气|气温|下雨|下雪|温度/i,
      /要不要带伞|穿什么/i,
    ],
    keywords: ["天气", "气温", "温度", "下雨", "下雪"],
    confidence: 0.9,
    externalService: "weather",
  },
  {
    intent: "search",
    patterns: [
      /搜索|查找|查询|帮我找/i,
      /什么是|哪有|哪里有/i,
    ],
    keywords: ["搜索", "查找", "查询", "帮我找"],
    confidence: 0.85,
    needsWebSearch: true,
  },
  {
    intent: "code_review",
    patterns: [
      /审查|review|检查.*代码/i,
      /看看.*代码|代码.*问题/i,
    ],
    keywords: ["代码审查", "代码检查", "review"],
    skill: "review",
    confidence: 0.9,
  },
  {
    intent: "debug",
    patterns: [
      /调试|debug|排查|问题|报错|错误|bug/i,
      /出了什么问题|为什么.*不行/i,
    ],
    keywords: ["调试", "排查问题", "报错", "bug"],
    skill: "debug",
    confidence: 0.9,
  },
  {
    intent: "planning",
    patterns: [
      /计划|规划|设计|构思|想法/i,
      /我想.*做|打算.*做|要开发/i,
    ],
    keywords: ["计划", "规划", "设计", "构思", "想法"],
    skill: "ideation",
    confidence: 0.85,
  },
  {
    intent: "architecture",
    patterns: [
      /架构|架构设计|系统设计/i,
      /应该.*怎么|如何.*设计/i,
    ],
    keywords: ["架构", "架构设计", "系统设计"],
    skill: "architect",
    confidence: 0.9,
  },
  {
    intent: "business_review",
    patterns: [
      /商业|ceo|值不值得|有没有前景/i,
      /能不能做|要不要做/i,
    ],
    keywords: ["商业评估", "ceo评审", "值不值得"],
    skill: "ceo-review",
    confidence: 0.9,
  },
  {
    intent: "tech_review",
    patterns: [
      /技术|可行|能不能实现|技术方案/i,
      /怎么.*实现|能否.*实现/i,
    ],
    keywords: ["技术评审", "可行性", "技术方案"],
    skill: "eng-review",
    confidence: 0.9,
  },
  {
    intent: "testing",
    patterns: [
      /测试|测试用例|qa/i,
      /怎么.*测试|需要.*测试/i,
    ],
    keywords: ["测试", "测试用例", "qa"],
    skill: "test",
    confidence: 0.9,
  },
  {
    intent: "deployment",
    patterns: [
      /部署|发布|上线|deploy/i,
      /怎么.*部署|如何.*发布/i,
    ],
    keywords: ["部署", "发布", "上线"],
    skill: "deploy",
    confidence: 0.9,
  },
  {
    intent: "security",
    patterns: [
      /安全|漏洞|审计|security/i,
      /有没有.*安全|是否.*安全/i,
    ],
    keywords: ["安全", "安全审计", "漏洞"],
    skill: "security",
    confidence: 0.9,
  },
  {
    intent: "performance",
    patterns: [
      /性能|benchmark|优化|慢/i,
      /怎么.*优化|性能.*如何/i,
    ],
    keywords: ["性能", "benchmark", "优化"],
    skill: "benchmark",
    confidence: 0.9,
  },
  {
    intent: "task_create",
    patterns: [
      /创建.{0,4}任务|新建.{0,4}任务|发布任务/i,
      /帮我.*任务|记录.*任务/i,
    ],
    keywords: ["创建任务", "新建任务", "发布任务"],
    action: "create_task",
    confidence: 0.95,
  },
  {
    intent: "agent_create",
    patterns: [
      /创建智能体|新建智能体|添加.*智能体/i,
      /需要一个.*助手|添加.*agent/i,
    ],
    keywords: ["创建智能体", "新建智能体", "添加智能体"],
    action: "create_agent",
    confidence: 0.95,
  },
  {
    intent: "list_tasks",
    patterns: [
      /查看任务|任务列表|有哪些任务/i,
      /我的任务|待办.*什么/i,
    ],
    keywords: ["查看任务", "任务列表", "有哪些任务"],
    action: "get_tasks",
    confidence: 0.95,
  },
  {
    intent: "list_agents",
    patterns: [
      /查看智能体|智能体列表|团队成员/i,
      /有哪些.*智能体|团队.*谁/i,
    ],
    keywords: ["查看智能体", "智能体列表", "团队成员"],
    action: "get_agents",
    confidence: 0.95,
  },
  {
    intent: "knowledge_query",
    patterns: [
      /知识库|文档|资料|知识.*查询/i,
      /之前.*说过|我记得/i,
    ],
    keywords: ["知识库", "文档", "知识查询"],
    action: "knowledge_query",
    confidence: 0.85,
  },
  {
    intent: "translate",
    patterns: [
      /翻译|英文|english|翻译成/i,
      /帮我翻|怎么.*说/i,
    ],
    keywords: ["翻译", "翻译成", "英文"],
    confidence: 0.85,
  },
  {
    intent: "calculate",
    patterns: [
      /计算|算|等于多少|多少钱/i,
      /帮我算|总计/i,
    ],
    keywords: ["计算", "算", "等于"],
    confidence: 0.9,
  },
];

export function detectIntent(message: string): IntentResult {
  const lowerMessage = message.toLowerCase().trim();
  let bestMatch: IntentResult = {
    intent: "general",
    confidence: 0,
  };

  for (const pattern of INTENT_PATTERNS) {
    for (const regex of pattern.patterns) {
      if (regex.test(lowerMessage)) {
        if (pattern.confidence > bestMatch.confidence) {
          bestMatch = {
            intent: pattern.intent,
            confidence: pattern.confidence,
            skill: pattern.skill,
            action: pattern.action,
            needsExternalCall: pattern.needsWebSearch || pattern.externalService !== undefined,
            externalService: pattern.externalService,
            entities: extractEntities(message, pattern),
          };
        }
        break;
      }
    }

    if (bestMatch.confidence >= 0.9) {
      break;
    }
  }

  for (const pattern of INTENT_PATTERNS) {
    for (const keyword of pattern.keywords) {
      if (lowerMessage.includes(keyword)) {
        if (pattern.confidence > bestMatch.confidence) {
          bestMatch = {
            intent: pattern.intent,
            confidence: pattern.confidence,
            skill: pattern.skill,
            action: pattern.action,
            needsExternalCall: pattern.needsWebSearch || pattern.externalService !== undefined,
            externalService: pattern.externalService,
            entities: extractEntities(message, pattern),
          };
        }
        break;
      }
    }
  }

  return bestMatch;
}

function extractEntities(message: string, pattern: IntentPattern): Record<string, any> {
  const entities: Record<string, any> = {};

  switch (pattern.intent) {
    case "weather":
      const cityMatch = message.match(/(北京|上海|广州|深圳|杭州|成都|武汉|西安|南京|重庆)/);
      if (cityMatch) {
        entities.city = cityMatch[1];
      }
      break;

    case "news":
      const topicMatch = message.match(/关于(.+?)的?新闻|(.+?).*热点/);
      if (topicMatch) {
        entities.topic = topicMatch[1] || topicMatch[2];
      }
      entities.time = "today";
      break;

    case "translate":
      const translateMatch = message.match(/把(.+?)翻译成(.+)/i);
      if (translateMatch) {
        entities.text = translateMatch[1];
        entities.targetLang = translateMatch[2];
      }
      break;

    case "search":
      const searchMatch = message.match(/搜索|查找|查询|帮我找/);
      if (searchMatch) {
        entities.query = message.replace(/搜索|查找|查询|帮我找/gi, "").trim();
      }
      break;

    default:
      break;
  }

  return entities;
}

export function shouldAutoInvoke(intent: IntentResult): boolean {
  return intent.confidence >= 0.85 && !!(intent.skill || intent.action);
}

export function getSkillForIntent(intent: string): string | null {
  const pattern = INTENT_PATTERNS.find(p => p.intent === intent);
  return pattern?.skill || null;
}

export function getActionForIntent(intent: string): string | null {
  const pattern = INTENT_PATTERNS.find(p => p.intent === intent);
  return pattern?.action || null;
}

export function needsWebSearch(intent: string): boolean {
  const pattern = INTENT_PATTERNS.find(p => p.intent === intent);
  return pattern?.needsWebSearch || false;
}

export default {
  detectIntent,
  shouldAutoInvoke,
  getSkillForIntent,
  getActionForIntent,
  needsWebSearch,
  INTENT_PATTERNS,
};
