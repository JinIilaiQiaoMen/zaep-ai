import { NextRequest, NextResponse } from "next/server";
import {
  crawlerTasks,
  crawlerResults,
  insertCrawlerTaskSchema,
  insertCrawlerResultSchema,
  platformAccounts,
} from "@/storage/database/shared/schema";
import { eq, desc, count } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import { getDbInstance } from "@/storage/database";

let db: any = null;

async function getDatabase() {
  if (db) return db;
  
  try {
    db = await getDbInstance();
    return db;
  } catch (error) {
    console.error("[Crawler] Failed to initialize database:", error);
    throw error;
  }
}

async function getPlaywright() {
  try {
    const { chromium } = await import("playwright");
    return chromium;
  } catch (error) {
    console.error("[Crawler] Failed to load Playwright:", error);
    return null;
  }
}

// ==========================================
// GET /api/crawler - 获取采集任务列表
// ==========================================
export async function GET(request: NextRequest) {
  try {
    const database = await getDatabase();
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");
    const taskType = searchParams.get("taskType");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");

    let query = database.select().from(crawlerTasks).orderBy(desc(crawlerTasks.createdAt));

    if (status) {
      query = query.where(eq(crawlerTasks.status, status)) as any;
    }

    if (taskType) {
      query = query.where(eq(crawlerTasks.taskType, taskType)) as any;
    }

    const tasks = await query.limit(limit).offset(offset);

    const totalResult = await database.select({ count: count() }).from(crawlerTasks);
    const total = totalResult[0]?.count || 0;

    return NextResponse.json({
      success: true,
      data: {
        tasks,
        total,
        limit,
        offset,
      },
    });
  } catch (error: any) {
    console.error("Error fetching crawler tasks:", error);
    return NextResponse.json(
      { success: false, error: error.message || "获取采集任务失败" },
      { status: 500 }
    );
  }
}

// ==========================================
// POST /api/crawler - 创建并执行采集任务
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const database = await getDatabase();
    const body = await request.json();
    const { action, taskId, targetUrl, taskType, config, name } = body;

    if (action === "getTask" && taskId) {
      const task = await database
        .select()
        .from(crawlerTasks)
        .where(eq(crawlerTasks.id, taskId))
        .limit(1);

      if (!task[0]) {
        return NextResponse.json(
          { success: false, error: "任务不存在" },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: task[0],
      });
    }

    if (action === "export" && taskId) {
      const results = await database
        .select()
        .from(crawlerResults)
        .where(eq(crawlerResults.taskId, taskId))
        .orderBy(desc(crawlerResults.crawledAt));

      if (results.length === 0) {
        return NextResponse.json(
          { success: false, error: "没有可导出的数据" },
          { status: 400 }
        );
      }

      const csvHeaders = "标题,内容,时间,作者,评论数";
      const csvRows = [csvHeaders];

      results.forEach((r: any) => {
        const title = (r.title || "").replace(/"/g, '""');
        const content = (r.content || r.data?.content || "").replace(/[\n\r]/g, " ").replace(/"/g, '""');
        const time = (r.data?.publishTime || r.data?.time || "").replace(/"/g, '""');
        const author = (r.data?.author || r.data?.source || "").replace(/"/g, '""');
        const comments = r.data?.comments || r.data?.commentCount || "0";
        
        csvRows.push(`"${title}","${content}","${time}","${author}","${comments}"`);
      });

      const csv = "\uFEFF" + csvRows.join("\n");

      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="crawler_export_${taskId}.csv"`,
        },
      });
    }

    if (action === "getResults" && taskId) {
      const results = await database
        .select()
        .from(crawlerResults)
        .where(eq(crawlerResults.taskId, taskId))
        .orderBy(desc(crawlerResults.crawledAt))
        .limit(100);

      return NextResponse.json({
        success: true,
        data: results,
      });
    }

    if (!targetUrl || !taskType) {
      return NextResponse.json(
        { success: false, error: "缺少必要参数：targetUrl, taskType" },
        { status: 400 }
      );
    }

    let accountInfo = null;
    if (config?.accountId) {
      const accounts = await database
        .select()
        .from(platformAccounts)
        .where(eq(platformAccounts.id, config.accountId))
        .limit(1);
      
      if (accounts[0]) {
        accountInfo = accounts[0];
        await database
          .update(platformAccounts)
          .set({ lastUsedAt: new Date() })
          .where(eq(platformAccounts.id, config.accountId));
      }
    }

    const taskData = insertCrawlerTaskSchema.parse({
      name: name || `${taskType}采集-${new Date().toLocaleString()}`,
      targetUrl,
      taskType,
      status: "pending",
      config: config || {},
      createdBy: "system",
    });

    const [task] = await database.insert(crawlerTasks).values(taskData).returning();

    executeCrawlTask(task.id, targetUrl, taskType, config || {}, accountInfo).catch((error) => {
      console.error(`Crawl task ${task.id} failed:`, error);
    });

    return NextResponse.json({
      success: true,
      data: task,
      message: "采集任务已创建并开始执行",
      accountUsed: accountInfo ? {
        id: accountInfo.id,
        platform: accountInfo.platform,
        accountName: accountInfo.accountName,
      } : null,
    });
  } catch (error: any) {
    console.error("Error in crawler API:", error);
    return NextResponse.json(
      { success: false, error: error.message || "操作失败" },
      { status: 500 }
    );
  }
}

// ==========================================
// 执行采集任务
// ==========================================
async function executeCrawlTask(
  taskId: string,
  targetUrl: string,
  taskType: string,
  config: any,
  accountInfo: any = null
) {
  const database = await getDatabase();

  try {
    await database
      .update(crawlerTasks)
      .set({ status: "running", startedAt: new Date() })
      .where(eq(crawlerTasks.id, taskId));

    let results: any[] = [];

    let usePlaywright = false;
    let browser: any = null;
    let page: any = null;
    
    try {
      const chromium = await getPlaywright();
      if (!chromium) {
        throw new Error("Playwright not available");
      }
      
      const stealth = await createStealthBrowser(chromium, accountInfo);
      browser = stealth.browser;
      page = stealth.page;
      usePlaywright = true;

      if (taskType === "product") {
        results = await crawlProductPage(page, targetUrl, config);
      } else if (taskType === "article") {
        results = await crawlArticlePage(page, targetUrl, config);
      } else if (taskType === "social") {
        results = await crawlSocialPage(page, targetUrl, config);
      } else if (taskType === "api") {
        results = await crawlApiEndpoint(targetUrl, config);
      } else {
        results = await crawlGenericPage(page, targetUrl, config);
      }
    } catch (browserError: any) {
      console.log("Browser operation failed:", browserError.message);
      
      if (browserError.message.includes('验证页面') || browserError.message.includes('反爬虫')) {
        throw browserError;
      }
      
      if (taskType === "api") {
        results = await crawlApiEndpoint(targetUrl, config);
      } else {
        results = await crawlWithHttp(targetUrl, taskType, config, accountInfo);
      }
    } finally {
      if (browser) {
        await browser.close();
      }
    }

    if (results.length > 0) {
      const resultData = results.map((r: any) =>
        insertCrawlerResultSchema.parse({
          taskId,
          url: r.url || targetUrl,
          title: r.title,
          content: r.content,
          data: r.data || {},
          images: r.images || [],
          metadata: r.metadata || {},
        })
      );

      await database.insert(crawlerResults).values(resultData);
    }

    await database
      .update(crawlerTasks)
      .set({
        status: "completed",
        resultCount: results.length,
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));
  } catch (error: any) {
    console.error(`Crawl task ${taskId} error:`, error);

    await database
      .update(crawlerTasks)
      .set({
        status: "failed",
        error: error.message || "采集失败",
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));
  }
}

// ==========================================
// 创建带反检测措施的浏览器实例
// ==========================================
async function createStealthBrowser(chromium: any, accountInfo: any = null) {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--window-size=1920,1080',
    ],
  });

  let domain = undefined;
  if (accountInfo?.cookies) {
    try {
      const cookies = parseCookies(accountInfo.cookies);
      if (cookies.length > 0 && cookies[0].domain) {
        domain = cookies[0].domain.replace(/^\./, '');
      }
    } catch (e) {
      console.log('Failed to parse domain from cookies');
    }
  }

  const context = await browser.newContext({
    userAgent: accountInfo?.metadata?.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1920, height: 1080 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });

  if (accountInfo?.cookies) {
    try {
      const cookies = parseCookies(accountInfo.cookies);
      if (cookies.length > 0) {
        await context.addCookies(cookies);
      }
    } catch (e: any) {
      console.log('Failed to add cookies:', e.message);
    }
  }

  if (accountInfo?.cookiesJson && Array.isArray(accountInfo.cookiesJson)) {
    try {
      const cookies = accountInfo.cookiesJson.map((c: any) => ({
        name: c.name,
        value: c.value,
        domain: c.domain || domain || '.xiaohongshu.com',
        path: c.path || '/',
      }));
      await context.addCookies(cookies);
    } catch (e: any) {
      console.log('Failed to add structured cookies:', e.message);
    }
  }

  const page = await context.newPage();

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    (window as any).chrome = { runtime: {} };
    const originalQuery = window.navigator.permissions.query;
    (window.navigator.permissions as any).query = (parameters: any) => (
      parameters.name === 'notifications' ?
        Promise.resolve({ state: Notification.permission } as PermissionStatus) :
        originalQuery(parameters)
    );
    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });
    Object.defineProperty(navigator, 'languages', {
      get: () => ['zh-CN', 'zh', 'en'],
    });
  });

  return { browser, page };
}

// ==========================================
// 解析 Cookie 字符串为 Playwright 格式
// ==========================================
function parseCookies(cookieString: string): Array<{name: string; value: string; domain: string; path: string}> {
  const cookies: Array<{name: string; value: string; domain: string; path: string}> = [];
  
  if (!cookieString) return cookies;
  
  try {
    const parsed = JSON.parse(cookieString);
    if (Array.isArray(parsed)) {
      return parsed.map((c: any) => ({
        name: c.name || c.Name || '',
        value: c.value || c.Value || '',
        domain: c.domain || c.Domain || '.xiaohongshu.com',
        path: c.path || c.Path || '/',
      })).filter((c: any) => c.name && c.value);
    }
  } catch (e) {
    // not JSON
  }
  
  const pairs = cookieString.split(';');
  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;
    
    const [name, ...valueParts] = trimmed.split('=');
    if (name && valueParts.length > 0) {
      cookies.push({
        name: name.trim(),
        value: valueParts.join('=').trim(),
        domain: '.xiaohongshu.com',
        path: '/',
      });
    }
  }
  
  return cookies;
}

// ==========================================
// 检测是否为验证页面
// ==========================================
async function isVerificationPage(page: any): Promise<{ isVerify: boolean; type: string }> {
  const title = await page.title();
  const content = await page.content();
  
  if (title.includes('京东验证') || 
      content.includes('京东安全验证') ||
      content.includes('jdfw.js') ||
      content.includes('slider-verify') ||
      content.includes('验证码')) {
    return { isVerify: true, type: 'jd_verify' };
  }
  
  if (content.includes('slide-verify') || 
      content.includes('slider') ||
      content.includes('滑块验证')) {
    return { isVerify: true, type: 'slider' };
  }
  
  if (content.includes('人机验证') || 
      content.includes('安全验证') ||
      content.includes('请完成安全验证')) {
    return { isVerify: true, type: 'general' };
  }
  
  return { isVerify: false, type: '' };
}

// ==========================================
// 产品页面采集（带反检测）
// ==========================================
async function crawlProductPage(page: any, url: string, config: any) {
  await page.goto(url, { 
    waitUntil: "domcontentloaded",
    timeout: 60000 
  });
  
  await page.waitForTimeout(1000 + Math.random() * 2000);
  
  const verifyCheck = await isVerificationPage(page);
  if (verifyCheck.isVerify) {
    throw new Error(`检测到验证页面(${verifyCheck.type})，该网站启用了反爬虫保护`);
  }

  const selectors = config.selectors || {};
  const results: any[] = [];

  const maxPages = config.pagination?.maxPages || 1;
  let currentPage = 1;

  while (currentPage <= maxPages) {
    const products = await page.evaluate((sels: any) => {
      const items: any[] = [];
      const productElements = document.querySelectorAll(
        sels.productItem || ".product-item, .goods-item, [data-product-id]"
      );

      productElements.forEach((el: any) => {
        const titleEl = el.querySelector(sels.title || "h2, h3, .title, .name");
        const priceEl = el.querySelector(sels.price || ".price, .amount");
        const imageEl = el.querySelector(sels.image || "img");
        const linkEl = el.querySelector(sels.link || "a");

        if (titleEl) {
          items.push({
            title: titleEl.textContent?.trim(),
            price: priceEl?.textContent?.trim(),
            image: imageEl?.src,
            url: linkEl?.href,
          });
        }
      });

      return items;
    }, selectors);

    results.push(
      ...products.map((p: any) => ({
        title: p.title,
        content: p.price,
        url: p.url || url,
        data: { price: p.price },
        images: p.image ? [p.image] : [],
      }))
    );

    if (config.pagination?.enabled && currentPage < maxPages) {
      const nextButton = await page.$(
        config.pagination.selector || ".next, .pagination-next, [aria-label='下一页']"
      );
      if (nextButton) {
        await nextButton.click();
        await page.waitForTimeout(config.delay || 1000);
        currentPage++;
      } else {
        break;
      }
    } else {
      break;
    }
  }

  return results;
}

// ==========================================
// 文章页面采集
// ==========================================
async function crawlArticlePage(page: any, url: string, config: any) {
  await page.goto(url, { 
    waitUntil: "domcontentloaded",
    timeout: 60000 
  });
  
  await page.waitForTimeout(3000);
  
  const verifyCheck = await isVerificationPage(page);
  if (verifyCheck.isVerify) {
    throw new Error(`检测到验证页面(${verifyCheck.type})`);
  }
  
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

  const pageInfo = await page.evaluate(() => {
    const articleLinks = document.querySelectorAll('a[href*="/article/"], a[href*="/a/"], a[href*="news"], a[href*="post"]');
    const hasMultipleArticles = articleLinks.length > 3;
    const articleContent = document.querySelector('article, .article-content, .post-content, .content');
    const hasArticleContent = articleContent && articleContent.textContent.length > 200;
    
    return {
      isListPage: hasMultipleArticles && !hasArticleContent,
      isDetailPage: hasArticleContent,
      articleCount: articleLinks.length
    };
  });

  if (pageInfo.isListPage) {
    const articles = await page.evaluate(() => {
      const items: any[] = [];
      const selectors = [
        'a[href*="/article/"]',
        '.main a[href*="/a/"]',
        '.article-item a', '.news-item a', '.post-item a',
        '[class*="article"] a', '[class*="news"] a',
        'article a', '.item a'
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
            const parent = link.closest('[class*="item"], [class*="article"], article');
            if (parent) {
              const titleEl = parent.querySelector('h1, h2, h3, .title, [class*="title"]');
              title = titleEl?.textContent?.trim() || '';
            }
          }
          
          if (title && title.length >= 5) {
            seenUrls.add(href);
            items.push({ title: title.substring(0, 200), url: href });
          }
        });
        
        if (items.length >= 10) break;
      }
      
      return items;
    });
    
    return articles.slice(0, 50).map((a: any) => ({
      title: a.title,
      content: '',
      url: a.url,
      data: {},
      images: [],
      metadata: { type: 'list_item' },
    }));
  } else {
    const article = await page.evaluate(() => {
      const titleEl = document.querySelector("h1, .article-title, .post-title, [class*='title']");
      const contentEl = document.querySelector(
        ".article-content, .post-content, article, .content, [class*='content']"
      );
      const authorEl = document.querySelector(".author, .author-name, [rel='author'], [class*='author']");
      const dateEl = document.querySelector(
        ".date, .publish-date, time, [datetime], [class*='time'], [class*='date']"
      );
      const images = Array.from(document.querySelectorAll("article img, .content img, [class*='content'] img"))
        .map((img: any) => img.src)
        .filter(Boolean);

      return {
        title: titleEl?.textContent?.trim(),
        content: contentEl?.textContent?.trim()?.substring(0, 5000),
        author: authorEl?.textContent?.trim(),
        publishDate: dateEl?.textContent?.trim() || dateEl?.getAttribute("datetime"),
        images,
      };
    });

    return [
      {
        title: article.title,
        content: article.content,
        url,
        images: article.images,
        metadata: {
          author: article.author,
          publishDate: article.publishDate,
          type: 'detail'
        },
      },
    ];
  }
}

// ==========================================
// 社交媒体页面采集
// ==========================================
async function crawlSocialPage(page: any, url: string, config: any) {
  await page.goto(url, { waitUntil: "networkidle" });

  const posts = await page.evaluate(() => {
    const items: any[] = [];
    const postElements = document.querySelectorAll(
      ".post, .tweet, .status, [data-post-id], article"
    );

    postElements.forEach((el: any) => {
      const contentEl = el.querySelector(".content, .text, p");
      const authorEl = el.querySelector(".author, .username, [data-user-id]");
      const dateEl = el.querySelector(".date, time, [datetime]");
      const likesEl = el.querySelector(".likes, .favorite-count");
      const images = Array.from(el.querySelectorAll("img"))
        .map((img: any) => img.src)
        .filter((src: string) => !src.includes("avatar") && !src.includes("profile"));

      if (contentEl) {
        items.push({
          content: contentEl.textContent?.trim(),
          author: authorEl?.textContent?.trim(),
          date: dateEl?.textContent?.trim(),
          likes: likesEl?.textContent?.trim(),
          images,
        });
      }
    });

    return items;
  });

  return posts.map((p: any) => ({
    content: p.content,
    url,
    images: p.images,
    metadata: {
      author: p.author,
      date: p.date,
      likes: p.likes,
    },
  }));
}

// ==========================================
// HTTP 备选采集
// ==========================================
async function crawlWithHttp(url: string, taskType: string, config: any, accountInfo: any = null) {
  try {
    const headers: Record<string, string> = {
      'User-Agent': accountInfo?.metadata?.userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      ...config.headers,
    };

    if (accountInfo?.cookies) {
      headers['Cookie'] = accountInfo.cookies;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      throw new Error(`HTTP请求失败: ${response.status}`);
    }

    const html = await response.text();
    const results: any[] = [];

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
    const description = descMatch ? descMatch[1] : '';

    const imageMatches = html.matchAll(/<img[^>]*src=["']([^"']+)["']/gi);
    const images: string[] = [];
    for (const match of imageMatches) {
      const imgUrl = match[1];
      if (imgUrl && !imgUrl.startsWith('data:')) {
        images.push(imgUrl.startsWith('http') ? imgUrl : new URL(imgUrl, url).href);
      }
    }

    const bodyMatch = html.match(/<body[^>]*>([\s\S]+)<\/body>/i);
    const body = bodyMatch ? bodyMatch[1] : '';
    
    let content = body
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    
    if (content.length > 10000) {
      content = content.substring(0, 10000) + '...';
    }

    if (taskType === 'product') {
      const priceMatch = html.match(/[￥$¥]\s*(\d+(?:\.\d{1,2})?)/);
      const price = priceMatch ? priceMatch[1] : '';
      
      results.push({
        url,
        title,
        content,
        images: images.slice(0, 10),
        data: {
          description,
          price,
          priceUnit: priceMatch ? (priceMatch[0].includes('￥') ? 'CNY' : 'USD') : '',
        },
        metadata: { crawledAt: new Date().toISOString(), method: 'http' },
      });
    } else if (taskType === 'article') {
      const authorMatch = html.match(/<meta[^>]*name=["']author["'][^>]*content=["']([^"']+)["']/i);
      const author = authorMatch ? authorMatch[1] : '';
      
      results.push({
        url,
        title,
        content,
        images: images.slice(0, 10),
        data: {
          description,
          author,
          publishDate: '',
          wordCount: content.length,
        },
        metadata: { crawledAt: new Date().toISOString(), method: 'http' },
      });
    } else {
      results.push({
        url,
        title,
        content,
        images: images.slice(0, 10),
        data: { description },
        metadata: { crawledAt: new Date().toISOString(), method: 'http' },
      });
    }

    return results;
  } catch (error: any) {
    console.error('HTTP crawl error:', error);
    throw error;
  }
}

// ==========================================
// API端点采集
// ==========================================
async function crawlApiEndpoint(url: string, config: any) {
  try {
    const response = await fetch(url, {
      headers: config.headers || {},
    });

    if (!response.ok) {
      throw new Error(`API请求失败: ${response.status}`);
    }

    const data = await response.json();
    const results: any[] = [];

    if (Array.isArray(data)) {
      data.forEach((item) => {
        results.push({
          data: item,
          url,
        });
      });
    } else if (data.data && Array.isArray(data.data)) {
      data.data.forEach((item: any) => {
        results.push({
          data: item,
          url,
        });
      });
    } else if (data.items && Array.isArray(data.items)) {
      data.items.forEach((item: any) => {
        results.push({
          data: item,
          url,
        });
      });
    } else {
      results.push({ data, url });
    }

    return results;
  } catch (error: any) {
    console.error("API crawl error:", error);
    throw error;
  }
}

// ==========================================
// 通用页面采集
// ==========================================
async function crawlGenericPage(page: any, url: string, config: any) {
  await page.goto(url, { waitUntil: "networkidle" });

  const selectors = config.selectors || {};
  const results: any[] = [];

  const pageData = await page.evaluate((sels: any) => {
    const data: any = {};
    const items: any[] = [];

    const title = document.querySelector("h1")?.textContent?.trim();

    const mainContent = document.querySelector("main, .main, #main, article");
    const content = mainContent?.textContent?.trim();

    const links = Array.from(document.querySelectorAll("a"))
      .map((a: any) => ({
        text: a.textContent?.trim(),
        href: a.href,
      }))
      .filter((l: any) => l.text && l.href);

    const images = Array.from(document.querySelectorAll("img"))
      .map((img: any) => img.src)
      .filter(Boolean);

    if (sels.listItem) {
      const listItems = document.querySelectorAll(sels.listItem);
      listItems.forEach((el: any) => {
        const item: any = {};
        Object.keys(sels).forEach((key) => {
          if (key !== "listItem" && sels[key]) {
            const el2 = el.querySelector(sels[key]);
            if (el2) {
              item[key] = el2.textContent?.trim();
            }
          }
        });
        if (Object.keys(item).length > 0) {
          items.push(item);
        }
      });
    }

    return { title, content, links, images, items };
  }, selectors);

  if (pageData.items && pageData.items.length > 0) {
    results.push(
      ...pageData.items.map((item: any) => ({
        data: item,
        url,
      }))
    );
  } else {
    results.push({
      title: pageData.title,
      content: pageData.content?.substring(0, 5000),
      url,
      images: pageData.images,
      data: { links: pageData.links?.slice(0, 20) },
    });
  }

  return results;
}
