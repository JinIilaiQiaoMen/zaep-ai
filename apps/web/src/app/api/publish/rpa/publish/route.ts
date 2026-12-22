import { parseBody, AppError } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { getAppBaseUrl } from '@/lib/app-url';
import { getDbInstance } from "@/storage/database";
import * as schema from "@/storage/database/shared/schema";
import { PlatformAuthorization } from "@/types/publish";
import {
  getAuthorizations,
  updateAuthorizationStats,
  getPublishTasks,
  getPublishTaskByIdAnyScope,
  updatePublishTaskStatusAnyScope,
  savePublishTasks,
  type PublishTask,
} from "@/lib/publish/store";
import { resolvePublishScope } from "@/lib/publish/scope";

/**
 * RPA自动化发布API
 *
 * 使用OpenClaw RPA服务自动化发布内容到各平台
 * 流程：
 * 1. 获取平台授权（cookies）
 * 2. 调用OpenClaw执行发布任务
 * 3. 监控发布状态
 * 4. 更新发布结果
 */

// 平台发布配置
const PLATFORM_PUBLISH_CONFIG: Record<string, {
  publishUrl: string;
  selectors: {
    contentInput: string;
    publishButton: string;
    imageUpload?: string;
    videoUpload?: string;
  };
}> = {
  xiaohongshu: {
    publishUrl: "https://creator.xiaohongshu.com/publish/publish",
    selectors: {
      contentInput: ".c-input__inner, [contenteditable='true'], textarea",
      publishButton: ".publishBtn, button[class*='publish']",
      imageUpload: "input[type='file'][accept*='image']",
      videoUpload: "input[type='file'][accept*='video']",
    },
  },
  douyin: {
    publishUrl: "https://creator.douyin.com/creator-micro/content/publish",
    selectors: {
      contentInput: ".editor-wrapper textarea, [contenteditable='true']",
      publishButton: ".submit-btn, button[class*='publish']",
      videoUpload: "input[type='file'][accept*='video']",
    },
  },
  weibo: {
    publishUrl: "https://weibo.com",
    selectors: {
      contentInput: ".W_input, textarea[name='content']",
      publishButton: ".W_btn_a, button[type='submit']",
      imageUpload: "input[type='file']",
    },
  },
  tiktok: {
    publishUrl: "https://www.tiktok.com/creator-center/upload",
    selectors: {
      contentInput: "[contenteditable='true'], textarea",
      publishButton: "button[type='submit']",
      videoUpload: "input[type='file']",
    },
  },
};

// GET: 获取发布任务状态
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");
    const contentId = searchParams.get("contentId");
    const scope = await resolvePublishScope(request);

    const tasks = await getPublishTasks(scope);

    if (taskId) {
      const task = tasks.find(t => t.id === taskId);
      if (!task) {
        return NextResponse.json({ error: "任务不存在" }, { status: 404 });
      }
      return NextResponse.json({ success: true, task });
    }

    if (contentId) {
      const contentTasks = tasks.filter(t => t.contentId === contentId);
      return NextResponse.json({ success: true, tasks: contentTasks });
    }

    // 返回所有任务（最近100条）
    return NextResponse.json({
      success: true,
      tasks: tasks.slice(0, 100),
    });
  } catch (error) {
    console.error("[RPA Publish] GET error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "获取任务失败" }, { status: 500 });
  }
}

// POST: 创建发布任务
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      contentId,
      platform,
      authorizationId,
      content
    } = body;
    const scope = await resolvePublishScope(request);

    if (!platform || !authorizationId) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    // 验证平台配置
    const platformConfig = PLATFORM_PUBLISH_CONFIG[platform];
    if (!platformConfig) {
      return NextResponse.json({ error: "不支持的平台" }, { status: 400 });
    }

    // 验证授权
    const auths = await getAuthorizations(scope);
    const auth = auths.find(a => a.id === authorizationId && a.status === "active");
    if (!auth) {
      return NextResponse.json({ error: "授权无效或已过期" }, { status: 400 });
    }

    // 创建发布任务
    const task: PublishTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      contentId: contentId || `content_${Date.now()}`,
      platform,
      status: "pending",
      authorizationId,
      content: {
        title: content?.title || "",
        text: content?.text || content?.content || "",
        images: content?.images || [],
        video: content?.video,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 获取OpenClaw配置
    const db = await getDbInstance();
    const configs = await db.query.openclawConfigs.findMany({ limit: 1 });

    if (configs.length === 0 || !configs[0].webhookUrl) {
      // OpenClaw 未配置：发布未真正执行，必须显式标记失败，不能伪装成功。
      task.status = "failed";
      task.result = {
        error:
          "OpenClaw 未配置，发布未执行。请在系统设置中配置 webhookUrl 与 apiKey 后重试（平台：" +
          platform +
          "）",
      };
      task.completedAt = new Date().toISOString();

      const tasks = await getPublishTasks(scope);
      tasks.unshift(task);
      await savePublishTasks(tasks, scope);

      return NextResponse.json(
        {
          success: false,
          task,
          error: "RPA 发布服务未配置",
          message: "OpenClaw 未配置，本次未真实发布。请配置 webhookUrl 与 apiKey 后重试。",
        },
        { status: 503 },
      );
    }

    const openclawConfig = configs[0];

    // 保存任务
    const tasks = await getPublishTasks(scope);
    tasks.unshift(task);
    await savePublishTasks(tasks, scope);

    // 解析cookies（仓库读出时已解密 platformData.cookies）
    let cookies = null;
    if (auth.platformData?.cookies) {
      cookies = auth.platformData.cookies;
    }

    // 调用OpenClaw执行发布
    try {
      task.status = "running";
      task.updatedAt = new Date().toISOString();
      await savePublishTasks(tasks, scope);

      const response = await fetch(openclawConfig.webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${openclawConfig.apiKey}`,
        },
        body: JSON.stringify({
          action: "rpa_publish",
          platform,
          taskId: task.id,
          cookies,
          publishUrl: platformConfig.publishUrl,
          selectors: platformConfig.selectors,
          content: task.content,
          callbackUrl: `${process.env.COZE_PROJECT_DOMAIN_DEFAULT || getAppBaseUrl()}/api/publish/rpa/publish/callback`,
        }),
      });

      if (response.ok) {
        return NextResponse.json({
          success: true,
          task,
          message: "发布任务已提交，正在执行中...",
        });
      } else {
        throw new Error("OpenClaw调用失败");
      }
    } catch (fetchError) {
      console.error("[RPA Publish] OpenClaw error:", fetchError);

      // OpenClaw调用失败
      task.status = "failed";
      task.result = { error: "RPA服务调用失败" };
      task.completedAt = new Date().toISOString();
      await savePublishTasks(tasks, scope);

      return NextResponse.json({
        success: false,
        task,
        message: "发布失败，RPA服务不可用",
      });
    }
  } catch (error) {
    console.error("[RPA Publish] POST error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "创建任务失败" }, { status: 500 });
  }
}

// PUT: 更新任务状态（用于OpenClaw回调）
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { taskId, status, result } = body;

    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }

    const existing = await getPublishTaskByIdAnyScope(taskId);
    if (!existing) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    const updated = await updatePublishTaskStatusAnyScope(taskId, {
      status,
      result,
      completedAt: status === "success" || status === "failed"
        ? new Date().toISOString()
        : null,
    });

    // 更新授权统计
    await updateAuthorizationStats(existing.authorizationId, status === "success");

    return NextResponse.json({
      success: true,
      task: updated,
    });
  } catch (error) {
    console.error("[RPA Publish] PUT error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "更新任务失败" }, { status: 500 });
  }
}

// DELETE: 取消/删除任务
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const taskId = searchParams.get("taskId");

    if (!taskId) {
      return NextResponse.json({ error: "缺少任务ID" }, { status: 400 });
    }

    const scope = await resolvePublishScope(request);
    const tasks = await getPublishTasks(scope);
    const filteredTasks = tasks.filter(t => t.id !== taskId);

    if (filteredTasks.length === tasks.length) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    await savePublishTasks(filteredTasks, scope);

    return NextResponse.json({
      success: true,
      message: "任务已删除",
    });
  } catch (error) {
    console.error("[RPA Publish] DELETE error:", error);
    if (error instanceof AppError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    return NextResponse.json({ error: "删除任务失败" }, { status: 500 });
  }
}
