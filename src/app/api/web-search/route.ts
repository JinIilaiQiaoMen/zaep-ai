import { NextRequest, NextResponse } from "next/server";
import { SearchClient, Config, HeaderUtils } from "@/lib/coze-compat";

export async function POST(request: NextRequest) {
  try {
    const { query, count, needSummary, timeRange, sites } = await request.json();
    
    if (!query) {
      return NextResponse.json({ error: "搜索关键词不能为空" }, { status: 400 });
    }

    // 提取请求头
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    
    // 初始化搜索客户端
    const config = new Config();
    const client = new SearchClient(config, customHeaders);
    
    // 执行搜索
    const response = await client.advancedSearch(query, {
      searchType: "web",
      count: count || 5,
      needSummary: needSummary ?? true,
      timeRange: timeRange,
      sites: sites,
    });

    return NextResponse.json({
      success: true,
      data: {
        webItems: response.web_items?.map(item => ({
          id: item.id,
          title: item.title,
          siteName: item.site_name,
          url: item.url,
          snippet: item.snippet,
          summary: item.summary,
          publishTime: item.publish_time,
          logoUrl: item.logo_url,
          authInfoDes: item.auth_info_des,
          authInfoLevel: item.auth_info_level,
        })) || [],
        summary: response.summary,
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

    // 提取请求头
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    
    // 初始化搜索客户端
    const config = new Config();
    const client = new SearchClient(config, customHeaders);
    
    // 执行搜索
    const response = await client.webSearch(query, count, needSummary);

    return NextResponse.json({
      success: true,
      data: {
        webItems: response.web_items?.map(item => ({
          id: item.id,
          title: item.title,
          siteName: item.site_name,
          url: item.url,
          snippet: item.snippet,
          summary: item.summary,
          publishTime: item.publish_time,
          logoUrl: item.logo_url,
        })) || [],
        summary: response.summary,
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
