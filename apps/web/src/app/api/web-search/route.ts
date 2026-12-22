import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

async function fetchBingSearch(query: string, count: number = 5): Promise<Array<{
  id: string;
  title: string;
  siteName?: string;
  url?: string;
  snippet?: string;
  publishTime?: string;
}>> {
  try {
    const response = await fetch(
      `https://cn.bing.com/search?q=${encodeURIComponent(query)}&count=${count * 2}`,
      {
        cache: "no-store",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          "Connection": "keep-alive",
          "Referer": "https://cn.bing.com/",
        },
      }
    );

    if (!response.ok) {
      console.warn("[Web Search] Bing fetch failed:", response.status);
      return [];
    }

    const html = await response.text();
    const results: Array<{
      id: string;
      title: string;
      siteName?: string;
      url?: string;
      snippet?: string;
    }> = [];

    const h2Items: Array<{ url: string; title: string; container: string }> = [];
    const h2Regex = /<h2[^>]*>[\s\S]*?<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/h2>/gi;
    let h2Match;
    
    while ((h2Match = h2Regex.exec(html)) !== null) {
      const url = h2Match[1];
      const rawTitle = h2Match[2];
      const title = rawTitle.replace(/<[^>]+>/g, "").trim();
      
      if (title && title.length >= 5 && url && url.startsWith("http")) {
        const startIdx = Math.max(0, h2Match.index - 500);
        const endIdx = Math.min(html.length, h2Match.index + h2Match[0].length + 2000);
        const container = html.substring(startIdx, endIdx);
        h2Items.push({ url, title, container });
      }
    }

    let index = 0;
    for (const item of h2Items) {
      if (results.length >= count) break;

      const { url, title, container } = item;

      let snippet = "";
      const snippetPatterns = [
        /<p[^>]*class="[^"]*b_lineclamp\d*[^"]*"[^>]*>([\s\S]*?)<\/p>/i,
        /<div[^>]*class="[^"]*b_caption[^"]*"[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i,
      ];

      for (const pattern of snippetPatterns) {
        const m = container.match(pattern);
        if (m) {
          snippet = m[1].replace(/<[^>]+>/g, "").trim();
          if (snippet.length > 10) break;
        }
      }

      let siteName = "";
      const sitePatterns = [
        /<cite[^>]*>([\s\S]*?)<\/cite>/i,
        /<div[^>]*class="[^"]*b_attribution[^"]*"[^>]*>[\s\S]*?<cite[^>]*>([\s\S]*?)<\/cite>/i,
      ];

      for (const pattern of sitePatterns) {
        const m = container.match(pattern);
        if (m) {
          siteName = m[1].replace(/<[^>]+>/g, "").trim();
          if (siteName.length > 2) break;
        }
      }

      results.push({
        id: `result_${index}_${Date.now()}`,
        title,
        url: url.startsWith("http") ? url : undefined,
        snippet: snippet || undefined,
        siteName: siteName || undefined,
      });
      index++;
    }

    return results.slice(0, count);
  } catch (error) {
    console.error("[Web Search] Bing search error:", error);
    return [];
  }
}

export async function POST(request: NextRequest) {
  try {
    const { query, count, needSummary, timeRange, sites } = await parseBody(request);
    
    if (!query) {
      return NextResponse.json({ error: "搜索关键词不能为空" }, { status: 400 });
    }

    const searchCount = count || 5;
    const webItems = await fetchBingSearch(query, searchCount);

    let summary = "";
    if (needSummary && webItems.length > 0) {
      const snippets = webItems
        .filter(item => item.snippet)
        .map(item => item.snippet)
        .join(" ");
      
      if (snippets) {
        summary = `关于"${query}"的搜索结果摘要：共找到 ${webItems.length} 条相关信息。${snippets.substring(0, 200)}...`;
      } else {
        summary = `关于"${query}"的搜索结果：共找到 ${webItems.length} 条相关结果。`;
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        webItems: webItems.map(item => ({
          id: item.id,
          title: item.title,
          siteName: item.siteName,
          url: item.url,
          snippet: item.snippet,
          summary: item.snippet,
          publishTime: item.publishTime,
        })),
        summary,
      },
    });
  } catch (error) {
    console.error("[Web Search] Error:", error);
    return NextResponse.json({ 
      error: "搜索失败，请稍后重试",
      details: error instanceof Error ? error.message : "未知错误"
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query");
    const count = parseInt(searchParams.get("count") || "5");
    const needSummary = searchParams.get("needSummary") === "true";
    
    if (!query) {
      return NextResponse.json({ error: "搜索关键词不能为空" }, { status: 400 });
    }

    const webItems = await fetchBingSearch(query, count);

    let summary = "";
    if (needSummary && webItems.length > 0) {
      summary = `关于"${query}"的搜索结果：共找到 ${webItems.length} 条相关结果。`;
    }

    return NextResponse.json({
      success: true,
      data: {
        webItems: webItems.map(item => ({
          id: item.id,
          title: item.title,
          siteName: item.siteName,
          url: item.url,
          snippet: item.snippet,
          summary: item.snippet,
          publishTime: item.publishTime,
        })),
        summary,
      },
    });
  } catch (error) {
    console.error("[Web Search] Error:", error);
    return NextResponse.json({ 
      error: "搜索失败，请稍后重试",
      details: error instanceof Error ? error.message : "未知错误"
    }, { status: 500 });
  }
}
