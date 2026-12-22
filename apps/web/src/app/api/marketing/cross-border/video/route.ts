import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import {
  VideoGenerationClient,
  VideoEditClient,
  Config,
  HeaderUtils,
  SubtitleConfig,
  TextItem
} from "@/lib/coze-compat";
import {
  createS3ObjectStorageFromEnv,
  createDefaultStorageObjectRepository,
  S3ObjectNotFoundError,
  type S3ObjectStorage,
} from "@/lib/storage";

// 与 cross-border/route.ts 共享同一份跨境内容数据（对象 key 由服务端生成）
const CROSS_BORDER_PREFIX = "marketing/cross-border";
const CROSS_BORDER_FILE_NAME = "cross_border_content.json";
const CROSS_BORDER_REF_TYPE = "marketing-data";
const CROSS_BORDER_REF_ID = "cross-border-content";

function getStorage(): S3ObjectStorage {
  return createS3ObjectStorageFromEnv();
}

// 从脚本提取视频提示词（优化版 - 更具体的视觉描述）
function extractVideoPrompt(script: string, productName: string, language: string): string {
  // 提取关键场景描述
  const sceneMatch = script.match(/\*\*场景\d+\*\*[^*]*\n([^*]*)/g);
  let visualDescriptions = "";
  
  if (sceneMatch) {
    // 提取前3个场景的画面描述
    visualDescriptions = sceneMatch.slice(0, 3)
      .map(s => s.replace(/\*\*场景\d+\*\*/g, "").replace(/旁白|台词/g, "").trim())
      .filter(s => s.length > 10)
      .join(". ");
  }

  // 如果没有提取到，使用默认描述
  if (!visualDescriptions || visualDescriptions.length < 20) {
    visualDescriptions = `Professional product showcase of ${productName}. 
Close-up shots highlighting product features and details. 
Smooth camera movements, clean background, studio lighting. 
Product rotating slowly to show all angles. 
High-end commercial advertisement style.`;
  }

  // 根据语言调整风格
  const styleMap: Record<string, string> = {
    en: "Western commercial style, clean and modern aesthetic",
    ja: "Japanese minimalist style, attention to detail",
    ko: "Korean trendy style, vibrant and engaging",
    es: "Latin American style, warm and energetic",
    default: "International commercial style"
  };

  const style = styleMap[language] || styleMap.default;

  return `${visualDescriptions}. 
${style}. 
Cinematic lighting, 4K quality, smooth transitions. 
No text overlay, no logos, pure product visuals.`;
}

// 从脚本提取字幕文本
function extractSubtitleTexts(script: string, duration: number): TextItem[] {
  const texts: TextItem[] = [];
  
  // 提取旁白/台词
  const lines = script.split("\n").filter(line => 
    line.includes("旁白") || line.includes("台词") || line.includes("Voice")
  );

  // 按时长分配字幕
  const segmentDuration = duration / Math.max(lines.length, 3);
  let currentTime = 0;

  lines.slice(0, 5).forEach((line) => {
    const text = line
      .replace(/旁白[\/:：]?\s*/g, "")
      .replace(/台词[\/:：]?\s*/g, "")
      .replace(/\[.*?\]/g, "")
      .trim();
    
    if (text.length > 0) {
      texts.push({
        start_time: currentTime,
        end_time: currentTime + segmentDuration,
        text: text
      });
      currentTime += segmentDuration;
    }
  });

  return texts;
}

// 把视频 URL 写回跨境内容（通过 S3 读改写；内容不存在时静默跳过）
async function saveVideoUrlToContent(contentId: string, videoUrl: string): Promise<void> {
  const storage = getStorage();
  const repository = createDefaultStorageObjectRepository();
  if (!repository) return;
  const records = await repository.findByBusinessRef(CROSS_BORDER_REF_TYPE, CROSS_BORDER_REF_ID);
  if (records.length === 0) return;
  const latest = records[records.length - 1];

  let data: any;
  try {
    const body = await storage.getObject(latest.key);
    data = JSON.parse(body.body.toString("utf8"));
  } catch (error) {
    if (error instanceof S3ObjectNotFoundError) return;
    throw error;
  }

  const contentIndex = data.contents.findIndex((c: any) => c.id === contentId);
  if (contentIndex === -1) return;

  data.contents[contentIndex].videoUrl = videoUrl;
  await storage.uploadObject({
    data: Buffer.from(JSON.stringify(data, null, 2), "utf8"),
    originalName: CROSS_BORDER_FILE_NAME,
    contentType: "application/json",
    prefix: CROSS_BORDER_PREFIX,
    refType: CROSS_BORDER_REF_TYPE,
    refId: CROSS_BORDER_REF_ID,
  });
}

// POST: 生成视频（带字幕）
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { contentId, script, productName, language, addSubtitles = true } = body;

    if (!script || !productName) {
      return NextResponse.json(
        { success: false, error: "缺少必要参数" },
        { status: 400 }
      );
    }

    const config = new Config();
    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);

    // Step 1: 提取视频提示词
    const videoPrompt = extractVideoPrompt(script, productName, language || "en");
    const videoDuration = 10;

    // Step 2: 生成视频
    const videoClient = new VideoGenerationClient(config, customHeaders as Record<string, string>);
    
    const videoResponse = await videoClient.videoGeneration([
      { type: "text", text: videoPrompt }
    ], {
      model: "doubao-seedance-1-5-pro-251215",
      duration: videoDuration,
      ratio: "9:16",
      resolution: "720p",
      generateAudio: true, // 生成音频用于字幕提取
    });

    if (!videoResponse.videoUrl) {
      return NextResponse.json(
        { success: false, error: "视频生成失败" },
        { status: 500 }
      );
    }

    let finalVideoUrl = videoResponse.videoUrl;

    // Step 3: 添加字幕（如果需要）
    if (addSubtitles) {
      try {
        const editClient = new VideoEditClient(config, customHeaders as Record<string, string>);

        // 从脚本提取字幕文本
        const subtitleTexts = extractSubtitleTexts(script, videoDuration);
        
        if (subtitleTexts.length > 0) {
          // 字幕样式配置
          const subtitleConfig: SubtitleConfig = {
            font_pos_config: {
              pos_x: "5%",
              pos_y: "80%",
              width: "90%",
              height: "15%",
            },
            font_size: 42,
            font_color: "#FFFFFFFF", // 白色
            font_type: "1525745", // 方正兰亭大黑
            background_color: "#000000AA", // 半透明黑色背景
            background_border_width: 4,
            border_width: 2,
            border_color: "#000000FF",
          };

          // 添加字幕
          const subtitledVideo = await editClient.addSubtitles(
            finalVideoUrl,
            subtitleConfig,
            { textList: subtitleTexts }
          );

          if (subtitledVideo.url) {
            finalVideoUrl = subtitledVideo.url;
          }
        }
      } catch (subtitleError) {
        console.error("[CrossBorder Video] Subtitle error:", subtitleError);
        // 字幕失败不影响视频返回
      }
    }

    // Step 4: 保存视频URL（写回 S3 跨境内容；失败不影响视频返回）
    try {
      await saveVideoUrlToContent(contentId, finalVideoUrl);
    } catch (saveError) {
      console.error("[CrossBorder Video] Save error:", saveError);
    }

    return NextResponse.json({
      success: true,
      videoUrl: finalVideoUrl,
      prompt: videoPrompt,
      duration: videoDuration,
    });

  } catch (error) {
    console.error("[CrossBorder Video] Generate error:", error);
    return NextResponse.json(
      { success: false, error: "视频生成失败，请稍后重试" },
      { status: 500 }
    );
  }
}
