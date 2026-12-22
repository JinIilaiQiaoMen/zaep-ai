/**
 * 工具调用解析
 *
 * 约定 LLM 通过 fenced code block 声明工具调用，语言标记为 tool_call：
 *
 * ```tool_call
 * {"name": "web_search", "params": { "query": "..." }}
 * ```
 *
 * 也兼容一个代码块内声明多个调用：
 *
 * ```tool_call
 * {"toolCalls": [{"name": "...", "params": {...}}]}
 * ```
 */

export interface ParsedToolCall {
  name: string;
  params: Record<string, any>;
}

const TOOL_CALL_FENCE = /```tool_call\s*([\s\S]*?)```/g;
const JSON_FENCE = /```json\s*([\s\S]*?)```/g;
const INLINE_MARKER = /TOOL_CALL:\s*(\{[\s\S]*?\})\s*(?:\n|$)/g;

function normalizeToCalls(value: any): ParsedToolCall[] {
  if (!value || typeof value !== "object") return [];

  if (Array.isArray(value)) {
    return value.flatMap((item) => normalizeToCalls(item));
  }

  if (Array.isArray(value.toolCalls)) {
    return value.toolCalls.flatMap((item: any) => normalizeToCalls(item));
  }

  if (typeof value.name === "string" && value.name.trim()) {
    const params =
      value.params && typeof value.params === "object" ? value.params : {};
    return [{ name: value.name.trim(), params }];
  }

  return [];
}

function tryParseJson(raw: string): any | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * 从文本中解析工具调用指令
 */
export function parseToolCalls(text: string): ParsedToolCall[] {
  if (!text) return [];

  const calls: ParsedToolCall[] = [];

  TOOL_CALL_FENCE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOOL_CALL_FENCE.exec(text)) !== null) {
    const parsed = tryParseJson(match[1]);
    if (parsed) calls.push(...normalizeToCalls(parsed));
  }

  JSON_FENCE.lastIndex = 0;
  while ((match = JSON_FENCE.exec(text)) !== null) {
    const parsed = tryParseJson(match[1]);
    if (parsed) calls.push(...normalizeToCalls(parsed));
  }

  INLINE_MARKER.lastIndex = 0;
  while ((match = INLINE_MARKER.exec(text)) !== null) {
    const parsed = tryParseJson(match[1]);
    if (parsed) calls.push(...normalizeToCalls(parsed));
  }

  // 去重（同一工具 + 同一参数只执行一次）
  const seen = new Set<string>();
  return calls.filter((call) => {
    const key = `${call.name}::${JSON.stringify(call.params)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * 从展示文本中移除工具调用代码块
 */
export function stripToolCallBlocks(text: string): string {
  if (!text) return text;
  return text
    .replace(TOOL_CALL_FENCE, "")
    .replace(INLINE_MARKER, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * 流式输出过滤器
 *
 * 在流式推送时，需要把 ```tool_call 代码块从用户可见内容中剔除。
 * 但代码块可能跨多个 chunk，因此对可能构成围栏前缀的尾部内容做暂存，
 * 待确认后再决定是丢弃（工具调用块）还是补发（普通内容）。
 */
export class ToolCallStreamFilter {
  private buffer = "";
  private suppressing = false;

  private static readonly OPEN_FENCE = "```tool_call";

  /**
   * 送入一个 chunk，返回可安全展示的文本
   */
  push(chunk: string): string {
    this.buffer += chunk;

    if (this.suppressing) {
      const end = this.buffer.indexOf("```");
      if (end === -1) {
        // 工具调用块尚未结束，继续吞掉
        if (this.buffer.length > 20000) this.buffer = this.buffer.slice(-1000);
        return "";
      }
      this.buffer = this.buffer.slice(end + 3);
      this.suppressing = false;
      // 代码块结束后可能还有正文，递归处理剩余内容
      return this.push("");
    }

    const fenceIndex = this.buffer.indexOf(ToolCallStreamFilter.OPEN_FENCE);
    if (fenceIndex !== -1) {
      const visible = this.buffer.slice(0, fenceIndex);
      this.buffer = this.buffer.slice(fenceIndex + ToolCallStreamFilter.OPEN_FENCE.length);
      this.suppressing = true;
      return visible + this.push("");
    }

    // 尾部可能是围栏前缀的一部分（如 "``" / "```tool"），暂存不发出
    const tailLength = this.longestFencePrefixLength(this.buffer);
    const flushable = this.buffer.slice(0, this.buffer.length - tailLength);
    this.buffer = this.buffer.slice(this.buffer.length - tailLength);
    return flushable;
  }

  /**
   * 流结束时调用，返回剩余可展示文本（若正处于工具调用块中则丢弃）
   */
  flush(): string {
    if (this.suppressing) {
      this.buffer = "";
      this.suppressing = false;
      return "";
    }
    const rest = this.buffer;
    this.buffer = "";
    return rest;
  }

  private longestFencePrefixLength(text: string): number {
    const fence = ToolCallStreamFilter.OPEN_FENCE;
    const max = Math.min(fence.length - 1, text.length);
    for (let len = max; len > 0; len--) {
      if (text.endsWith(fence.slice(0, len))) {
        return len;
      }
    }
    return 0;
  }
}