/**
 * 服务端 S3 对象存储适配器（基于 @aws-sdk/client-s3）
 *
 * 设计约束（来自迁移方案第 4 节）：
 *  - 对象 key 由服务端生成（业务前缀/uuid/安全化文件名），用户原始文件名只作为元数据；
 *  - 上传前计算 SHA-256，成功后写入 storage_objects（失败时补偿删除已上传对象）；
 *  - 不返回永久公开 URL：下载只签发短时效 GET 预签名，默认 300 秒；
 *  - 预签名失败必须抛错，禁止降级返回裸 key；
 *  - 内部 endpoint 与浏览器可达的 presign endpoint 分开配置。
 */

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { StorageObjectRecordMissingError, type StorageObjectRepository } from "./object-repository";

/** 适配器配置（未填写的字段按默认值解析） */
export interface S3Config {
  /** 服务端访问 MinIO/S3 的内部 endpoint，例如 http://minio:9000 */
  endpoint: string;
  /** 浏览器可达的预签名 endpoint，缺省复用内部 endpoint */
  presignEndpoint?: string;
  /** 区域，MinIO 场景可任意填写，缺省 us-east-1 */
  region?: string;
  /** bucket 名称 */
  bucket: string;
  accessKey: string;
  secretKey: string;
  /** 是否强制 path-style，缺省 true（MinIO 必须开启） */
  forcePathStyle?: boolean;
  /** 预签名默认有效期（秒），缺省 300 */
  presignExpiresIn?: number;
  /** SDK 最大重试次数，缺省 1（快速失败，避免故障注入下伪装成功） */
  maxAttempts?: number;
}

/** 解析后的完整配置 */
export interface ResolvedS3Config {
  endpoint: string;
  presignEndpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  forcePathStyle: boolean;
  presignExpiresIn: number;
  maxAttempts: number;
}

export interface UploadObjectInput {
  data: Buffer | Uint8Array;
  /** 用户原始文件名：只用于元数据与 key 中的安全化后缀 */
  originalName: string;
  contentType?: string;
  /** 业务前缀，例如 documents / knowledge / reports */
  prefix?: string;
  /** 业务引用类型 */
  refType?: string;
  /** 业务引用 ID */
  refId?: string;
  /** 额外对象元数据（键值都会做 ASCII 安全处理） */
  metadata?: Record<string, string>;
}

export interface StoredObject {
  id: string;
  bucket: string;
  key: string;
  originalName: string;
  contentType: string;
  size: number;
  sha256: string;
}

export interface ObjectHead {
  contentLength: number;
  contentType?: string;
  etag?: string;
  metadata: Record<string, string>;
}

export interface ObjectBody {
  body: Buffer;
  contentType?: string;
  contentLength: number;
}

export interface ListedObject {
  key: string;
  size: number;
  etag?: string;
}

/** S3 配置缺失或非法 */
export class S3ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "S3ConfigError";
  }
}

/** 对象不存在（HeadObject / GetObject 404） */
export class S3ObjectNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "S3ObjectNotFoundError";
  }
}

/** 预签名失败：调用方不得降级返回裸 key */
export class S3PresignError extends Error {
  readonly cause?: unknown;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "S3PresignError";
    this.cause = options?.cause;
  }
}

/** 上传失败或上传后校验/落库失败（含补偿删除语义） */
export class S3UploadError extends Error {
  readonly cause?: unknown;

  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "S3UploadError";
    this.cause = options?.cause;
  }
}

const DEFAULT_PRESIGN_EXPIRES_IN = 300;
const MAX_PRESIGN_EXPIRES_IN = 604800;
const DEFAULT_PREFIX = "objects";
const DEFAULT_CONTENT_TYPE = "application/octet-stream";

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  html: "text/html",
  xml: "application/xml",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};

function readEnvValue(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  return typeof value === "string" ? value.trim() : "";
}

function parseBooleanFlag(value: string, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.toLowerCase();
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  return fallback;
}

function parsePositiveInteger(value: string, field: string, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new S3ConfigError("S3 配置非法：" + field + " 必须为正整数");
  }
  return parsed;
}

function assertConfigured(value: string, field: string): string {
  if (!value) {
    throw new S3ConfigError("S3 配置缺失：" + field);
  }
  return value;
}

/** 从环境变量读取 S3 配置（缺失必填项直接抛 S3ConfigError） */
export function loadS3ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ResolvedS3Config {
  const endpoint = assertConfigured(readEnvValue(env, "S3_ENDPOINT"), "S3_ENDPOINT");
  const bucket = assertConfigured(readEnvValue(env, "S3_BUCKET"), "S3_BUCKET");
  const accessKey = assertConfigured(readEnvValue(env, "S3_ACCESS_KEY"), "S3_ACCESS_KEY");
  const secretKey = assertConfigured(readEnvValue(env, "S3_SECRET_KEY"), "S3_SECRET_KEY");
  const presignEndpoint = readEnvValue(env, "S3_PRESIGN_ENDPOINT") || endpoint;
  const region = readEnvValue(env, "S3_REGION") || "us-east-1";
  const forcePathStyle = parseBooleanFlag(readEnvValue(env, "S3_FORCE_PATH_STYLE"), true);
  const presignExpiresIn = normalizePresignExpiresIn(
    parsePositiveInteger(
      readEnvValue(env, "S3_PRESIGN_EXPIRES_IN"),
      "S3_PRESIGN_EXPIRES_IN",
      DEFAULT_PRESIGN_EXPIRES_IN,
    ),
  );
  const maxAttempts = parsePositiveInteger(readEnvValue(env, "S3_MAX_ATTEMPTS"), "S3_MAX_ATTEMPTS", 1);

  return { endpoint, presignEndpoint, region, bucket, accessKey, secretKey, forcePathStyle, presignExpiresIn, maxAttempts };
}

function normalizePresignExpiresIn(expiresIn: number): number {
  if (!Number.isInteger(expiresIn) || expiresIn <= 0 || expiresIn > MAX_PRESIGN_EXPIRES_IN) {
    throw new S3ConfigError(
      "S3 预签名有效期必须为 1-" + MAX_PRESIGN_EXPIRES_IN + " 秒的整数，当前为 " + String(expiresIn),
    );
  }
  return expiresIn;
}

/** 校验并补全配置默认值 */
export function resolveS3Config(config: S3Config): ResolvedS3Config {
  const endpoint = assertConfigured((config.endpoint ?? "").trim(), "S3_ENDPOINT");
  const bucket = assertConfigured((config.bucket ?? "").trim(), "S3_BUCKET");
  const accessKey = assertConfigured((config.accessKey ?? "").trim(), "S3_ACCESS_KEY");
  const secretKey = assertConfigured((config.secretKey ?? "").trim(), "S3_SECRET_KEY");
  return {
    endpoint,
    presignEndpoint: (config.presignEndpoint ?? "").trim() || endpoint,
    region: (config.region ?? "").trim() || "us-east-1",
    bucket,
    accessKey,
    secretKey,
    forcePathStyle: config.forcePathStyle ?? true,
    presignExpiresIn: normalizePresignExpiresIn(config.presignExpiresIn ?? DEFAULT_PRESIGN_EXPIRES_IN),
    maxAttempts: config.maxAttempts ?? 1,
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function sha256Hex(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function sanitizePathSegment(segment: string): string {
  return segment
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
}

function sanitizePrefix(prefix?: string): string {
  const segments = (prefix ?? "")
    .split("/")
    .map((segment) => sanitizePathSegment(segment))
    .filter((segment) => segment.length > 0);
  if (segments.length === 0) return DEFAULT_PREFIX;
  return segments.join("/").slice(0, 200);
}

/**
 * 生成服务端对象 key：业务前缀/uuid/安全化文件名。
 * 用户原始文件名可能是非 ASCII 或含路径分隔符，这里只保留 ASCII 安全字符，
 * 原始文件名仍由调用方作为 storage_objects.original_name 与对象元数据保存。
 */
export function buildObjectKey(prefix: string | undefined, originalName: string): string {
  const safePrefix = sanitizePrefix(prefix);
  const baseName = (originalName.split(/[\\/]/).pop() ?? originalName).trim();
  const dotIndex = baseName.lastIndexOf(".");
  const rawStem = dotIndex > 0 ? baseName.slice(0, dotIndex) : baseName;
  const rawExtension = dotIndex > 0 ? baseName.slice(dotIndex + 1) : "";
  const stem = sanitizePathSegment(rawStem).slice(0, 80) || "file";
  const extension = rawExtension.replace(/[^A-Za-z0-9]/g, "").slice(0, 10);
  return safePrefix + "/" + randomUUID() + "/" + stem + (extension ? "." + extension : "");
}

/** 根据扩展名猜测 Content-Type */
export function guessContentType(originalName: string): string {
  const dotIndex = originalName.lastIndexOf(".");
  if (dotIndex < 0) return DEFAULT_CONTENT_TYPE;
  const extension = originalName.slice(dotIndex + 1).toLowerCase();
  return CONTENT_TYPE_BY_EXTENSION[extension] ?? DEFAULT_CONTENT_TYPE;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) => {
    return "%" + character.charCodeAt(0).toString(16).toUpperCase();
  });
}

function toAmzDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function hmacSha256(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value, "utf8").digest();
}

function sha256HexOfString(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export interface PresignGetUrlOptions {
  endpoint: string;
  bucket: string;
  key: string;
  region: string;
  accessKey: string;
  secretKey: string;
  forcePathStyle: boolean;
  expiresIn: number;
  /** 可注入当前时间，便于测试签名时间戳 */
  now?: Date;
}

/**
 * 手工实现 SigV4 query 预签名（GET）。
 *
 * 依赖中只安装了 @aws-sdk/client-s3 与 @aws-sdk/lib-storage，没有 s3-request-presigner，
 * 因此按 AWS SigV4 规范直接生成预签名 URL；内部 endpoint 与浏览器可达的 presign endpoint 分离。
 */
export function buildPresignedGetUrl(options: PresignGetUrlOptions): string {
  if (!options.accessKey || !options.secretKey) {
    throw new S3ConfigError("预签名需要 S3_ACCESS_KEY 与 S3_SECRET_KEY");
  }
  normalizePresignExpiresIn(options.expiresIn);

  const endpointUrl = new URL(options.endpoint);
  const basePath = endpointUrl.pathname.replace(/\/+$/, "");
  const keyPath = options.key
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/");
  if (!keyPath) {
    throw new S3ConfigError("预签名需要非空对象 key");
  }

  let canonicalPath: string;
  let hostHeader: string;
  if (options.forcePathStyle) {
    canonicalPath =
      basePath + "/" + encodeRfc3986(options.bucket) + "/" + keyPath;
    hostHeader = endpointUrl.host;
  } else {
    canonicalPath = basePath + "/" + keyPath;
    hostHeader = options.bucket + "." + endpointUrl.host;
  }

  const now = options.now ?? new Date();
  const amzDate = toAmzDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = dateStamp + "/" + options.region + "/s3/aws4_request";
  const signedHeaders = "host";

  const queryParameters: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", options.accessKey + "/" + credentialScope],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(options.expiresIn)],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];
  const canonicalQueryString = queryParameters
    .map(([name, value]) => encodeRfc3986(name) + "=" + encodeRfc3986(value))
    .join("&");

  const canonicalHeaders = "host:" + hostHeader + "\n";
  const payloadHash = "UNSIGNED-PAYLOAD";
  const canonicalRequest = [
    "GET",
    canonicalPath,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256HexOfString(canonicalRequest),
  ].join("\n");

  const dateKey = hmacSha256("AWS4" + options.secretKey, dateStamp);
  const regionKey = hmacSha256(dateKey, options.region);
  const serviceKey = hmacSha256(regionKey, "s3");
  const signingKey = hmacSha256(serviceKey, "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");

  const finalQuery = canonicalQueryString + "&X-Amz-Signature=" + signature;
  return endpointUrl.protocol + "//" + hostHeader + canonicalPath + "?" + finalQuery;
}

/** 服务端 S3 对象存储适配器 */
export class S3ObjectStorage {
  private readonly config: ResolvedS3Config;
  private readonly client: S3Client;
  private readonly repository?: StorageObjectRepository;

  constructor(config: S3Config, repository?: StorageObjectRepository) {
    this.config = resolveS3Config(config);
    this.repository = repository;
    this.client = new S3Client({
      endpoint: this.config.endpoint,
      region: this.config.region,
      forcePathStyle: this.config.forcePathStyle,
      credentials: {
        accessKeyId: this.config.accessKey,
        secretAccessKey: this.config.secretKey,
      },
      maxAttempts: this.config.maxAttempts,
    });
  }

  get bucket(): string {
    return this.config.bucket;
  }

  /**
   * 上传对象：生成 key -> 计算 SHA-256 -> PutObject -> HeadObject 校验 -> 写 storage_objects。
   * 任何一步失败都抛错；已上传但后续失败时补偿删除对象，避免留下孤儿对象。
   */
  async uploadObject(input: UploadObjectInput): Promise<StoredObject> {
    const data = Buffer.isBuffer(input.data) ? input.data : Buffer.from(input.data);
    if (data.length === 0) {
      throw new S3UploadError("S3 上传失败：不允许上传空文件");
    }
    const key = buildObjectKey(input.prefix, input.originalName);
    const contentType = input.contentType || guessContentType(input.originalName);
    const sha256 = sha256Hex(data);
    const metadata: Record<string, string> = {
      ...(input.metadata ?? {}),
      sha256,
      "original-name": encodeURIComponent(input.originalName),
    };

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.config.bucket,
          Key: key,
          Body: data,
          ContentType: contentType,
          Metadata: metadata,
        }),
      );
    } catch (error) {
      throw new S3UploadError(
        "S3 上传失败（key=" + key + "）：" + errorMessage(error),
        { cause: error },
      );
    }

    try {
      const head = await this.headObject(key);
      if (head.contentLength !== data.length) {
        throw new S3UploadError(
          "S3 上传校验失败（key=" +
            key +
            "）：对象大小 " +
            String(head.contentLength) +
            " 与本地 " +
            String(data.length) +
            " 不一致",
        );
      }
    } catch (error) {
      await this.tryDeleteObject(key);
      if (error instanceof S3UploadError) throw error;
      throw new S3UploadError(
        "S3 上传校验失败（key=" + key + "）：" + errorMessage(error),
        { cause: error },
      );
    }

    const stored: StoredObject = {
      id: randomUUID(),
      bucket: this.config.bucket,
      key,
      originalName: input.originalName,
      contentType,
      size: data.length,
      sha256,
    };

    if (this.repository) {
      try {
        const record = await this.repository.upsert({
          id: stored.id,
          bucket: stored.bucket,
          key: stored.key,
          originalName: stored.originalName,
          contentType: stored.contentType,
          size: stored.size,
          sha256: stored.sha256,
          status: "active",
          refType: input.refType,
          refId: input.refId,
        });
        stored.id = record.id;
      } catch (error) {
        await this.tryDeleteObject(key);
        throw new S3UploadError(
          "storage_objects 写入失败（key=" + key + "）：" + errorMessage(error),
          { cause: error },
        );
      }
    }

    return stored;
  }

  /** 读取对象内容；对象不存在时抛 S3ObjectNotFoundError */
  async getObject(key: string): Promise<ObjectBody> {
    try {
      const output = await this.client.send(
        new GetObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
      const body = await this.collectBody(output.Body);
      return {
        body,
        contentType: output.ContentType,
        contentLength: Number(output.ContentLength ?? body.length),
      };
    } catch (error) {
      throw this.mapObjectError(error, key, "读取");
    }
  }

  /** HeadObject；对象不存在时抛 S3ObjectNotFoundError */
  async headObject(key: string): Promise<ObjectHead> {
    try {
      const output = await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucket, Key: key }),
      );
      return {
        contentLength: Number(output.ContentLength ?? 0),
        contentType: output.ContentType,
        etag: output.ETag,
        metadata: (output.Metadata ?? {}) as Record<string, string>,
      };
    } catch (error) {
      throw this.mapObjectError(error, key, "检查");
    }
  }

  /** 判断对象是否存在；非 404 错误仍然抛出 */
  async objectExists(key: string): Promise<boolean> {
    try {
      await this.headObject(key);
      return true;
    } catch (error) {
      if (error instanceof S3ObjectNotFoundError) return false;
      throw error;
    }
  }

  /**
   * 删除对象并写墓碑：物理对象删除是幂等的；storage_objects 记录改为 deleted 保留。
   * 记录缺失说明对象不是本适配器上传的，忽略记录缺失但仍完成物理删除。
   */
  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
    if (!this.repository) return;
    try {
      await this.repository.markDeleted(this.config.bucket, key);
    } catch (error) {
      if (error instanceof StorageObjectRecordMissingError) return;
      throw error;
    }
  }

  /** 仅标记待删除（不物理删除对象），由清理任务后续处理 */
  async markPendingDelete(key: string): Promise<void> {
    if (!this.repository) {
      throw new Error("未配置 StorageObjectRepository，无法标记 pending_delete");
    }
    await this.repository.markPendingDelete(this.config.bucket, key);
  }

  /** 签发短时效 GET 预签名 URL；失败必须抛错，禁止返回裸 key */
  async presignGet(key: string, expiresIn?: number): Promise<string> {
    const ttl = normalizePresignExpiresIn(expiresIn ?? this.config.presignExpiresIn);
    try {
      return buildPresignedGetUrl({
        endpoint: this.config.presignEndpoint,
        bucket: this.config.bucket,
        key,
        region: this.config.region,
        accessKey: this.config.accessKey,
        secretKey: this.config.secretKey,
        forcePathStyle: this.config.forcePathStyle,
        expiresIn: ttl,
      });
    } catch (error) {
      throw new S3PresignError(
        "生成预签名 URL 失败（key=" + key + "）：" + errorMessage(error),
        { cause: error },
      );
    }
  }

  /** 按前缀列出对象 */
  async listObjects(options: { prefix?: string; maxKeys?: number } = {}): Promise<ListedObject[]> {
    const output = await this.client.send(
      new ListObjectsV2Command({
        Bucket: this.config.bucket,
        Prefix: options.prefix,
        MaxKeys: options.maxKeys,
      }),
    );
    return (output.Contents ?? [])
      .filter((item) => typeof item.Key === "string" && item.Key.length > 0)
      .map((item) => ({
        key: item.Key as string,
        size: Number(item.Size ?? 0),
        etag: item.ETag,
      }));
  }

  private async collectBody(body: unknown): Promise<Buffer> {
    if (!body) return Buffer.alloc(0);
    const withHelper = body as { transformToByteArray?: () => Promise<Uint8Array> };
    if (typeof withHelper.transformToByteArray === "function") {
      return Buffer.from(await withHelper.transformToByteArray());
    }
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  private async tryDeleteObject(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
    } catch {
      // 补偿删除失败不覆盖原始错误；对象会由对账任务清理
    }
  }

  private mapObjectError(error: unknown, key: string, action: string): Error {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    const name = (error as { name?: string })?.name ?? "";
    if (status === 404 || name === "NoSuchKey" || name === "NotFound") {
      return new S3ObjectNotFoundError("对象不存在（" + action + " key=" + key + "）");
    }
    return new Error("S3 " + action + "失败（key=" + key + "）：" + errorMessage(error));
  }
}
