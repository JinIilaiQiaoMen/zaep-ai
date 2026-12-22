import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getDb, LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent } from "@/lib/llm-utils";
import { createBrowser, parseCookies, extractDomain, scrollPage, randomDelay } from "@/lib/browser";

let dbPromise: Promise<any> | null = null;

const TASK_TYPE_LABELS: Record<string, string> = {
  product: "电商商品",
  article: "新闻文章",
  social: "社交媒体",
  api: "API接口",
};

async function getDatabase() {
  if (!dbPromise) {
    dbPromise = getDb(null as any);
  }
  return dbPromise;
}

function generateId(prefix: string = 'crawl') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// ==========================================
// POST /api/crawler/agent - 智能体自动采集
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const db = await getDatabase();
    const body = await parseBody(request);
    const { prompt, accountId } = body;

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: "缺少采集需求描述" },
        { status: 400 }
      );
    }

    // 如果提供了 accountId，获取账号信息
    let accountInfo: any = null;
    if (accountId) {
      const accountRows = await db
        .select()
        .from("platform_accounts")
        .where({ id: accountId })
        .limit(1);
      
      if (accountRows[0]) {
        const row = accountRows[0];
        accountInfo = {
          id: row.id,
          platform: row.platform,
          accountName: row.account_name,
          cookies: row.cookies,
          cookiesJson: row.cookies_json ? (
            typeof row.cookies_json === 'string' 
              ? JSON.parse(row.cookies_json) 
              : row.cookies_json
          ) : undefined,
          metadata: row.metadata ? (
            typeof row.metadata === 'string'
              ? JSON.parse(row.metadata)
              : row.metadata
          ) : undefined,
        };
        // 更新最后使用时间
        await db
          .prepare("UPDATE platform_accounts SET last_used_at = ? WHERE id = ?")
          .run(new Date().toISOString(), accountId);
      }
    }

    // 使用LLM分析用户需求
    const config = new Config();
    const llmClient = new LLMClient(config);
    
    const systemPrompt = `你是一个专业的数据采集需求分析助手。用户会描述他们的采集需求，你需要分析并提取以下信息：

1. 目标网站类型（电商、新闻、社交媒体等）
2. 需要采集的数据字段
3. 推荐的采集策略
4. 预估的数据量
5. 文章数量要求（如用户说"100篇"则提取100）

请以JSON格式返回分析结果，格式如下：
{
  "targetUrl": "修正后的正确URL",
  "originalUrl": "用户原始提供的URL（如果有）",
  "urlCorrected": true/false,
  "taskType": "product/article/social/api",
  "estimatedFields": ["字段1", "字段2"],
  "strategy": "采集策略说明",
  "priority": "high/medium/low",
  "maxArticles": 30
}

【必须严格遵守的URL生成规则】
=== 小红书 (xiaohongshu.com) ===
- 如果用户提到"小红书"，必须生成正确的小红书搜索URL
- 格式：https://www.xiaohongshu.com/search_result?keyword=关键词&source=web_search_result_notes
- 例如：用户说"采集小红书宠物狗粮" → targetUrl: "https://www.xiaohongshu.com/search_result?keyword=宠物狗粮&source=web_search_result_notes"
- taskType必须设置为 "social"

=== 今日头条 (toutiao.com) ===
- 如果用户提到"头条"或"今日头条"，生成：https://www.toutiao.com/?channel=频道名
- 频道名：tech, finance, entertainment, sports, auto, funny, military, history, food, travel, health, baby, fashion, game, house, world
- taskType设置为 "article"

=== 淘宝 (taobao.com) ===
- 如果用户提到"淘宝"，生成：https://s.taobao.com/search?q=关键词
- taskType设置为 "product"

=== 京东 (jd.com) ===
- 如果用户提到"京东"，生成：https://search.jd.com/Search?keyword=关键词
- taskType设置为 "product"

【绝对禁止】
- 禁止返回 "https://example.com" 作为targetUrl
- 禁止返回任何无效URL
- 如果无法确定URL，必须根据上述规则生成最接近的合理URL

【重要】文章数量提取：
- 如果用户说"采集100篇文章"，设置 maxArticles: 100
- 如果用户说"最新50篇"，设置 maxArticles: 50
- 如果没有明确数量，默认设置 maxArticles: 30

注意：
- taskType: product用于电商商品，article用于新闻文章，social用于社交媒体，api用于API接口
- 如果修正了URL，设置 urlCorrected: true
- 只返回JSON，不要有其他说明文字`;

    // 使用流式调用
    const llmStream = llmClient.stream([
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt }
    ], { temperature: 0.3 });

    const analysisText = await collectStreamContent(llmStream);

    // 解析JSON
    let analysis;
    try {
      const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("无法解析AI响应");
      }
    } catch (parseError) {
      console.error("Failed to parse LLM response:", analysisText);
      analysis = {
        targetUrl: "https://example.com",
        taskType: "article",
        estimatedFields: ["标题", "内容"],
        strategy: "通用采集策略",
        priority: "medium",
        maxArticles: 30,
      };
    }

    // 强制URL修正：不管LLM返回什么，我们都手动检查并修正
    let targetUrl = analysis.targetUrl || "https://example.com";
    let urlCorrected = false;
    
    const promptLower = prompt.toLowerCase();
    
    // 小红书URL强制生成
    if (promptLower.includes("小红书")) {
      const keywordMatch = prompt.match(/小红书[中里]?(.+?)[的播放量排名前]/);
      const keyword = keywordMatch ? keywordMatch[1].trim() : 
                      (promptLower.includes("宠物") ? "宠物" : 
                       promptLower.includes("狗粮") ? "宠物狗粮" : "宠物");
      
      targetUrl = `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(keyword)}&source=web_search_result_notes`;
      analysis.taskType = "social";
      urlCorrected = true;
    } else if (promptLower.includes("头条") || promptLower.includes("toutiao")) {
      const channelMatch = prompt.match(/(科技|财经|娱乐|体育|汽车|搞笑|军事|历史|美食|旅游|健康|母婴|时尚|游戏|房产|国际)/);
      const channel = channelMatch ? channelMatch[1] : "tech";
      targetUrl = `https://www.toutiao.com/?channel=${channel}`;
      urlCorrected = true;
    } else if (promptLower.includes("淘宝") || promptLower.includes("taobao")) {
      const keywordMatch = prompt.match(/淘宝[搜]?(.+?)[的]/);
      const keyword = keywordMatch ? keywordMatch[1].trim() : "";
      targetUrl = `https://s.taobao.com/search?q=${encodeURIComponent(keyword)}`;
      analysis.taskType = "product";
      urlCorrected = true;
    } else if (promptLower.includes("京东") || promptLower.includes("jd.com")) {
      const keywordMatch = prompt.match(/京东[搜]?(.+?)[的]/);
      const keyword = keywordMatch ? keywordMatch[1].trim() : "";
      targetUrl = `https://search.jd.com/Search?keyword=${encodeURIComponent(keyword)}`;
      analysis.taskType = "product";
      urlCorrected = true;
    } else if (!targetUrl || targetUrl.includes("example.com")) {
      targetUrl = "https://www.xiaohongshu.com/search_result?keyword=宠物&source=web_search_result_notes";
      analysis.taskType = "social";
      urlCorrected = true;
    }
    
    analysis.targetUrl = targetUrl;
    analysis.urlCorrected = urlCorrected;

    // 创建采集任务
    const taskId = generateId();
    const taskName = `智能采集-${prompt.substring(0, 20)}...`;
    const taskType = analysis.taskType || "article";
    const taskPriority = analysis.priority || "medium";
    const taskConfig = JSON.stringify({
      fields: analysis.estimatedFields || [],
      strategy: analysis.strategy || "",
      priority: taskPriority,
      isAgentTask: true,
      originalPrompt: prompt,
      maxArticles: analysis.maxArticles || 30,
      fetchDetails: true,
    });
    const now = new Date().toISOString();

    await db.prepare(`
      INSERT INTO crawler_tasks (id, name, target_url, task_type, status, config, result_count, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(taskId, taskName, targetUrl, taskType, "pending", taskConfig, 0, "agent", now, now);

    // 同时在智能体任务表中创建对应记录，让任务显示在智能体控制台的任务管理中
    const agentTaskTitle = `[数据采集] ${prompt.substring(0, 30)}${prompt.length > 30 ? '...' : ''}`;
    const agentTaskDesc = `类型：${TASK_TYPE_LABELS[taskType] || taskType}
目标URL：${targetUrl}
预计数量：${analysis.maxArticles || 30} 篇
采集策略：${analysis.strategy || '智能采集'}
---
采集需求：${prompt}`;
    const agentTaskMetadata = JSON.stringify({
      category: "data_crawler",
      crawlerTaskId: taskId,
      crawlerTaskType: taskType,
      targetUrl: targetUrl,
      maxArticles: analysis.maxArticles || 30,
      tags: ["数据采集", "智能采集", taskType],
    });

    // 尝试自动分配智能体：找有数据采集或相关能力的智能体
    let assignedAgentId: string | null = null;
    try {
      const agentRows = await db
        .select()
        .from("agents")
        .limit(20);
      
      for (const agent of agentRows) {
        // 检查是否激活
        if (agent.is_active === 0 || agent.status === 'inactive') continue;
        
        let capabilities: string[] = [];
        if (agent.capabilities) {
          if (typeof agent.capabilities === 'string') {
            try {
              capabilities = JSON.parse(agent.capabilities);
            } catch {
              capabilities = [];
            }
          } else if (Array.isArray(agent.capabilities)) {
            capabilities = agent.capabilities;
          }
        }
        const capsLower = capabilities.map(c => c.toLowerCase());
        if (capsLower.includes('数据采集') || capsLower.includes('采集') || capsLower.includes('爬虫') || capsLower.includes('crawler')) {
          assignedAgentId = agent.id;
          break;
        }
        // 如果没有专门的数据采集智能体，找一个运营或技术智能体
        const role = (agent.role || '').toLowerCase();
        if (role.includes('运营') || role.includes('技术') || role.includes('cto') || role.includes('coo')) {
          assignedAgentId = agent.id;
          break;
        }
      }
    } catch (e) {
      console.log("Failed to auto-assign agent for crawler task:", e);
    }

    // 插入 tasks 表（tasks.id 为 TEXT 主键，显式生成 id，不再依赖自增 rowid）
    const agentTaskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.prepare(`
      INSERT INTO tasks (id, title, description, assigned_agent_id, status, priority, created_by, metadata, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      agentTaskId,
      agentTaskTitle,
      agentTaskDesc,
      assignedAgentId,
      assignedAgentId ? "assigned" : "pending",
      taskPriority,
      "agent",
      agentTaskMetadata,
      now,
      now
    );

    // 异步执行采集任务
    executeAgentCrawlTask(taskId, agentTaskId, targetUrl, taskType, {
      ...analysis,
      maxArticles: analysis.maxArticles || 30,
      fetchDetails: true,
    }, accountInfo).catch((error) => {
      console.error(`Agent crawl task ${taskId} failed:`, error);
    });

    return NextResponse.json({
      success: true,
      data: {
        taskId,
        agentTaskId,
        analysis,
        message: "智能体已分析需求并创建采集任务",
      },
      accountUsed: accountInfo ? {
        id: accountInfo.id,
        platform: accountInfo.platform,
        accountName: accountInfo.accountName,
      } : null,
    });
  } catch (error: any) {
    console.error("Error in agent crawler API:", error);
    return NextResponse.json(
      { success: false, error: error.message || "智能采集失败" },
      { status: 500 }
    );
  }
}

// ==========================================
// 执行智能体采集任务
// ==========================================
async function executeAgentCrawlTask(
  taskId: string,
  agentTaskId: string,
  targetUrl: string,
  taskType: string,
  config: any,
  accountInfo: any = null
) {
  const db = await getDatabase();
  
  try {
    // 更新任务状态为运行中
    await db.prepare(
      "UPDATE crawler_tasks SET status = ?, started_at = ?, updated_at = ? WHERE id = ?"
    ).run("running", new Date().toISOString(), new Date().toISOString(), taskId);

    // 同步更新智能体任务表中的状态
    try {
      await db.prepare(
        "UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?"
      ).run("in_progress", new Date().toISOString(), agentTaskId);
    } catch (e) {
      console.log("Failed to update agent task status:", e);
    }

    let extractedData: any[] = [];
    
    // 尝试使用 Playwright，如果失败则使用 HTTP 请求
    try {
      // 使用公共浏览器模块启动浏览器
      const { browser, context, page, close } = await createBrowser({
        userAgent: accountInfo?.metadata?.userAgent,
        cookies: accountInfo?.cookies,
        cookiesJson: accountInfo?.cookiesJson,
        targetUrl: targetUrl,
      });

      // 访问页面
      await page.goto(targetUrl, { 
        waitUntil: "domcontentloaded", 
        timeout: 60000 
      });
      
      // 等待 JavaScript 渲染
      await page.waitForTimeout(3000);
      
      // 使用公共模块滚动页面
      await scrollPage(page, { maxScroll: 3000 });
      
      // 再次等待加载
      await page.waitForTimeout(2000);

      // 智能提取页面数据 - 检测页面类型
      const pageInfo = await page.evaluate(() => {
        const bodyText = document.body.innerText || '';
        
        // 检测是否为友情链接页面（今日头条特殊情况）
        const isFriendLinksPage = 
          bodyText.includes('友情链接') && 
          bodyText.includes('光明网') && 
          bodyText.includes('央广网');
        
        if (isFriendLinksPage) {
          return { isFriendLinksPage: true, isListPage: false, isDetailPage: false, articleCount: 0 };
        }
        
        // 检查是否为列表页（有多个文章链接）
        const articleLinks = document.querySelectorAll('a[href*="/article/"], a[href*="/a/"], a[href*="news"], a[href*="post"], article a');
        const hasMultipleArticles = articleLinks.length > 3;
        
        // 检查是否为详情页（有文章正文）
        const articleContent = document.querySelector('article, .article-content, .post-content, .content');
        const hasArticleContent = articleContent && articleContent.textContent.length > 200;
        
        return {
          isFriendLinksPage: false,
          isListPage: hasMultipleArticles && !hasArticleContent,
          isDetailPage: hasArticleContent,
          articleCount: articleLinks.length
        };
      });

      // 如果是友情链接页面，说明URL格式错误，尝试修正
      if (pageInfo.isFriendLinksPage) {
        const channelMap: Record<string, string> = {
          'news_finance': 'finance',
          'news_tech': 'tech',
          'news_entertainment': 'entertainment',
          'news_sports': 'sports',
          'news_car': 'car',
          'news_funny': 'funny',
          'news_military': 'military',
          'news_history': 'history',
          'news_food': 'food',
          'news_travel': 'travel',
          'news_health': 'health',
          'news_baby': 'baby',
          'news_astro': 'astro',
          'news_fashion': 'fashion',
          'news_game': 'game',
          'news_house': 'house',
          'news_world': 'world',
          'tech': 'tech',
          'finance': 'finance',
          'entertainment': 'entertainment',
          'sports': 'sports',
        };
        
        let correctUrl = targetUrl;
        const urlMatch = targetUrl.match(/toutiao\.com\/(c\/news_|ch\/)(\w+)/);
        if (urlMatch) {
          const channel = channelMap[urlMatch[2]] || urlMatch[2];
          correctUrl = `https://www.toutiao.com/?channel=${channel}`;
          
          await page.goto(correctUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.waitForTimeout(3000);
          await page.evaluate(() => {
            return new Promise<void>((resolve) => {
              let totalHeight = 0;
              const timer = setInterval(() => {
                window.scrollBy(0, 100);
                totalHeight += 100;
                if (totalHeight >= 3000) {
                  clearInterval(timer);
                  resolve();
                }
              }, 100);
            });
          });
          await page.waitForTimeout(2000);
          
          const newPageInfo = await page.evaluate(() => {
            const articleLinks = document.querySelectorAll('a[href*="/article/"]');
            return {
              isFriendLinksPage: false,
              isListPage: articleLinks.length > 3,
              isDetailPage: false,
              articleCount: articleLinks.length
            };
          });
          Object.assign(pageInfo, newPageInfo);
        } else {
          throw new Error('检测到页面为友情链接页面，无法自动转换URL。请使用正确的今日头条频道URL格式');
        }
      }

      if (pageInfo.isListPage || pageInfo.articleCount > 3 || targetUrl.includes('xiaohongshu')) {
        const maxArticles = config?.maxArticles || 30;
        
        if (targetUrl.includes('xiaohongshu')) {
          extractedData = await page.evaluate((maxArticles: number) => {
            const items: any[] = [];
            const seenUrls = new Set();
            
            const xhsSelectors = [
              'a[href*="/explore/"]',
              'a[href*="/discovery/item/"]',
              '[class*="note-card"] a',
              '[class*="feed-card"] a',
              '[class*="content"] a[href*="/explore/"]',
              '.note-item a',
              '.feed-item a',
              '[data-note-id] a',
            ];
            
            for (const sel of xhsSelectors) {
              const links = document.querySelectorAll(sel);
              links.forEach((link: any) => {
                const href = link.href;
                if (!href || seenUrls.has(href) || 
                    href.includes('javascript:') || 
                    href.includes('#') ||
                    !href.includes('/explore/') && !href.includes('/discovery/item/')) {
                  return;
                }
                
                seenUrls.add(href);
                
                let title = '';
                const parentCard = link.closest('[class*="card"], [class*="item"], [class*="note"]');
                if (parentCard) {
                  const titleEl = parentCard.querySelector('[class*="title"], [class*="desc"], [class*="content"], h3, h4');
                  title = titleEl?.textContent?.trim() || '';
                }
                if (!title) {
                  title = link.textContent?.trim() || '';
                }
                
                if (title && title.length >= 5) {
                  items.push({ title: title.substring(0, 200), url: href, content: '' });
                }
              });
              
              if (items.length >= maxArticles) break;
            }
            
            return items;
          }, maxArticles);
        } else {
          extractedData = await page.evaluate((maxArticles: number) => {
            const items: any[] = [];
            
            const selectors = [
              'a[href*="/article/"]',
              'a[href*="/a/"]',
              '.article-item a', '.news-item a', '.post-item a',
              '[class*="article"] a[href]', '[class*="news"] a[href]',
              'article a[href]', '.item a[href]', '.card a[href]'
            ];
            
            const seenUrls = new Set();
            
            for (const sel of selectors) {
              const links = document.querySelectorAll(sel);
              links.forEach((link: any) => {
                const href = link.href;
                if (!href || seenUrls.has(href) || 
                    href.includes('javascript:') || 
                    href.includes('#') ||
                    href.includes('/about') ||
                    href.includes('/join') ||
                    href.includes('/report') ||
                    href.includes('/login')) {
                  return;
                }
                
                let title = link.textContent?.trim() || '';
                if (!title || title.length < 5) {
                  const parent = link.closest('[class*="item"], [class*="article"], article, [class*="card"]');
                  if (parent) {
                    const titleEl = parent.querySelector('h1, h2, h3, .title, [class*="title"]');
                    title = titleEl?.textContent?.trim() || '';
                  }
                }
                
                if (title && title.length >= 5) {
                  seenUrls.add(href);
                  items.push({ title: title.substring(0, 200), url: href, content: '' });
                }
              });
              
              if (items.length >= maxArticles) break;
            }
            
            return items;
          }, maxArticles);
        }
        
        // 如果需要获取详情页信息
        if (config.fetchDetails !== false && extractedData.length > 0) {
          const maxDetailPages = Math.min(extractedData.length, config.maxArticles || 30);
          
          for (let i = 0; i < maxDetailPages; i++) {
            const article = extractedData[i];
            if (!article.url || article.url.includes('javascript:')) continue;
            
            try {
              const detailPage = await context.newPage();
              await detailPage.goto(article.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
              await detailPage.waitForTimeout(3000);
              
              if (article.url.includes('xiaohongshu')) {
                await detailPage.evaluate(() => {
                  return new Promise<void>((resolve) => {
                    let totalHeight = 0;
                    const timer = setInterval(() => {
                      const scrollHeight = document.body.scrollHeight;
                      window.scrollBy(0, 200);
                      totalHeight += 200;
                      if (totalHeight >= scrollHeight || totalHeight >= 2000) {
                        clearInterval(timer);
                        resolve();
                      }
                    }, 100);
                  });
                });
                await detailPage.waitForTimeout(1000);
              }
              
              let detailInfo;
              if (article.url.includes('xiaohongshu')) {
                detailInfo = await detailPage.evaluate(() => {
                  let publishTime = '';
                  let author = '';
                  let comments = '0';
                  let content = '';
                  
                  const skipKeywords = ['ICP备', '营业执照', '举报', '直播', '首页', '发布', '通知', 'RED', '穿搭', '美食', '彩妆', '影视', '职场', '情感', '家居', '游戏', '旅行', '健身', '推荐', '为你推荐', '等单', '收闲置', '回收', '数码', '显卡', '手机', '服务器', '游戏情报', '三角洲'];
                  
                  const contentContainers = document.querySelectorAll('[class*="detail"] > div, [class*="note"] > div, [class*="post"] > div, main > div');
                  for (const container of contentContainers) {
                    const text = container.textContent?.trim() || '';
                    if (text.length > 100) {
                      let isValid = true;
                      for (const keyword of skipKeywords) {
                        if (text.includes(keyword)) {
                          isValid = false;
                          break;
                        }
                      }
                      if (isValid) {
                        content = text.substring(0, 3000);
                        break;
                      }
                    }
                  }
                  
                  if (!content) {
                    const paragraphs = document.querySelectorAll('p, [class*="text"]');
                    const textParts: string[] = [];
                    paragraphs.forEach((p: any) => {
                      const text = p.textContent?.trim() || '';
                      if (text.length > 20) {
                        let isValid = true;
                        for (const keyword of skipKeywords) {
                          if (text.includes(keyword)) {
                            isValid = false;
                            break;
                          }
                        }
                        if (isValid) {
                          textParts.push(text);
                        }
                      }
                    });
                    content = textParts.join('\n').substring(0, 3000);
                  }
                  
                  if (!content) {
                    const allDivs = document.querySelectorAll('div');
                    for (const div of allDivs) {
                      const text = div.textContent?.trim() || '';
                      if (text.length > 200 && text.length < 5000) {
                        let isValid = true;
                        for (const keyword of skipKeywords) {
                          if (text.includes(keyword)) {
                            isValid = false;
                            break;
                          }
                        }
                        if (isValid) {
                          content = text.substring(0, 3000);
                          break;
                        }
                      }
                    }
                  }
                  
                  const metaTags = document.querySelectorAll('meta');
                  metaTags.forEach((tag: any) => {
                    const name = tag.getAttribute('name');
                    const contentAttr = tag.getAttribute('content');
                    
                    if (name === 'publish_time' && contentAttr) {
                      publishTime = contentAttr;
                    }
                    if (name === 'author' && contentAttr) {
                      author = contentAttr;
                    }
                  });
                  
                  const commentElements = document.querySelectorAll('[class*="comment"], [class*="reply"]');
                  commentElements.forEach((el: any) => {
                    const text = el.textContent || '';
                    const match = text.match(/(\d+)\s*评|(\d+)\s*评论|(\d+)\s*回复/);
                    if (match) {
                      comments = match[1] || match[2] || match[3] || '0';
                    }
                  });
                  
                  const authorElements = document.querySelectorAll('[class*="user-name"], [class*="nickname"], [class*="author"]');
                  authorElements.forEach((el: any) => {
                    const text = el.textContent?.trim() || '';
                    if (text && text.length > 1 && text.length < 50 && !author) {
                      author = text;
                    }
                  });
                  
                  return { publishTime, author, comments, content };
                });
              } else {
                detailInfo = await detailPage.evaluate(() => {
                  let publishTime = '';
                  const timeSelectors = [
                    'time', '[class*="time"]', '[class*="date"]', 
                    '.publish-time', '.article-time', '.post-time',
                    '[datetime]', 'meta[name="publish_time"]'
                  ];
                  for (const sel of timeSelectors) {
                    const el = document.querySelector(sel);
                    if (el) {
                      publishTime = el.getAttribute('datetime') || el.textContent?.trim() || '';
                      if (publishTime) break;
                    }
                  }
                  
                  let author = '';
                  const authorSelectors = [
                    '[class*="author"]', '.author-name', '.source',
                    '[rel="author"]', 'meta[name="author"]'
                  ];
                  for (const sel of authorSelectors) {
                    const el = document.querySelector(sel);
                    if (el) {
                      author = el.textContent?.trim() || el.getAttribute('content') || '';
                      if (author) break;
                    }
                  }
                  
                  let comments = '0';
                  const commentSelectors = [
                    '[class*="comment"]', '.comment-count', '[class*="reply-count"]'
                  ];
                  for (const sel of commentSelectors) {
                    const el = document.querySelector(sel);
                    if (el) {
                      const text = el.textContent?.trim() || '';
                      const match = text.match(/\d+/);
                      if (match) {
                        comments = match[0];
                        break;
                      }
                    }
                  }
                  
                  let content = '';
                  const contentSelectors = [
                    'article', '.article-content', '.post-content',
                    '[class*="content"]', '.main-content', '#article'
                  ];
                  for (const sel of contentSelectors) {
                    const el = document.querySelector(sel);
                    if (el && el.textContent && el.textContent.length > 100) {
                      content = el.textContent.trim().substring(0, 3000);
                      break;
                    }
                  }
                  
                  return { publishTime, author, comments, content };
                });
              }
              
              extractedData[i] = {
                ...article,
                content: detailInfo.content || article.content,
                publishTime: detailInfo.publishTime,
                author: detailInfo.author,
                comments: detailInfo.comments
              };
              
              await detailPage.close();
              await randomDelay(500, 1000);
              
            } catch (detailError) {
              extractedData[i] = {
                ...article,
                publishTime: '',
                author: '',
                comments: '0'
              };
            }
          }
        }
      } else {
        // 详情页或其他页面：提取主要内容
        extractedData = await page.evaluate(() => {
          const items: any[] = [];
          
          const listSelectors = [
            '.item', '.product', '.article', '.post', '.card',
            '[class*="item"]', '[class*="product"]', '[class*="article"]'
          ];
          
          for (const selector of listSelectors) {
            const elements = document.querySelectorAll(selector);
            if (elements.length > 0) {
              elements.forEach((el: any) => {
                const title = el.querySelector('h1, h2, h3, .title, [class*="title"]')?.textContent?.trim();
                const content = el.querySelector('p, .content, [class*="content"]')?.textContent?.trim();
                const img = el.querySelector('img')?.src;
                
                if (title || content) {
                  items.push({ title, content: content?.substring(0, 1000), image: img });
                }
              });
              if (items.length > 0) break;
            }
          }
          
          if (items.length === 0) {
            const title = document.querySelector('h1, title')?.textContent?.trim();
            const content = document.querySelector('main, article, .content, body')?.textContent?.trim()?.substring(0, 5000);
            const desc = document.querySelector('meta[name="description"]')?.getAttribute('content');
            items.push({ title, content: content || desc || '' });
          }
          
          return items;
        });
      }

      // 关闭浏览器
      await close();
    } catch (browserError: any) {
      console.log("Playwright not available for agent crawl, using HTTP fetch fallback:", browserError.message);
      
      // 使用 HTTP 请求作为备选方案
      try {
        const response = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          },
        });

        if (!response.ok) {
          throw new Error(`HTTP请求失败: ${response.status}`);
        }

        const html = await response.text();
        
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : '';
        
        const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
        const description = descMatch ? descMatch[1] : '';
        
        const bodyMatch = html.match(/<body[^>]*>([\s\S]+)<\/body>/i);
        const body = bodyMatch ? bodyMatch[1] : '';
        
        let content = body
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        
        if (content.length > 5000) {
          content = content.substring(0, 5000) + '...';
        }
        
        const imageMatches = html.matchAll(/<img[^>]*src=["']([^"']+)["']/gi);
        const images: string[] = [];
        for (const match of imageMatches) {
          const imgUrl = match[1];
          if (imgUrl && !imgUrl.startsWith('data:')) {
            images.push(imgUrl.startsWith('http') ? imgUrl : new URL(imgUrl, targetUrl).href);
          }
        }
        
        extractedData = [{
          title,
          content,
          description,
          image: images[0] || '',
        }];
      } catch (httpError: any) {
        console.error("HTTP crawl fallback also failed:", httpError);
        throw httpError;
      }
    }

    // 保存采集结果
    if (extractedData && extractedData.length > 0) {
      const insertStmt = db.prepare(`
        INSERT INTO crawler_results (id, task_id, url, title, content, data, images, metadata, crawled_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of extractedData) {
        const resultId = generateId('res');
        const images = item.image ? [item.image] : (item.images || []);
        const metadata = JSON.stringify({
          publishTime: item.publishTime,
          author: item.author,
          comments: item.comments,
        });
        const data = JSON.stringify(item);
        
        insertStmt.run(
          resultId,
          taskId,
          item.url || targetUrl,
          item.title || '',
          item.content?.substring(0, 5000) || '',
          data,
          JSON.stringify(images),
          metadata,
          new Date().toISOString()
        );
      }
    }

    // 更新任务状态为完成
    await db.prepare(
      "UPDATE crawler_tasks SET status = ?, result_count = ?, completed_at = ?, updated_at = ? WHERE id = ?"
    ).run("completed", extractedData?.length || 0, new Date().toISOString(), new Date().toISOString(), taskId);

    // 同步更新智能体任务表中的状态
    try {
      await db.prepare(
        "UPDATE tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?"
      ).run("completed", new Date().toISOString(), new Date().toISOString(), agentTaskId);
    } catch (e) {
      console.log("Failed to update agent task status to completed:", e);
    }

  } catch (error: any) {
    console.error(`Agent crawl task ${taskId} error:`, error);

    // 更新任务状态为失败
    await db.prepare(
      "UPDATE crawler_tasks SET status = ?, error = ?, completed_at = ?, updated_at = ? WHERE id = ?"
    ).run("failed", error.message || "采集失败", new Date().toISOString(), new Date().toISOString(), taskId);

    // 同步更新智能体任务表中的状态
    try {
      await db.prepare(
        "UPDATE tasks SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?"
      ).run("failed", new Date().toISOString(), new Date().toISOString(), agentTaskId);
    } catch (e) {
      console.log("Failed to update agent task status to failed:", e);
    }
  }
}
