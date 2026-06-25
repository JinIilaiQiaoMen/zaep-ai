/**
 * XSS 安全工具 - SSR 兼容版
 * 用于处理可能包含恶意脚本的用户输入或外部数据
 */

/**
 * HTML 实体转义映射
 */
const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;",
};

/**
 * 反转义映射
 */
const HTML_UNESCAPE_MAP: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#039;": "'",
  "&nbsp;": " ",
};

/**
 * 安全渲染 HTML 内容
 * 自动移除所有潜在的 XSS 攻击代码
 * SSR 兼容版本
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return "";

  let clean = dirty;

  // 移除 script 标签及其内容
  clean = clean.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");

  // 移除事件处理器属性
  clean = clean.replace(/\s*on\w+\s*=\s*(['"])[^'"]*\1/gi, "");

  // 移除 javascript: 协议
  clean = clean.replace(/javascript:/gi, "");

  // 移除 data: 协议
  clean = clean.replace(/data:/gi, "");

  // 移除 expression()
  clean = clean.replace(/expression\s*\(/gi, "");

  // 移除 vbscript:
  clean = clean.replace(/vbscript:/gi, "");

  // 移除不安全的 CSS expression
  clean = clean.replace(/url\s*\(\s*['"]?\s*javascript:/gi, "url(");

  // 转义剩余的 HTML 标签（作为文本显示）
  clean = escapeHtml(clean);

  return clean;
}

/**
 * 安全渲染纯文本（不保留任何 HTML）
 * 将所有 HTML 标签转义为实体字符
 */
export function escapeHtml(text: string): string {
  if (!text) return "";

  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] || char);
}

/**
 * 解码 HTML 实体
 */
export function unescapeHtml(text: string): string {
  if (!text) return "";

  return text.replace(/&(?:amp|lt|gt|quot|#039|nbsp);/g, (entity) => HTML_UNESCAPE_MAP[entity] || entity);
}

/**
 * 安全渲染加粗文本（保留简单的格式）
 * 仅允许 <strong> 和 <em> 标签
 */
export function sanitizeBoldText(dirty: string): string {
  if (!dirty) return "";

  // 移除所有 HTML 标签
  let clean = dirty;

  // 移除 script
  clean = clean.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");

  // 移除事件处理器
  clean = clean.replace(/\s*on\w+\s*=\s*(['"])[^'"]*\1/gi, "");

  // 移除 javascript:
  clean = clean.replace(/javascript:/gi, "");

  // 只允许 strong/b/em/i 标签，其他转义
  const allowedTags = /(<\/?(?:strong|b|em|i)[^>]*>)/gi;
  const parts = clean.split(allowedTags);

  return parts
    .map((part) => {
      if (/<(?:strong|b|em|i)[^>]*>/i.test(part)) {
        // 允许的标签，清除属性
        return part.replace(/\s+[^>]*>/g, ">");
      }
      // 非标签内容，转义 HTML
      return escapeHtml(part);
    })
    .join("");
}

/**
 * 提取纯文本（移除所有 HTML 标签）
 */
export function stripHtml(html: string): string {
  if (!html) return "";

  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .trim();
}

/**
 * 安全 URL（仅允许 http/https/mailto/tel）
 */
export function sanitizeUrl(url: string): string {
  if (!url) return "";

  const trimmed = url.trim().toLowerCase();

  // 允许的协议
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:")
  ) {
    return url;
  }

  // 移除 javascript: 等危险协议
  if (
    trimmed.includes("javascript:") ||
    trimmed.includes("data:") ||
    trimmed.includes("vbscript:")
  ) {
    return "#";
  }

  return "#";
}

/**
 * 验证并清理文件名
 */
export function sanitizeFilename(filename: string): string {
  if (!filename) return "";

  return filename
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\.{2,}/g, ".")
    .substring(0, 255);
}
