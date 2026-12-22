/**
 * 服务端 Embedding 调用
 *
 * 迁移约束：向量化服务不可用时必须显式抛 EmbeddingUnavailableError（路由映射 503），
 * 禁止返回 null/空数组冒充成功，避免向量写入被静默跳过。
 */

/** 向量化服务不可用（网络失败 / 非 2xx / 响应格式非法 / 空输入） */
export class EmbeddingUnavailableError extends Error {
  readonly cause?: unknown;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "EmbeddingUnavailableError";
    this.cause = options?.cause;
  }
}

export interface EmbedTextOptions {
  /** Embedding 服务地址，缺省读 EMBEDDING_API_URL */
  apiUrl?: string;
  /** 模型名，缺省读 EMBEDDING_MODEL */
  model?: string;
  /** 超时（毫秒），缺省读 EMBEDDING_TIMEOUT_MS 或 30000 */
  timeoutMs?: number;
}

function resolveTimeoutMs(value: string | undefined): number {
  const parsed = Number((value ?? "").trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return 30000;
  return parsed;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * 调用 Ollama 兼容的 /api/embeddings 生成单个文本向量。
 * 失败一律抛 EmbeddingUnavailableError，由调用方决定返回 503 并中止写入。
 */
export async function embedText(
  text: string,
  options: EmbedTextOptions = {},
): Promise<number[]> {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new EmbeddingUnavailableError("向量化失败：输入文本为空");
  }

  const apiUrl = (options.apiUrl ?? process.env.EMBEDDING_API_URL ?? "http://localhost:11434")
    .trim()
    .replace(/\/+$/, "");
  const model = options.model ?? process.env.EMBEDDING_MODEL ?? "nomic-embed-text";
  const timeoutMs = options.timeoutMs ?? resolveTimeoutMs(process.env.EMBEDDING_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(apiUrl + "/api/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: text }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new EmbeddingUnavailableError(
      "向量化服务不可用（" + apiUrl + "）：" + errorMessage(error),
      { cause: error },
    );
  }

  if (!response.ok) {
    throw new EmbeddingUnavailableError(
      "向量化服务返回异常状态：" + String(response.status),
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new EmbeddingUnavailableError("向量化服务返回非 JSON 响应", { cause: error });
  }

  const embedding = (payload as { embedding?: unknown } | null)?.embedding;
  if (
    !Array.isArray(embedding) ||
    embedding.length === 0 ||
    !embedding.every((item) => typeof item === "number" && Number.isFinite(item))
  ) {
    throw new EmbeddingUnavailableError("向量化服务返回的 embedding 非法");
  }

  return embedding as number[];
}
