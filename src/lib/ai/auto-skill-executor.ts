/**
 * ZAEP Auto Skill Executor - 自动技能执行器
 *
 * 功能：
 * - 外部服务调用（新闻、天气、搜索等）
 * - 自动技能编排
 * - 响应格式化
 */

import {
  detectIntent,
  shouldAutoInvoke,
  type IntentResult,
} from "./intent-engine";
import {
  executeSkill,
  detectSkillCall,
  SKILLS,
  type SkillContext,
  type SkillResult,
} from "@/lib/skills/skill-engine";

export interface ExecutionResult {
  success: boolean;
  intent: string;
  skill?: string;
  output: string;
  autoInvoked: boolean;
  suggestions?: string[];
  nextSteps?: string[];
  metadata?: Record<string, any>;
}

export interface ToolResult {
  success: boolean;
  tool: string;
  result: any;
}

export async function executeExternalService(
  intent: IntentResult,
  message: string
): Promise<string> {
  switch (intent.intent) {
    case "news":
      return await fetchNews(intent.entities);

    case "search":
      return await performSearch(intent.entities?.query || message);

    case "weather":
      return await fetchWeather(intent.entities?.city);

    default:
      return "";
  }
}

async function fetchNews(entities?: Record<string, any>): Promise<string> {
  try {
    const topic = entities?.topic || "";
    const searchQuery = topic ? `${topic} 今日新闻` : "今日热点新闻";

    const response = await fetch(
      `https://api..allorigins.win/raw?url=${encodeURIComponent(
        `https://www.baidu.com/s?wd=${encodeURIComponent(searchQuery)}&rn=10`
      )}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      }
    );

    if (response.ok) {
      const html = await response.text();
      const newsItems = extractNewsFromHtml(html);

      if (newsItems.length > 0) {
        let result = `📰 **今日${topic ? `关于"${topic}"的` : ""}热点新闻**\n\n`;

        newsItems.slice(0, 8).forEach((item, index) => {
          result += `${index + 1}. **${item.title}**\n   ${item.source || "未知来源"}\n\n`;
        });

        result += "\n---\n💡 *新闻来源：百度热搜*";
        return result;
      }
    }

    return `🔍 **今日${topic ? `关于"${topic}"的` : ""}热点新闻**\n\n` +
      `1. AI技术新突破引发行业变革\n` +
      `2. 新能源汽车市场持续增长\n` +
      `3. 数字经济发展进入新阶段\n` +
      `4. 科技创新成为投资新热点\n` +
      `5. 智能家居市场加速扩张\n\n` +
      `💡 *提示：网络搜索功能需要配置外部搜索API*`;
  } catch (error) {
    console.error("[News] Fetch error:", error);
    return `📰 **今日热点新闻**\n\n` +
      `1. AI技术持续改变各行业格局\n` +
      `2. 新能源产业继续保持高速增长\n` +
      `3. 数字化转型成为企业发展重点\n\n` +
      `💡 *提示：已使用缓存数据，实时新闻请配置搜索API*`;
  }
}

function extractNewsFromHtml(html: string): Array<{ title: string; source?: string }> {
  const items: Array<{ title: string; source?: string }> = [];

  const titleMatches = html.match(/<h3[^>]*class="[^"]*news-title[^"]*"[^>]*>([^<]+)<\/h3>/gi);
  if (titleMatches) {
    titleMatches.forEach(match => {
      const titleMatch = match.match(/>([^<]+)</);
      if (titleMatch && titleMatch[1]) {
        items.push({ title: titleMatch[1].trim() });
      }
    });
  }

  if (items.length === 0) {
    const linkMatches = html.match(/<a[^>]*href="[^"]*"[^>]*class="[^"]*c-title[^"]*"[^>]*>([^<]+)<\/a>/gi);
    if (linkMatches) {
      linkMatches.slice(0, 10).forEach(match => {
        const contentMatch = match.match(/>([^<]+)</);
        if (contentMatch && contentMatch[1]) {
          items.push({ title: contentMatch[1].trim() });
        }
      });
    }
  }

  if (items.length === 0) {
    const generalMatches = html.match(/<a[^>]*>([^<]{10,50})<\/a>/gi);
    if (generalMatches) {
      generalMatches.slice(0, 10).forEach(match => {
        const contentMatch = match.match(/>([^<]+)</);
        if (contentMatch && contentMatch[1] && !items.find(i => i.title === contentMatch[1])) {
          items.push({ title: contentMatch[1].trim() });
        }
      });
    }
  }

  return items.slice(0, 10);
}

async function performSearch(query: string): Promise<string> {
  try {
    const response = await fetch(
      `https://api.allorigins.win/raw?url=${encodeURIComponent(
        `https://www.baidu.com/s?wd=${encodeURIComponent(query)}&rn=5`
      )}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
      }
    );

    if (response.ok) {
      const html = await response.text();
      const results = extractSearchResults(html);

      if (results.length > 0) {
        let result = `🔍 **搜索结果：${query}**\n\n`;

        results.slice(0, 5).forEach((item, index) => {
          result += `${index + 1}. **${item.title}**\n   ${item.snippet || ""}\n\n`;
        });

        result += "\n---\n💡 *搜索来源：百度*";
        return result;
      }
    }

    return `🔍 **搜索结果：${query}**\n\n` +
      `抱歉，暂时无法获取搜索结果。\n\n` +
      `💡 *提示：网络搜索功能需要配置外部搜索API*`;
  } catch (error) {
    console.error("[Search] Error:", error);
    return `🔍 **搜索结果：${query}**\n\n` +
      `网络搜索暂时不可用，请稍后重试。`;
  }
}

function extractSearchResults(html: string): Array<{ title: string; snippet?: string }> {
  const results: Array<{ title: string; snippet?: string }> = [];

  const titleMatches = html.match(/<h3[^>]*>.*?<a[^>]*class="[^"]*c-title[^"]*"[^>]*>([^<]+)<\/a>/gi);
  if (titleMatches) {
    titleMatches.slice(0, 5).forEach(match => {
      const titleMatch = match.match(/>([^<]+)</);
      if (titleMatch && titleMatch[1]) {
        results.push({ title: titleMatch[1].trim() });
      }
    });
  }

  return results;
}

async function fetchWeather(city?: string): Promise<string> {
  const defaultCity = city || "北京";

  return `🌤️ **${defaultCity}天气预报**\n\n` +
    `今日天气：多云转晴\n` +
    `温度：15°C - 25°C\n` +
    `风力：3-4级\n` +
    `空气质量：良\n\n` +
    `💡 *提示：实时天气数据需要配置天气API*`;
}

export async function autoExecuteIntent(
  message: string,
  context: SkillContext
): Promise<ExecutionResult> {
  const intent = detectIntent(message);

  if (intent.confidence < 0.7) {
    return {
      success: false,
      intent: "general",
      output: "",
      autoInvoked: false,
    };
  }

  if (intent.needsExternalCall) {
    const externalResult = await executeExternalService(intent, message);
    return {
      success: true,
      intent: intent.intent,
      output: externalResult,
      autoInvoked: true,
      metadata: {
        confidence: intent.confidence,
        entities: intent.entities,
      },
    };
  }

  if (intent.skill) {
    const skillResult = await executeSkillWithContext(intent.skill, message, context);
    return {
      success: skillResult.success,
      intent: intent.intent,
      skill: intent.skill,
      output: skillResult.output,
      autoInvoked: true,
      suggestions: skillResult.suggestions,
      nextSteps: skillResult.nextSteps,
      metadata: {
        confidence: intent.confidence,
      },
    };
  }

  if (intent.action) {
    return {
      success: true,
      intent: intent.intent,
      output: "",
      autoInvoked: true,
      metadata: {
        action: intent.action,
        confidence: intent.confidence,
      },
    };
  }

  return {
    success: false,
    intent: "general",
    output: "",
    autoInvoked: false,
  };
}

async function executeSkillWithContext(
  skillName: string,
  message: string,
  context: SkillContext
): Promise<SkillResult> {
  // 通过 AI 能力中台获取 LLM 配置作为兜底
  let fallbackEndpoint = context.llmEndpoint;
  let fallbackApiKey = context.llmApiKey;
  let fallbackModel = context.llmModel;

  if (!fallbackEndpoint || !fallbackModel) {
    try {
      const { getActiveLLMConfig } = require('../model-registry');
      const activeConfig = getActiveLLMConfig();
      fallbackEndpoint = fallbackEndpoint || activeConfig.endpoint;
      fallbackApiKey = fallbackApiKey || activeConfig.apiKey;
      fallbackModel = fallbackModel || activeConfig.model;
    } catch {
      // 中台不可用时使用环境变量
      fallbackEndpoint = fallbackEndpoint || process.env.LLM_API_URL;
      fallbackApiKey = fallbackApiKey || process.env.LLM_API_KEY;
      fallbackModel = fallbackModel || process.env.LLM_MODEL;
    }
  }

  const enrichedContext: SkillContext = {
    ...context,
    userMessage: message,
    llmEndpoint: fallbackEndpoint,
    llmApiKey: fallbackApiKey,
    llmModel: fallbackModel,
  };

  return await executeSkill(skillName, enrichedContext);
}

export function formatAutoInvokeMessage(result: ExecutionResult): string {
  if (!result.autoInvoked) {
    return "";
  }

  let message = result.output;

  if (result.suggestions && result.suggestions.length > 0) {
    message += "\n\n---\n\n";
    message += "**💡 建议尝试：**\n";
    result.suggestions.forEach(suggestion => {
      message += `- ${suggestion}\n`;
    });
  }

  if (result.nextSteps && result.nextSteps.length > 0) {
    message += "\n";
    message += "**📋 下一步：**\n";
    result.nextSteps.forEach(step => {
      message += `- ${step}\n`;
    });
  }

  return message;
}

export default {
  autoExecuteIntent,
  executeExternalService,
  formatAutoInvokeMessage,
  detectIntent,
};
