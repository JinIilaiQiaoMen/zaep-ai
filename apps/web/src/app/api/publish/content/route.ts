import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { ContentItem, ContentStatus } from "@/types/publish";
import { getContentQueue, saveContentQueue } from "@/lib/publish/store";
import { resolvePublishScope } from "@/lib/publish/scope";

// GET: 获取内容队列
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") as ContentStatus | null;
    const limit = parseInt(searchParams.get("limit") || "50");
    const scope = await resolvePublishScope(request);

    let contents = await getContentQueue(scope);

    // 按状态过滤
    if (status) {
      contents = contents.filter(c => c.status === status);
    }

    // 限制数量
    contents = contents.slice(0, limit);

    // 统计
    const allContents = await getContentQueue(scope);
    const stats = {
      total: allContents.length,
      pending: allContents.filter(c => c.status === "pending").length,
      approved: allContents.filter(c => c.status === "approved").length,
      publishing: allContents.filter(c => c.status === "publishing").length,
      published: allContents.filter(c => c.status === "published").length,
      failed: allContents.filter(c => c.status === "failed").length,
    };

    return NextResponse.json({
      success: true,
      contents,
      stats,
    });
  } catch (error) {
    console.error("[Publish Content] GET error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "获取内容队列失败" }, { status: 500 });
  }
}

// POST: 添加内容到队列
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const scope = await resolvePublishScope(request);
    const contents = await getContentQueue(scope);

    // 支持从跨境内容页面添加
    if (body.action === "fromCrossBorder") {
      const { content } = body;
      const newContent: ContentItem = {
        id: `content_${Date.now()}`,
        configId: "cross_border",
        title: content.title || "跨境内容",
        content: content.content || "",
        tags: content.tags || [],
        style: "professional",
        length: content.content?.length > 500 ? "long" : content.content?.length > 200 ? "medium" : "short",
        channels: content.platforms || [],
        status: "pending",
        dataSourceType: "cross_border",
        dataSourceId: content.contentId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      contents.unshift(newContent);
      await saveContentQueue(contents, scope);

      return NextResponse.json({
        success: true,
        content: newContent,
        message: `内容已添加到发布队列，将发布到 ${content.platforms?.length || 0} 个平台`,
      });
    }

    const newContent: ContentItem = {
      id: `content_${Date.now()}`,
      configId: body.configId || "default",
      title: body.title || "未命名内容",
      content: body.content || "",
      tags: body.tags || [],
      style: body.style || "professional",
      length: body.length || "medium",
      channels: body.channels || [],
      status: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    contents.unshift(newContent);
    await saveContentQueue(contents, scope);

    return NextResponse.json({
      success: true,
      content: newContent,
      message: "内容已添加到队列",
    });
  } catch (error) {
    console.error("[Publish Content] POST error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "添加内容失败" }, { status: 500 });
  }
}

// PUT: 更新内容状态
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, status, title, content, tags, scheduledAt } = body;
    const scope = await resolvePublishScope(request);

    const contents = await getContentQueue(scope);
    const index = contents.findIndex(c => c.id === id);

    if (index === -1) {
      return NextResponse.json({ error: "内容不存在" }, { status: 404 });
    }

    // 更新内容
    if (status) contents[index].status = status;
    if (title) contents[index].title = title;
    if (content) contents[index].content = content;
    if (tags) contents[index].tags = tags;
    if (scheduledAt) contents[index].scheduledAt = scheduledAt;
    contents[index].updatedAt = new Date().toISOString();

    // 如果是发布成功，记录发布时间
    if (status === "published") {
      contents[index].publishedAt = new Date().toISOString();
    }

    await saveContentQueue(contents, scope);

    return NextResponse.json({
      success: true,
      content: contents[index],
      message: "内容已更新",
    });
  } catch (error) {
    console.error("[Publish Content] PUT error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "更新内容失败" }, { status: 500 });
  }
}

// DELETE: 删除内容
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "缺少内容ID" }, { status: 400 });
    }

    const scope = await resolvePublishScope(request);

    const contents = await getContentQueue(scope);
    const filteredContents = contents.filter(c => c.id !== id);

    if (filteredContents.length === contents.length) {
      return NextResponse.json({ error: "内容不存在" }, { status: 404 });
    }

    await saveContentQueue(filteredContents, scope);

    return NextResponse.json({
      success: true,
      message: "内容已删除",
    });
  } catch (error) {
    console.error("[Publish Content] DELETE error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "删除内容失败" }, { status: 500 });
  }
}
