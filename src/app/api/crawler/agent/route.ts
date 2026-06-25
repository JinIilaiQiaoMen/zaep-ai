import { NextRequest, NextResponse } from "next/server";
import { getDb, LLMClient, Config } from "@/lib/coze-compat";
import {
  crawlerTasks,
  insertCrawlerTaskSchema,
  platformAccounts,
} from "@/storage/database/shared/schema";
import { eq } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import { collectStreamContent } from "@/lib/llm-utils";
import { createBrowser, parseCookies, extractDomain, scrollPage, randomDelay } from "@/lib/browser";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { validate, commonRules } from "@/lib/validation";

// ==========================================
// POST /api/crawler/agent - 智能体自动采集
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const db = await getDb(schema);
    const body = await request.json();
    const { prompt, accountId } = body;

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: "缺少采集需求描述" },
        { status: 400 }
      );
    }

    // 如果提供了 accountId，获取账号信息
    let accountInfo = null;
    if (accountId) {
      const accounts = await db
        .select()
        .from(platformAccounts)
        .where(eq(platformAccounts.id, accountId))
        .limit(1);
      
      if (accounts[0]) {
        accountInfo = accounts[0];
        // 更新最后使用时间
        await db
          .update(platformAccounts)
          .set({ lastUsedAt: new Date() })
          .where(eq(platformAccounts.id, accountId));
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

【重要】URL自动修正规则：
1. 今日头条频道URL修正：
   - /c/news_finance/ 或 /ch/news_finance/ → /?channel=finance
   - /c/news_tech/ 或 /ch/news_tech/ → /?channel=tech
   - /c/news_sports/ → /?channel=sports
   - /c/news_entertainment/ → /?channel=entertainment
   - 其他频道同理转换

2. 其他常见URL修正：
   - 淘宝搜索：s.taobao.com/search?q=xxx → 保持原样
   - 京东列表：list.jd.com/list.html?cat=xxx → 保持原样
   - 小红书搜索：xiaohongshu.com/search_result?keyword=xxx → 保持原样

3. 如果用户只说"今日头条科技频道"但没有给URL，自动生成：
   - https://www.toutiao.com/?channel=tech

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
      // 提取JSON部分
      const jsonMatch = analysisText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0]);
        
        // 如果URL被修正，记录日志
        if (analysis.urlCorrected && analysis.originalUrl !== analysis.targetUrl) {
// // console.log(`URL已自动修正: ${analysis.originalUrl} → ${analysis.targetUrl}`);
        }
      } else {
        throw new Error("无法解析AI响应");
      }
    } catch (parseError) {
      console.error("Failed to parse LLM response:", analysisText);
      // 使用默认配置
      analysis = {
        targetUrl: "https://example.com",
        taskType: "product",
        estimatedFields: ["标题", "内容"],
        strategy: "通用采集策略",
        priority: "medium"
      };
    }

    // 创建采集任务
    const taskData = insertCrawlerTaskSchema.parse({
      name: `智能采集-${prompt.substring(0, 20)}...`,
      targetUrl: analysis.targetUrl || "https://example.com",
      taskType: analysis.taskType || "product",
      status: "pending",
      config: {
        fields: analysis.estimatedFields || [],
        strategy: analysis.strategy || "",
        priority: analysis.priority || "medium",
        isAgentTask: true,
        originalPrompt: prompt,
        maxArticles: analysis.maxArticles || 30,
        fetchDetails: true, // 默认获取详情页信息
      },
      createdBy: "agent",
    });

    const [task] = await db.insert(crawlerTasks).values(taskData).returning();

    // 异步执行采集任务
    executeAgentCrawlTask(task.id, task.targetUrl, task.taskType, task.config || {}, accountInfo).catch((error) => {
      console.error(`Agent crawl task ${task.id} failed:`, error);
    });

    return NextResponse.json({
      success: true,
      data: {
        taskId: task.id,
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
  targetUrl: string,
  taskType: string,
  config: any,
  accountInfo: any = null
) {
  const db = await getDb(schema);
  
  try {
    // 更新任务状态为运行中
    await db
      .update(crawlerTasks)
      .set({ status: "running", startedAt: new Date() })
      .where(eq(crawlerTasks.id, taskId));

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

// // console.log(`页面类型检测: ${JSON.stringify(pageInfo)}`);

      // 如果是友情链接页面，说明URL格式错误，尝试修正
      if (pageInfo.isFriendLinksPage) {
        // 今日头条的频道URL格式转换
        // /c/news_finance/ -> /?channel=finance
        // /ch/news_tech/ -> /?channel=tech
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
// // console.log(`检测到友情链接页面，尝试跳转到正确URL: ${correctUrl}`);
          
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
          
          // 跳转后重新检测页面类型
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
// // console.log(`跳转后页面类型: ${JSON.stringify(pageInfo)}`);
        } else {
          throw new Error('检测到页面为友情链接页面，无法自动转换URL。请使用正确的今日头条频道URL格式，如: https://www.toutiao.com/?channel=finance');
        }
      }

      if (pageInfo.isListPage || pageInfo.articleCount > 3) {
        // 列表页：提取所有文章链接和标题
        // 把 maxArticles 传递到 page.evaluate 中
        const maxArticles = config?.maxArticles || 30;
        
        extractedData = await page.evaluate((maxArticles) => {
          const items: any[] = [];
          
          // 优先使用文章链接选择器
          const selectors = [
            'a[href*="/article/"]',  // 今日头条等
            'a[href*="/a/"]',         // 部分网站
            '.article-item a', '.news-item a', '.post-item a',
            '[class*="article"] a[href]', '[class*="news"] a[href]',
            'article a[href]', '.item a[href]', '.card a[href]'
          ];
          
          const seenUrls = new Set();
          
          for (const sel of selectors) {
            const links = document.querySelectorAll(sel);
            links.forEach((link: any) => {
              const href = link.href;
              // 过滤无效链接
              if (!href || seenUrls.has(href) || 
                  href.includes('javascript:') || 
                  href.includes('#') ||
                  href.includes('/about') ||
                  href.includes('/join') ||
                  href.includes('/report') ||
                  href.includes('/login')) {
                return;
              }
              
              // 提取标题
              let title = link.textContent?.trim() || '';
              // 如果链接内没有文字，尝试查找附近的标题元素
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
            
            // 限制最大采集数量
            if (items.length >= maxArticles) break;
          }
          
          return items;
        }, maxArticles);
        
// // console.log(`提取到 ${extractedData.length} 篇文章链接`);
        
        // 如果需要获取详情页信息（时间、作者、评论数等）
        if (config.fetchDetails !== false && extractedData.length > 0) {
// // console.log('开始获取文章详情页信息...');
          const maxDetailPages = Math.min(extractedData.length, config.maxArticles || 30);
          
          for (let i = 0; i < maxDetailPages; i++) {
            const article = extractedData[i];
            if (!article.url || article.url.includes('javascript:')) continue;
            
            try {
// // console.log(`正在获取第 ${i + 1}/${maxDetailPages} 篇详情: ${article.url}`);
              
              const detailPage = await context.newPage();
              await detailPage.goto(article.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
              await detailPage.waitForTimeout(1000);
              
              // 提取详情页信息
              const detailInfo = await detailPage.evaluate(() => {
                // 发布时间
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
                
                // 作者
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
                
                // 评论数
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
                
                // 正文内容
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
              
              // 更新文章信息
              extractedData[i] = {
                ...article,
                content: detailInfo.content || article.content,
                publishTime: detailInfo.publishTime,
                author: detailInfo.author,
                comments: detailInfo.comments
              };
              
              await detailPage.close();
              
              // 使用公共模块随机延迟
              await randomDelay(500, 1000);
              
            } catch (detailError) {
// // console.log(`获取详情页失败: ${article.url}`, detailError);
              // 保留基本信息，设置默认值
              extractedData[i] = {
                ...article,
                publishTime: '',
                author: '',
                comments: '0'
              };
            }
          }
          
// // console.log('详情页信息获取完成');
        }
      } else {
        // 详情页或其他页面：提取主要内容
        extractedData = await page.evaluate(() => {
          const items: any[] = [];
          
          // 尝试自动识别列表项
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
          
          // 如果没有找到列表项，提取页面标题和主要内容
          if (items.length === 0) {
            const title = document.querySelector('h1, title')?.textContent?.trim();
            const content = document.querySelector('main, article, .content, body')?.textContent?.trim()?.substring(0, 5000);
            const desc = document.querySelector('meta[name="description"]')?.getAttribute('content');
            items.push({ title, content: content || desc || '' });
          }
          
          return items;
        });
      }

      // 使用公共模块关闭浏览器
      await close();
    } catch (browserError: any) {
// // console.log("Playwright not available for agent crawl, using HTTP fetch fallback:", browserError.message);
      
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
        
        // 提取标题
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : '';
        
        // 提取描述
        const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
        const description = descMatch ? descMatch[1] : '';
        
        // 提取正文内容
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
        
        // 提取图片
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
      const { crawlerResults, insertCrawlerResultSchema } = await import("@/storage/database/shared/schema");
      const resultData = extractedData.map((item: any) =>
        insertCrawlerResultSchema.parse({
          taskId,
          url: item.url || targetUrl,
          title: item.title,
          content: item.content?.substring(0, 5000),
          images: item.image ? [item.image] : [],
          data: item,
        })
      );

      await db.insert(crawlerResults).values(resultData);
    }

    // 更新任务状态为完成
    await db
      .update(crawlerTasks)
      .set({
        status: "completed",
        resultCount: extractedData?.length || 0,
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));

  } catch (error: any) {
    console.error(`Agent crawl task ${taskId} error:`, error);

    // 更新任务状态为失败
    await db
      .update(crawlerTasks)
      .set({
        status: "failed",
        error: error.message || "采集失败",
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));
  }
}


// 注：parseCookies 和 extractDomain 函数已移至公共模块 @/lib/browser

