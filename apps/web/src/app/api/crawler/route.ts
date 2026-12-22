import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db/connection";

/** 参数化查询，返回行数组（PostgreSQL 使用 $1/$2 占位符） */
async function queryRows<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const res = await pool.query(sql, params);
  return res.rows as T[];
}

/** 参数化写操作（INSERT/UPDATE/DELETE），返回受影响行数 */
async function execWrite(sql: string, params: any[] = []): Promise<number> {
  const res = await pool.query(sql, params);
  return (res as any).rowCount ?? 0;
}

function generateId() {
  return `crawl_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function rowToTask(row: any): any {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    targetUrl: row.target_url,
    taskType: row.task_type,
    status: row.status,
    config: row.config ? (typeof row.config === 'string' ? JSON.parse(row.config) : row.config) : {},
    resultCount: row.result_count || 0,
    error: row.error,
    createdBy: row.created_by,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToResult(row: any): any {
  if (!row) return null;
  return {
    id: row.id,
    taskId: row.task_id,
    url: row.url,
    title: row.title,
    content: row.content,
    data: row.data ? (typeof row.data === 'string' ? JSON.parse(row.data) : row.data) : {},
    images: row.images ? (typeof row.images === 'string' ? JSON.parse(row.images) : row.images) : [],
    metadata: row.metadata ? (typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata) : {},
    crawledAt: row.crawled_at,
  };
}

function taskToRow(task: any): any {
  return {
    id: task.id,
    name: task.name,
    target_url: task.targetUrl,
    task_type: task.taskType,
    status: task.status,
    config: JSON.stringify(task.config || {}),
    result_count: task.resultCount || 0,
    error: task.error,
    created_by: task.createdBy || 'system',
    started_at: task.startedAt,
    completed_at: task.completedAt,
    created_at: task.createdAt || new Date().toISOString(),
    updated_at: task.updatedAt || new Date().toISOString(),
  };
}

function resultToRow(result: any): any {
  return {
    id: result.id,
    task_id: result.taskId,
    url: result.url,
    title: result.title,
    content: result.content,
    data: JSON.stringify(result.data || {}),
    images: JSON.stringify(result.images || []),
    metadata: JSON.stringify(result.metadata || {}),
    crawled_at: result.crawledAt || new Date().toISOString(),
  };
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

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");
    const taskType = searchParams.get("taskType");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");

    // 动态拼接 WHERE 条件，占位符序号与参数数组严格对应
    const whereSql: string[] = [];
    const whereParams: any[] = [];
    if (status) { whereSql.push("status = $1"); whereParams.push(status); }
    if (taskType) { whereSql.push(`task_type = $${whereParams.length + 1}`); whereParams.push(taskType); }

    const listSql =
      `SELECT * FROM crawler_tasks${whereSql.length ? " WHERE " + whereSql.join(" AND ") : ""} ORDER BY created_at DESC LIMIT $${whereParams.length + 1} OFFSET $${whereParams.length + 2}`;
    const rows = await queryRows(listSql, [...whereParams, limit, offset]);
    const tasks = rows.map(rowToTask);

    const countResult = await queryRows<{ count: string }>("SELECT COUNT(*)::int AS count FROM crawler_tasks");
    const total = Number(countResult[0]?.count) || 0;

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

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, taskId, targetUrl, taskType, config, name } = body;

    if (action === "getTask" && taskId) {
      const row = await queryRows("SELECT * FROM crawler_tasks WHERE id = $1 LIMIT 1", [taskId]);

      if (!row[0]) {
        return NextResponse.json(
          { success: false, error: "任务不存在" },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: rowToTask(row[0]),
      });
    }

    if (action === "export" && taskId) {
      const resultRows = await queryRows(
        "SELECT * FROM crawler_results WHERE task_id = $1 ORDER BY crawled_at DESC",
        [taskId]
      );

      const results = resultRows.map(rowToResult);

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
      const resultRows = await queryRows(
        "SELECT * FROM crawler_results WHERE task_id = $1 ORDER BY crawled_at DESC LIMIT 100",
        [taskId]
      );

      const results = resultRows.map(rowToResult);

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
      const accountRows = await queryRows(
        "SELECT * FROM platform_accounts WHERE id = $1 LIMIT 1",
        [config.accountId]
      );
      
      if (accountRows[0]) {
        accountInfo = {
          id: accountRows[0].id,
          platform: accountRows[0].platform,
          accountName: accountRows[0].account_name,
          cookies: accountRows[0].cookies,
          cookiesJson: accountRows[0].cookies_json ? (
            typeof accountRows[0].cookies_json === 'string' 
              ? JSON.parse(accountRows[0].cookies_json) 
              : accountRows[0].cookies_json
          ) : undefined,
          metadata: accountRows[0].metadata ? (
            typeof accountRows[0].metadata === 'string'
              ? JSON.parse(accountRows[0].metadata)
              : accountRows[0].metadata
          ) : undefined,
        };
        await execWrite(
          "UPDATE platform_accounts SET last_used_at = $1 WHERE id = $2",
          [new Date().toISOString(), config.accountId]
        );
      }
    }

    const taskIdNew = generateId();
    const taskData = {
      id: taskIdNew,
      name: name || `${taskType}采集-${new Date().toLocaleString()}`,
      targetUrl,
      taskType,
      status: "pending",
      config: config || {},
      createdBy: "system",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const taskRow = taskToRow(taskData);
    await execWrite(
      `INSERT INTO crawler_tasks (id, name, target_url, task_type, status, config, result_count, created_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        taskRow.id, taskRow.name, taskRow.target_url, taskRow.task_type, taskRow.status,
        taskRow.config, taskRow.result_count, taskRow.created_by, taskRow.created_at, taskRow.updated_at,
      ]
    );

    executeCrawlTask(taskIdNew, targetUrl, taskType, config || {}, accountInfo).catch((error) => {
      console.error(`Crawl task ${taskIdNew} failed:`, error);
    });

    return NextResponse.json({
      success: true,
      data: taskData,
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

async function executeCrawlTask(
  taskId: string,
  targetUrl: string,
  taskType: string,
  config: any,
  accountInfo: any = null
) {
  try {
    await execWrite(
      "UPDATE crawler_tasks SET status = $1, started_at = $2, updated_at = $3 WHERE id = $4",
      ["running", new Date().toISOString(), new Date().toISOString(), taskId]
    );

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
      for (const r of results) {
        const resultId = `res_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        const resultData = {
          id: resultId,
          taskId,
          url: r.url || targetUrl,
          title: r.title,
          content: r.content,
          data: r.data || {},
          images: r.images || [],
          metadata: r.metadata || {},
          crawledAt: new Date().toISOString(),
        };
        const row = resultToRow(resultData);
        await execWrite(
          `INSERT INTO crawler_results (id, task_id, url, title, content, data, images, metadata, crawled_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [row.id, row.task_id, row.url, row.title, row.content, row.data, row.images, row.metadata, row.crawled_at]
        );
      }
    }

    await execWrite(
      "UPDATE crawler_tasks SET status = $1, result_count = $2, completed_at = $3, updated_at = $4 WHERE id = $5",
      ["completed", results.length, new Date().toISOString(), new Date().toISOString(), taskId]
    );
  } catch (error: any) {
    console.error(`Crawl task ${taskId} error:`, error);

    await execWrite(
      "UPDATE crawler_tasks SET status = $1, error = $2, completed_at = $3, updated_at = $4 WHERE id = $5",
      ["failed", error.message || "采集失败", new Date().toISOString(), new Date().toISOString(), taskId]
    );
  }
}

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
