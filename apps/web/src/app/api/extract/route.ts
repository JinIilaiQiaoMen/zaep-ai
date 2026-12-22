/**
 * 内容提取 API
 * 支持正文提取、图片下载、视频解析、表格提取、PDF转换、结构化数据提取
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { getAppBaseUrl } from '@/lib/app-url';

// 提取类型定义
type ExtractType = 'text' | 'image' | 'video' | 'table' | 'pdf' | 'structured';

interface ExtractResult {
  type: ExtractType;
  url?: string;
  data: any;
  metadata?: {
    title?: string;
    description?: string;
    extractedAt: string;
    itemCount?: number;
  };
}

const BLOCKED_HOSTNAMES = [
  'localhost', '127.0.0.1', '0.0.0.0', '::1', '::',
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.azure.com',
  'metadata.cloudflare.com',
  'metadata.apple.com',
];

const PRIVATE_IP_PATTERNS = [
  /^10\./i,
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./i,
  /^192\.168\./i,
  /^169\.254\./i,
  /^fc00:/i,
  /^fe80:/i,
  /^::1$/i,
  /^0:/i,
];

const BLOCKED_PROTOCOLS = ['file:', 'gopher:', 'ftp:', 'data:', 'javascript:', 'vbscript:'];

function validateUrl(urlString: string): { valid: boolean; error?: string } {
  try {
    const url = new URL(urlString);
    const protocol = url.protocol.toLowerCase();
    const hostname = url.hostname.toLowerCase();

    if (BLOCKED_PROTOCOLS.includes(protocol)) {
      return { valid: false, error: `协议 ${protocol} 不允许` };
    }

    if (BLOCKED_HOSTNAMES.some(h => hostname === h || hostname.includes(h))) {
      return { valid: false, error: '此主机不允许访问' };
    }

    if (PRIVATE_IP_PATTERNS.some(pattern => pattern.test(hostname))) {
      return { valid: false, error: '不允许访问内网地址' };
    }

    return { valid: true };
  } catch (error) {
    return { valid: false, error: '无效的URL格式' };
  }
}

/**
 * POST /api/extract - 执行内容提取
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { type, url, content } = body as { type: ExtractType; url?: string; content?: string };

    if (!url && !content) {
      return NextResponse.json(
        { success: false, error: '请提供URL或内容' },
        { status: 400 }
      );
    }

    let result: ExtractResult;

    // 如果提供了URL，使用 fetch 提取
    if (url) {
      const urlValidation = validateUrl(url);
      if (!urlValidation.valid) {
        return NextResponse.json(
          { success: false, error: `URL验证失败: ${urlValidation.error}` },
          { status: 400 }
        );
      }
      result = await extractFromUrl(type, url);
    } else if (content) {
      // 如果提供了内容，使用AI处理
      result = await extractFromContent(type, content);
    } else {
      return NextResponse.json(
        { success: false, error: '无效的输入' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error: any) {
    console.error('内容提取失败:', error);
    return NextResponse.json(
      { success: false, error: error.message || '内容提取失败' },
      { status: 500 }
    );
  }
}

/**
 * 从URL提取内容（使用 fetch，无需浏览器）
 */
async function extractFromUrl(type: ExtractType, url: string): Promise<ExtractResult> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    
    const html = await response.text();
    const metadata = extractMetadata(html, url);

    let data: any;

    switch (type) {
      case 'text':
        data = extractTextFromHtml(html);
        break;
      case 'image':
        data = extractImagesFromHtml(html, url);
        break;
      case 'video':
        data = extractVideosFromHtml(html, url);
        break;
      case 'table':
        data = extractTablesFromHtml(html);
        break;
      case 'pdf':
        data = extractPdfInfoFromHtml(html, url);
        break;
      case 'structured':
        data = extractStructuredFromHtml(html, url);
        break;
      default:
        data = extractTextFromHtml(html);
    }

    return {
      type,
      url,
      data,
      metadata: {
        ...metadata,
        extractedAt: new Date().toISOString(),
        itemCount: Array.isArray(data) ? data.length : 1,
      },
    };
  } catch (error: any) {
    throw new Error(`无法访问URL: ${error.message}`);
  }
}

/**
 * 从HTML提取元数据
 */
function extractMetadata(html: string, url: string): { title: string; description: string } {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
  
  return {
    title: titleMatch ? titleMatch[1].trim() : '',
    description: descMatch ? descMatch[1].trim() : '',
  };
}

/**
 * 提取正文文本
 */
function extractTextFromHtml(html: string): string {
  // 移除脚本和样式
  let text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[^>]*>[\s\S]*?<\/aside>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  
  // 尝试提取主要内容
  const mainMatch = text.match(/<(article|main)[^>]*>([\s\S]*?)<\/\1>/i);
  if (mainMatch) {
    text = mainMatch[2];
  }
  
  // 移除HTML标签
  text = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
  
  return text.substring(0, 10000); // 限制长度
}

/**
 * 提取图片
 */
function extractImagesFromHtml(html: string, baseUrl: string): any[] {
  const images: any[] = [];
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*(?:alt=["']([^"']*)["'])?/gi;
  let match;

  while ((match = imgRegex.exec(html)) !== null) {
    let src = match[1];
    const alt = match[2] || '';

    // 转换相对URL
    if (src.startsWith('//')) {
      src = 'https:' + src;
    } else if (src.startsWith('/')) {
      try {
        const url = new URL(baseUrl);
        src = `${url.protocol}//${url.host}${src}`;
      } catch {
        // ignore
      }
    }

    // 过滤小图标
    if (!src.includes('icon') && !src.includes('logo') && !src.includes('avatar')) {
      images.push({ src, alt });
    }
  }

  return images.slice(0, 50); // 限制数量
}

/**
 * 提取视频
 */
function extractVideosFromHtml(html: string, baseUrl: string): any[] {
  const videos: any[] = [];

  // 提取 video 标签
  const videoRegex = /<video[^>]*>([\s\S]*?)<\/video>/gi;
  let match;
  while ((match = videoRegex.exec(html)) !== null) {
    const content = match[1];
    const sources: string[] = [];

    const srcMatch = match[0].match(/src=["']([^"']+)["']/i);
    if (srcMatch) sources.push(srcMatch[1]);

    const sourceRegex = /<source[^>]+src=["']([^"']+)["']/gi;
    let sourceMatch;
    while ((sourceMatch = sourceRegex.exec(content)) !== null) {
      sources.push(sourceMatch[1]);
    }

    if (sources.length > 0) {
      videos.push({ type: 'video', sources });
    }
  }

  // 提取 iframe 视频
  const iframeRegex = /<iframe[^>]+src=["']([^"']*(?:youtube|vimeo|bilibili|youku)[^"']*)["']/gi;
  while ((match = iframeRegex.exec(html)) !== null) {
    videos.push({ type: 'iframe', src: match[1] });
  }

  return videos;
}

/**
 * 提取表格
 */
function extractTablesFromHtml(html: string): any[] {
  const tables: any[] = [];
  const tableRegex = /<table[^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch;
  let tableIndex = 0;

  while ((tableMatch = tableRegex.exec(html)) !== null) {
    const tableHtml = tableMatch[1];
    const rows: any[] = [];

    // 提取行
    const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let rowMatch;
    let isFirstRow = true;
    let headers: string[] = [];

    while ((rowMatch = rowRegex.exec(tableHtml)) !== null) {
      const rowHtml = rowMatch[1];
      const cells: string[] = [];

      // 提取单元格
      const cellRegex = /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi;
      let cellMatch;
      while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
        cells.push(cellMatch[1].replace(/<[^>]+>/g, '').trim());
      }

      if (cells.length > 0) {
        if (isFirstRow) {
          headers = cells;
          isFirstRow = false;
        } else {
          if (headers.length > 0) {
            const rowData: Record<string, string> = {};
            headers.forEach((h, i) => {
              if (h) rowData[h] = cells[i] || '';
            });
            rows.push(rowData);
          } else {
            rows.push(cells);
          }
        }
      }
    }

    if (rows.length > 0) {
      tables.push({
        index: tableIndex++,
        headers,
        rows: rows.slice(0, 100), // 限制行数
        rowCount: rows.length,
      });
    }
  }

  return tables;
}

/**
 * 提取PDF信息
 */
function extractPdfInfoFromHtml(html: string, url: string): any {
  const pdfLinks: any[] = [];
  const linkRegex = /<a[^>]+href=["']([^"']+\.pdf)["'][^>]*>([^<]*)<\/a>/gi;
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    let href = match[1];
    if (href.startsWith('/')) {
      try {
        const urlObj = new URL(url);
        href = `${urlObj.protocol}//${urlObj.host}${href}`;
      } catch {
        // ignore
      }
    }
    pdfLinks.push({ url: href, text: match[2].trim() || 'PDF文件' });
  }

  return {
    isPdf: url.endsWith('.pdf'),
    url,
    pdfLinks,
    message: pdfLinks.length > 0 ? `找到 ${pdfLinks.length} 个PDF链接` : '未找到PDF文件',
  };
}

/**
 * 提取结构化数据
 */
function extractStructuredFromHtml(html: string, url: string): any {
  const result: any = {
    metadata: extractMetadata(html, url),
    openGraph: {},
    jsonLd: [],
    links: [],
    headings: [],
  };

  // Open Graph
  const ogRegex = /<meta[^>]+property=["']og:([^"']+)["'][^>]+content=["']([^"']+)["']/gi;
  let match;
  while ((match = ogRegex.exec(html)) !== null) {
    result.openGraph[match[1]] = match[2];
  }

  // JSON-LD
  const jsonLdRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((match = jsonLdRegex.exec(html)) !== null) {
    try {
      result.jsonLd.push(JSON.parse(match[1]));
    } catch {
      // ignore
    }
  }

  // 标题结构
  const headingRegex = /<h([1-3])[^>]*>([^<]+)<\/h\1>/gi;
  while ((match = headingRegex.exec(html)) !== null) {
    result.headings.push({
      level: `h${match[1]}`,
      text: match[2].trim(),
    });
  }

  // 链接
  const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi;
  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1];
    const text = match[2].trim();
    if (text && href && !href.startsWith('javascript:')) {
      result.links.push({ url: href, text });
    }
  }
  result.links = result.links.slice(0, 30);

  return result;
}

/**
 * 从内容提取（使用AI）
 */
async function extractFromContent(type: ExtractType, content: string): Promise<ExtractResult> {
  // 调用AI API处理
  const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || getAppBaseUrl();
  const response = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [
        {
          role: 'system',
          content: getSystemPrompt(type),
        },
        {
          role: 'user',
          content,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error('AI处理失败');
  }

  const result = await response.json();
  const aiContent = result.choices?.[0]?.message?.content || result.content || '';

  return {
    type,
    data: parseAIResponse(type, aiContent),
    metadata: {
      extractedAt: new Date().toISOString(),
    },
  };
}

function getSystemPrompt(type: ExtractType): string {
  const prompts: Record<ExtractType, string> = {
    text: '你是一个文本提取专家。请提取用户内容中的正文文本，去除广告、导航栏等无关内容。只返回纯文本。',
    image: '你是一个图片分析专家。请分析内容中的图片信息，返回JSON格式的图片描述列表。',
    video: '你是一个视频分析专家。请提取内容中的视频相关信息，返回JSON格式。',
    table: '你是一个表格数据专家。请将内容中的表格数据提取为JSON数组格式。',
    pdf: '你是一个PDF处理专家。请总结PDF内容的关键信息。',
    structured: '你是一个结构化数据专家。请将内容转换为结构化的JSON数据。',
  };
  return prompts[type];
}

function parseAIResponse(type: ExtractType, content: string): any {
  try {
    // 尝试解析JSON
    const jsonMatch = content.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch {
    // 忽略解析错误
  }
  return { rawContent: content };
}
