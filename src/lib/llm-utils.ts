/**
 * LLM工具函数
 * 统一处理LLM流式响应的内容提取
 */

/**
 * 从LLM流式响应中提取文本内容
 * 处理AIMessageChunk对象的各种格式
 */
export function extractContentFromChunk(chunk: any): string {
  if (!chunk) return "";
  
  // 如果是字符串，直接返回
  if (typeof chunk === "string") {
    return chunk;
  }
  
  // 如果是对象
  if (typeof chunk === "object") {
    // 尝试提取 content 字段
    if (chunk.content) {
      if (typeof chunk.content === "string") {
        return chunk.content;
      }
      // content 可能是数组
      if (Array.isArray(chunk.content)) {
        return chunk.content
          .map((item: any) => {
            if (typeof item === "string") return item;
            if (item?.text) return item.text;
            if (item?.type === "text" && item?.text) return item.text;
            return "";
          })
          .join("");
      }
      // content 可能是对象
      if (typeof chunk.content === "object" && chunk.content.text) {
        return chunk.content.text;
      }
    }
    
    // 尝试提取 text 字段
    if (chunk.text && typeof chunk.text === "string") {
      return chunk.text;
    }
    
    // 尝试提取 delta 字段（OpenAI格式）
    if (chunk.delta?.content) {
      return chunk.delta.content;
    }
    
    // 尝试提取 choices 字段（OpenAI格式）
    if (Array.isArray(chunk.choices) && chunk.choices[0]?.delta?.content) {
      return chunk.choices[0].delta.content;
    }
  }
  
  return "";
}

/**
 * 从LLM流式响应中收集所有内容
 */
export async function collectStreamContent(stream: AsyncIterable<any>): Promise<string> {
  let result = "";
  for await (const chunk of stream) {
    result += extractContentFromChunk(chunk);
  }
  return result;
}

/**
 * 检查结果是否无效（如包含[object）
 */
export function isInvalidResult(result: string): boolean {
  return !result || result.includes("[object") || result.trim() === "";
}
