import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/coze-compat";
import {
  crawlerTasks,
  crawlerResults,
  insertCrawlerTaskSchema,
  insertCrawlerResultSchema,
} from "@/storage/database/shared/schema";
import { eq } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import { createBrowser, scrollPage, randomDelay } from "@/lib/browser";
import { successResponse, errorResponse } from "@/lib/api-utils";

// ==========================================
// POST /api/crawler/batch - 批量采集
// ==========================================
export async function POST(request: NextRequest) {
  try {
    const db = await getDb(schema);
    const body = await parseBody(request);
    const { urls, taskType = "product", config = {} } = body;

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json(
        { success: false, error: "请提供URL列表" },
        { status: 400 }
      );
    }

    // 创建批量任务
    const batchTaskName = `批量采集-${new Date().toLocaleString()}`;
    const taskData = insertCrawlerTaskSchema.parse({
      name: batchTaskName,
      targetUrl: urls[0], // 使用第一个URL作为主URL
      taskType,
      status: "pending",
      config: {
        ...config,
        isBatch: true,
        totalUrls: urls.length,
      },
      createdBy: "batch",
    });

    const [task] = await db.insert(crawlerTasks).values(taskData).returning();

    // 异步执行批量采集
    executeBatchCrawl(task.id, urls, taskType, config).catch((error) => {
      console.error(`Batch crawl task ${task.id} failed:`, error);
    });

    return NextResponse.json({
      success: true,
      data: {
        taskId: task.id,
        totalUrls: urls.length,
        message: `批量任务已创建，共 ${urls.length} 个URL`,
      },
    });
  } catch (error: any) {
    console.error("Error in batch crawler API:", error);
    return NextResponse.json(
      { success: false, error: error.message || "批量采集失败" },
      { status: 500 }
    );
  }
}

// ==========================================
// 执行批量采集
// ==========================================
async function executeBatchCrawl(
  taskId: string,
  urls: string[],
  taskType: string,
  config: any
) {
  const db = await getDb(schema);
  
  try {
    // 更新任务状态为运行中
    await db
      .update(crawlerTasks)
      .set({ status: "running", startedAt: new Date() })
      .where(eq(crawlerTasks.id, taskId));

    let totalResults = 0;
    const delay = config.delay || 1000;
    let browserInstance: any = null;

    // 尝试使用公共浏览器模块
    try {
      browserInstance = await createBrowser({ targetUrl: urls[0] });
    } catch (browserError: any) {
// // console.log("Playwright not available for batch crawl, using HTTP fetch fallback:", browserError.message);
    }

    // 遍历所有URL
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      
      try {
        let data: any = {};
        
        if (browserInstance) {
          // 使用公共浏览器模块采集
          const page = await browserInstance.context.newPage();
          await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });

          data = await page.evaluate(() => {
            const title = document.querySelector('h1')?.textContent?.trim();
            const content = document.querySelector('main, article, .content')?.textContent?.trim();
            const images = Array.from(document.querySelectorAll('img'))
              .map((img: any) => img.src)
              .filter(Boolean)
              .slice(0, 10);

            return { title, content, images };
          });

          await page.close();
          
          // 使用公共模块随机延迟
          await randomDelay(500, 1500);
        } else {
          // 使用 HTTP 备选方案
          const response = await fetch(url, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            },
          });

          if (response.ok) {
            const html = await response.text();
            
            const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            const title = titleMatch ? titleMatch[1].trim() : '';
            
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
              if (match[1] && !match[1].startsWith('data:')) {
                images.push(match[1]);
              }
            }
            
            data = { title, content, images: images.slice(0, 10) };
          }
        }

        // 保存结果
        const resultData = insertCrawlerResultSchema.parse({
          taskId,
          url,
          title: data.title,
          content: data.content?.substring(0, 5000),
          images: data.images || [],
          data: { ...data, batchIndex: i + 1, method: browserInstance ? 'playwright' : 'http' },
        });

        await db.insert(crawlerResults).values(resultData);
        totalResults++;

        // 延迟（使用公共模块）
        if (i < urls.length - 1) {
          await randomDelay(delay, delay + 500);
        }
      } catch (urlError) {
        console.error(`Failed to crawl URL ${url}:`, urlError);
        // 继续下一个URL
      }
    }

    // 使用公共模块关闭浏览器
    if (browserInstance) {
      await browserInstance.close();
    }

    // 更新任务状态为完成
    await db
      .update(crawlerTasks)
      .set({
        status: "completed",
        resultCount: totalResults,
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));

  } catch (error: any) {
    console.error(`Batch crawl task ${taskId} error:`, error);

    // 更新任务状态为失败
    await db
      .update(crawlerTasks)
      .set({
        status: "failed",
        error: error.message || "批量采集失败",
        completedAt: new Date(),
      })
      .where(eq(crawlerTasks.id, taskId));
  }
}
