/**
 * 采集执行器模块
 * 提供可被任务队列调用的采集逻辑
 */

import { getDb } from "@/lib/coze-compat";
import { eq } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import type { TaskContext } from "./task-queue";

/**
 * 采集选项
 */
export interface CrawlOptions {
  taskType?: 'product' | 'article' | 'social' | 'api';
  maxArticles?: number;
  fetchDetails?: boolean;
  delay?: number;
  useCookies?: string;
  accountId?: string;
}

/**
 * 执行采集任务
 */
export async function executeCrawl(
  taskId: string,
  targetUrl: string,
  options: CrawlOptions,
  context: TaskContext
): Promise<void> {
  const db = await getDb(schema);
  
  context.log(`开始采集: ${targetUrl}`);
  await context.updateProgress(5, '初始化采集器');

  // 获取账号信息（如果指定）
  let accountInfo = null;
  if (options.accountId) {
    const accounts = await db
      .select()
      .from(schema.platformAccounts)
      .where(eq(schema.platformAccounts.id, options.accountId))
      .limit(1);
    
    if (accounts[0]) {
      accountInfo = accounts[0];
      await db
        .update(schema.platformAccounts)
        .set({ lastUsedAt: new Date() })
        .where(eq(schema.platformAccounts.id, options.accountId));
    }
  }

  let extractedData: any[] = [];

  try {
    // 尝试使用 Playwright
    const { createBrowser, parseCookies, extractDomain } = await import('./browser');
    
    await context.updateProgress(10, '启动浏览器');
    
    const { browser, context: browserContext } = await createBrowser({
      userAgent: accountInfo?.metadata?.userAgent,
    });

    // 添加 Cookie
    if (accountInfo?.cookiesJson && Array.isArray(accountInfo.cookiesJson)) {
      const cookies = accountInfo.cookiesJson.map((c: any) => ({
        name: c.name,
        value: c.value,
        domain: c.domain || extractDomain(targetUrl),
        path: c.path || '/',
      }));
      await browserContext.addCookies(cookies);
      context.log(`已添加 ${cookies.length} 个 Cookies`);
    } else if (accountInfo?.cookies) {
      const cookies = parseCookies(accountInfo.cookies, undefined, extractDomain(targetUrl));
      if (cookies.length > 0) {
        await browserContext.addCookies(cookies);
        context.log(`已添加 ${cookies.length} 个 Cookies`);
      }
    }

    const page = await browserContext.newPage();

    await context.updateProgress(20, '访问目标页面');
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);

    await context.updateProgress(30, '滚动加载内容');
    
    // 滚动页面
    await page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        let totalHeight = 0;
        const distance = 100;
        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, distance);
          totalHeight += distance;
          if (totalHeight >= scrollHeight || totalHeight >= 3000) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
      });
    });
    
    await page.waitForTimeout(2000);

    await context.updateProgress(40, '分析页面结构');
    
    // 检测页面类型
    const pageInfo = await detectPageType(page);
    context.log(`页面类型: ${JSON.stringify(pageInfo)}`);

    // 如果是友情链接页面，尝试修正 URL
    if (pageInfo.isFriendLinksPage) {
      const correctUrl = await correctToutiaoUrl(targetUrl, page);
      if (correctUrl && correctUrl !== targetUrl) {
        context.log(`URL 已修正: ${targetUrl} → ${correctUrl}`);
        targetUrl = correctUrl;
      }
    }

    if (pageInfo.isListPage || pageInfo.articleCount > 3) {
      await context.updateProgress(50, '提取文章列表');
      extractedData = await extractArticleList(page, options.maxArticles || 30);
      context.log(`提取到 ${extractedData.length} 篇文章链接`);

      // 获取详情页信息
      if (options.fetchDetails !== false && extractedData.length > 0) {
        const total = Math.min(extractedData.length, options.maxArticles || 30);
        
        for (let i = 0; i < total; i++) {
          if (context.checkCancelled()) {
            context.log('任务已取消');
            break;
          }
          
          const progress = 50 + Math.round((i / total) * 40);
          await context.updateProgress(progress, `获取详情页 ${i + 1}/${total}`);
          
          const article = extractedData[i];
          if (!article.url || article.url.includes('javascript:')) continue;

          try {
            const detailInfo = await fetchArticleDetail(browserContext, article.url);
            extractedData[i] = { ...article, ...detailInfo };
          } catch (e) {
            context.log(`详情页获取失败: ${article.url}`);
          }

          // 延迟避免被封
          await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));
        }
      }
    } else {
      await context.updateProgress(50, '提取页面内容');
      extractedData = await extractPageContent(page);
    }

    await browser.close();
    
  } catch (browserError: any) {
    context.log(`Playwright 不可用，使用 HTTP 备选方案: ${browserError.message}`);
    
    await context.updateProgress(50, '使用 HTTP 采集');
    extractedData = await httpFallbackCrawl(targetUrl);
  }

  await context.updateProgress(90, '保存采集结果');

  // 保存结果
  if (extractedData && extractedData.length > 0) {
    const resultData = extractedData.map((item: any) =>
      schema.insertCrawlerResultSchema.parse({
        taskId,
        url: item.url || targetUrl,
        title: item.title,
        content: item.content?.substring(0, 5000),
        images: item.image ? [item.image] : [],
        data: item,
      })
    );

    await db.insert(schema.crawlerResults).values(resultData);
  }

  await context.updateProgress(100, `采集完成，共 ${extractedData.length} 条数据`);
}

/**
 * 检测页面类型
 */
async function detectPageType(page: any): Promise<{
  isFriendLinksPage: boolean;
  isListPage: boolean;
  isDetailPage: boolean;
  articleCount: number;
}> {
  return await page.evaluate(() => {
    const bodyText = document.body.innerText || '';
    
    // 检测友情链接页面
    const isFriendLinksPage = 
      bodyText.includes('友情链接') && 
      bodyText.includes('光明网') && 
      bodyText.includes('央广网');
    
    if (isFriendLinksPage) {
      return { isFriendLinksPage: true, isListPage: false, isDetailPage: false, articleCount: 0 };
    }
    
    // 检查是否为列表页
    const articleLinks = document.querySelectorAll('a[href*="/article/"], a[href*="/a/"], a[href*="news"], a[href*="post"], article a');
    const hasMultipleArticles = articleLinks.length > 3;
    
    // 检查是否为详情页
    const articleContent = document.querySelector('article, .article-content, .post-content, .content');
    const hasArticleContent = articleContent && articleContent.textContent.length > 200;
    
    return {
      isFriendLinksPage: false,
      isListPage: hasMultipleArticles && !hasArticleContent,
      isDetailPage: hasArticleContent,
      articleCount: articleLinks.length
    };
  });
}

/**
 * 修正今日头条 URL
 */
async function correctToutiaoUrl(url: string, page: any): Promise<string | null> {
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

  const urlMatch = url.match(/toutiao\.com\/(c\/news_|ch\/)(\w+)/);
  if (urlMatch) {
    const channel = channelMap[urlMatch[2]] || urlMatch[2];
    return `https://www.toutiao.com/?channel=${channel}`;
  }
  
  return null;
}

/**
 * 提取文章列表
 */
async function extractArticleList(page: any, maxArticles: number): Promise<any[]> {
  return await page.evaluate((max: number) => {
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
      
      if (items.length >= max) break;
    }
    
    return items;
  }, maxArticles);
}

/**
 * 获取文章详情
 */
async function fetchArticleDetail(context: any, url: string): Promise<any> {
  const page = await context.newPage();
  
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(1000);

    const detailInfo = await page.evaluate(() => {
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

    await page.close();
    return detailInfo;
  } catch (e) {
    await page.close();
    return { publishTime: '', author: '', comments: '0', content: '' };
  }
}

/**
 * 提取页面内容
 */
async function extractPageContent(page: any): Promise<any[]> {
  return await page.evaluate(() => {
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

/**
 * HTTP 备选采集
 */
async function httpFallbackCrawl(url: string): Promise<any[]> {
  const response = await fetch(url, {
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
      images.push(imgUrl.startsWith('http') ? imgUrl : new URL(imgUrl, url).href);
    }
  }
  
  return [{
    title,
    content,
    description,
    image: images[0] || '',
  }];
}
