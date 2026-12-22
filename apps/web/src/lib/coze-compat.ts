/**
 * Coze SDK 兼容性层
 * 提供统一的 LLM 客户端接口，替代 coze-coding-dev-sdk
 */

import { LLMClient as OriginalLLMClient, LLMMessage, StreamChunk, getLLMConfigFromEnv } from "./llm-client";

import { S3ConfigError, S3ObjectStorage, createDefaultStorageObjectRepository } from "./storage";

export type { LLMMessage, StreamChunk };

export interface LLMConfig {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  apiKey?: string;
  endpoint?: string;
  baseURL?: string;
}

export interface LLMResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason?: string;
}

export class Config {
  model?: string;
  temperature?: number;
  apiKey?: string;
  endpoint?: string;
  
  constructor(config?: LLMConfig) {
    // 优先使用传入的配置
    if (config?.apiKey || config?.endpoint) {
      this.model = config.model || process.env.LLM_MODEL || "qwen2.5:7b";
      this.temperature = config.temperature;
      this.apiKey = config.apiKey;
      this.endpoint = config.endpoint;
    } else {
      // 从模型注册中心获取活跃模型配置
      try {
        const { getActiveLLMConfig } = require('./model-registry');
        const registryConfig = getActiveLLMConfig();
        this.model = registryConfig.model;
        this.temperature = config?.temperature;
        this.apiKey = registryConfig.apiKey;
        this.endpoint = registryConfig.endpoint;
      } catch {
        // 回退到环境变量
        this.model = config?.model || process.env.LLM_MODEL || "qwen2.5:7b";
        this.temperature = config?.temperature;
        this.apiKey = config?.apiKey || process.env.LLM_API_KEY;
        this.endpoint = config?.endpoint || process.env.LLM_API_URL;
      }
    }
  }
}

export class CozeLLMClient {
  private client: OriginalLLMClient;
  private config: Config;
  isOllama: boolean = true;

  constructor(config: Config) {
    this.config = config;
    const llmConfig = {
      endpoint: config.endpoint || process.env.LLM_API_URL || "http://localhost:11434",
      apiKey: config.apiKey || process.env.LLM_API_KEY,
      model: config.model || process.env.LLM_MODEL || "qwen2.5:7b",
      authType: "none" as const,
    };
    this.client = new OriginalLLMClient(llmConfig);
  }

  async chat(
    messages: LLMMessage[],
    options?: { temperature?: number; model?: string }
  ): Promise<LLMResponse> {
    const response = await this.client.chat(messages);
    return {
      content: response.content,
      usage: response.usage,
      finishReason: response.finishReason,
    };
  }

  async *chatStream(
    messages: LLMMessage[],
    options?: { temperature?: number; model?: string }
  ): AsyncGenerator<{ content: string; done?: boolean }> {
    for await (const chunk of this.client.chatStream(messages)) {
      yield chunk;
    }
  }

  async *stream(
    messages: LLMMessage[],
    options?: { temperature?: number; model?: string },
    _systemPrompt?: string,
    _customHeaders?: Record<string, string>
  ): AsyncGenerator<{ content: string | Uint8Array; done?: boolean }> {
    const tempMessages = [...messages];
    
    for await (const chunk of this.client.chatStream(tempMessages)) {
      const content = typeof chunk.content === 'string' 
        ? chunk.content 
        : String(chunk.content || '');
      yield { content, done: chunk.done };
    }
  }

  async invoke(
    messages: LLMMessage[],
    options?: { temperature?: number; model?: string }
  ): Promise<LLMResponse> {
    return this.chat(messages, options);
  }
}

export const HeaderUtils = {
  extractForwardHeaders: (headers: Headers): Record<string, string> => {
    const forwardHeaders: Record<string, string> = {};
    const headersToForward = [
      "authorization",
      "x-api-key",
      "x-request-id",
      "x-correlation-id",
      "x-tenant-id",
      "x-user-id",
      "x-session-id",
    ];

    headersToForward.forEach((key) => {
      const value = headers.get(key);
      if (value) {
        forwardHeaders[key] = value;
      }
    });

    return forwardHeaders;
  },
};

export interface SearchResultItem {
  id?: string;
  title: string;
  site_name?: string;
  url?: string;
  snippet?: string;
  summary?: string;
  publish_time?: string;
  logo_url?: string;
  auth_info_des?: string;
  auth_info_level?: string;
}

export interface SearchResponse {
  code: number;
  msg?: string;
  web_items?: SearchResultItem[];
  summary?: string;
}

export interface AdvancedSearchOptions {
  searchType?: "web" | "news" | "academic";
  count?: number;
  needSummary?: boolean;
  timeRange?: string;
  sites?: string[];
}

export class SearchClient {
  private config: Config;
  private customHeaders: Record<string, string>;

  constructor(config: Config, customHeaders?: Record<string, string>) {
    this.config = config;
    this.customHeaders = customHeaders || {};
  }

  async webSearch(query: string, count: number = 5, needSummary: boolean = false): Promise<SearchResponse> {
    try {
      const response = await fetch("/api/web-search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          query,
          count,
          needSummary,
        }),
      });

      if (!response.ok) {
        return { code: -1, msg: `Search failed: ${response.status}` };
      }

      const data = await response.json();
      return {
        code: 0,
        web_items: data.data?.webItems || [],
        summary: data.data?.summary,
      };
    } catch (error) {
      console.error("[SearchClient] Web search error:", error);
      return { code: -1, msg: error instanceof Error ? error.message : "Search failed" };
    }
  }

  async advancedSearch(query: string, options: AdvancedSearchOptions = {}): Promise<SearchResponse> {
    try {
      const response = await fetch("/api/web-search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          query,
          ...options,
        }),
      });

      if (!response.ok) {
        return { code: -1, msg: `Search failed: ${response.status}` };
      }

      const data = await response.json();
      return {
        code: 0,
        web_items: data.data?.webItems || [],
        summary: data.data?.summary,
      };
    } catch (error) {
      console.error("[SearchClient] Advanced search error:", error);
      return { code: -1, msg: error instanceof Error ? error.message : "Search failed" };
    }
  }
}

export enum DataSourceType {
  TEXT = "text",
  URL = "url",
  URI = "uri",
  FILE = "file",
}

export interface KnowledgeDocument {
  source: DataSourceType;
  raw_data?: string;
  url?: string;
  uri?: string;
  content?: string;
}

export interface KnowledgeResponse {
  code: number;
  msg?: string;
  doc_ids?: string[];
}

export class KnowledgeClient {
  private config: Config;
  private customHeaders: Record<string, string>;

  constructor(config: Config, customHeaders?: Record<string, string>) {
    this.config = config;
    this.customHeaders = customHeaders || {};
  }

  async addDocuments(documents: KnowledgeDocument[], datasetName: string): Promise<KnowledgeResponse> {
    try {
      const response = await fetch("/api/knowledge-bases/add-document", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          knowledgeBaseId: datasetName.replace("kb_", ""),
          type: documents[0]?.source === DataSourceType.URL ? "url" : "text",
          content: documents[0]?.raw_data || documents[0]?.url || documents[0]?.content || "",
        }),
      });

      const data = await response.json();
      return {
        code: data.success ? 0 : -1,
        msg: data.error || data.message,
        doc_ids: data.docIds || [],
      };
    } catch (error) {
      console.error("[KnowledgeClient] Add documents error:", error);
      return { code: -1, msg: error instanceof Error ? error.message : "Failed to add documents" };
    }
  }

  async search(query: string, tables: string[], topK: number = 10, minScore: number = 0): Promise<any> {
    try {
      const response = await fetch("/api/web-search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          query,
          count: topK,
          needSummary: true,
        }),
      });

      const data = await response.json();
      return {
        code: 0,
        chunks: (data.data?.webItems || []).map((item: SearchResultItem, index: number) => ({
          id: item.id || `chunk_${index}`,
          doc_id: item.url || `doc_${index}`,
          content: item.snippet || item.summary || "",
          score: 0.9,
        })),
      };
    } catch (error) {
      console.error("[KnowledgeClient] Search error:", error);
      return { code: -1, msg: error instanceof Error ? error.message : "Search failed", chunks: [] };
    }
  }
}

export interface S3StorageConfig {
  endpointUrl?: string;
  accessKey?: string;
  secretKey?: string;
  bucketName?: string;
  region?: string;
  /** 浏览器可达的预签名 endpoint（与内部 endpoint 可不同，MinIO 内网/本地映射场景） */
  presignEndpointUrl?: string;
  /** 是否强制 path-style，默认 true（MinIO 场景必须开启） */
  forcePathStyle?: boolean;
}

export interface UploadFileOptions {
  fileContent: Buffer | Uint8Array;
  fileName: string;
  contentType?: string;
}

export interface ReadFileOptions {
  fileKey: string;
}

export interface DeleteFileOptions {
  fileKey: string;
}

export interface PresignedUrlOptions {
  key: string;
  /** 预签名有效期（秒），默认 300，最长 7 天 */
  expireTime?: number;
}

/**
 * Coze SDK 兼容的 S3 客户端
 *
 * 迁移后不再依赖不存在的 /api/storage/* 路由，而是直接调用服务端 S3 适配器：
 *  - uploadFile：服务端生成对象 key 并上传（原始文件名只作元数据，返回 key）
 *  - readFile：服务端直接 GetObject
 *  - deleteFile：删除物理对象并写 storage_objects 墓碑
 *  - generatePresignedUrl：短时效 GET 预签名，失败必须抛错（禁止降级返回裸 key）
 */
export class S3Storage {
  private config: S3StorageConfig;
  private storage: S3ObjectStorage | null = null;

  constructor(config: S3StorageConfig) {
    const endpoint =
      config.endpointUrl ||
      process.env.S3_ENDPOINT ||
      process.env.S3_ENDPOINT_URL ||
      process.env.COZE_BUCKET_ENDPOINT_URL;
    this.config = {
      endpointUrl: endpoint,
      presignEndpointUrl:
        config.presignEndpointUrl ||
        process.env.S3_PRESIGN_ENDPOINT ||
        endpoint,
      accessKey: config.accessKey || process.env.S3_ACCESS_KEY,
      secretKey: config.secretKey || process.env.S3_SECRET_KEY,
      bucketName:
        config.bucketName ||
        process.env.S3_BUCKET ||
        process.env.S3_BUCKET_NAME ||
        process.env.COZE_BUCKET_NAME,
      region: config.region || process.env.S3_REGION || "us-east-1",
      forcePathStyle: config.forcePathStyle ?? true,
    };
  }

  /** 延迟创建适配器：缺少配置时在调用点抛错，而不是构造时静默成功 */
  private getStorage(): S3ObjectStorage {
    if (this.storage) return this.storage;
    const { endpointUrl, bucketName, accessKey, secretKey } = this.config;
    if (!endpointUrl || !bucketName || !accessKey || !secretKey) {
      throw new S3ConfigError(
        "S3Storage 缺少 S3 配置（endpointUrl/bucketName/accessKey/secretKey）"
      );
    }
    this.storage = new S3ObjectStorage(
      {
        endpoint: endpointUrl,
        presignEndpoint: this.config.presignEndpointUrl || endpointUrl,
        bucket: bucketName,
        accessKey,
        secretKey,
        region: this.config.region || "us-east-1",
        forcePathStyle: this.config.forcePathStyle,
      },
      createDefaultStorageObjectRepository()
    );
    return this.storage;
  }

  async uploadFile(options: UploadFileOptions): Promise<string> {
    const { fileContent, fileName, contentType } = options;
    const segments = fileName.split("/").filter((segment) => segment.length > 0);
    const originalName = segments.pop() || fileName;
    const prefix = segments.length > 0 ? segments.join("/") : "uploads";
    const stored = await this.getStorage().uploadObject({
      data: Buffer.isBuffer(fileContent) ? fileContent : Buffer.from(fileContent),
      originalName,
      contentType,
      prefix,
    });
    return stored.key;
  }

  async readFile(options: ReadFileOptions): Promise<Buffer> {
    const { body } = await this.getStorage().getObject(options.fileKey);
    return body;
  }

  async deleteFile(options: DeleteFileOptions): Promise<void> {
    await this.getStorage().deleteObject(options.fileKey);
  }

  async generatePresignedUrl(options: PresignedUrlOptions): Promise<string> {
    return this.getStorage().presignGet(options.key, options.expireTime ?? 300);
  }
}
export interface VideoGenerationOptions {
  model?: string;
  duration?: number;
  ratio?: string;
  resolution?: string;
  generateAudio?: boolean;
}

export interface VideoTextItem {
  type: "text";
  text: string;
}

export interface VideoGenerationResponse {
  videoUrl?: string;
  video_id?: string;
  status?: string;
}

export class VideoGenerationClient {
  private config: Config;
  private customHeaders: Record<string, string>;

  constructor(config: Config, customHeaders: Record<string, string> = {}) {
    this.config = config;
    this.customHeaders = customHeaders;
  }

  async videoGeneration(
    content: VideoTextItem[],
    options: VideoGenerationOptions = {}
  ): Promise<VideoGenerationResponse> {
    try {
      const response = await fetch("/api/video/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          content,
          options,
        }),
      });

      if (!response.ok) {
        throw new Error(`Video generation failed: ${response.status}`);
      }

      const data = await response.json();
      return {
        videoUrl: data.videoUrl || data.url,
        video_id: data.videoId,
        status: data.status,
      };
    } catch (error) {
      console.error("[VideoGenerationClient] Error:", error);
      throw error;
    }
  }
}

export interface SubtitleConfig {
  font_pos_config?: {
    pos_x?: string;
    pos_y?: string;
    width?: string;
    height?: string;
  };
  font_size?: number;
  font_color?: string;
  font_type?: string;
  background_color?: string;
  background_border_width?: number;
  border_width?: number;
  border_color?: string;
}

export interface TextItem {
  start_time: number;
  end_time: number;
  text: string;
}

export interface SubtitleOptions {
  textList: TextItem[];
}

export interface VideoEditResponse {
  url?: string;
  status?: string;
}

export class VideoEditClient {
  private config: Config;
  private customHeaders: Record<string, string>;

  constructor(config: Config, customHeaders: Record<string, string> = {}) {
    this.config = config;
    this.customHeaders = customHeaders;
  }

  async addSubtitles(
    videoUrl: string,
    subtitleConfig: SubtitleConfig,
    options: SubtitleOptions
  ): Promise<VideoEditResponse> {
    try {
      const response = await fetch("/api/video/add-subtitles", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.customHeaders,
        },
        body: JSON.stringify({
          videoUrl,
          subtitleConfig,
          textList: options.textList,
        }),
      });

      if (!response.ok) {
        throw new Error(`Add subtitles failed: ${response.status}`);
      }

      const data = await response.json();
      return {
        url: data.videoUrl || data.url,
        status: data.status,
      };
    } catch (error) {
      console.error("[VideoEditClient] Error:", error);
      throw error;
    }
  }
}

import { getDb } from "./db-client";

export { getDb };

export const LLMClient = CozeLLMClient;
