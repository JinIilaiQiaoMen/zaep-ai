/**
 * S3/MinIO 上传与下载校验（仅 apply/verify 且未使用 --skip-s3 时加载）
 *
 * 约束（与 p5 S3 适配器语义一致）：
 *  - 上传后必须 HeadObject 校验大小；
 *  - SHA-256 由调用方计算并随对象元数据写入；
 *  - 失败必须抛错，禁止返回假成功；
 *  - 本机无法拉取 MinIO 镜像，集成测试统一 --skip-s3，未验证项会在报告中明确标注。
 */

import { createHash } from 'node:crypto';

const DEFAULT_BUCKET = 'zaep';
const DEFAULT_REGION = 'us-east-1';

const CONTENT_TYPE_BY_EXTENSION = {
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  html: 'text/html',
  xml: 'application/xml',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
};

export class S3ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'S3ConfigError';
  }
}

export function guessContentType(fileName) {
  const dotIndex = String(fileName).lastIndexOf('.');
  if (dotIndex < 0) return 'application/octet-stream';
  return CONTENT_TYPE_BY_EXTENSION[String(fileName).slice(dotIndex + 1).toLowerCase()] ?? 'application/octet-stream';
}

/** 读取 S3 配置；缺失必填项直接抛错（错误信息只列变量名，不包含密钥值） */
export function loadS3Config(env = process.env, overrides = {}) {
  const endpoint = String(overrides.endpoint ?? env.S3_ENDPOINT ?? '').trim();
  const bucket = String(overrides.bucket ?? env.S3_BUCKET ?? DEFAULT_BUCKET).trim();
  const accessKey = String(overrides.accessKey ?? env.S3_ACCESS_KEY ?? '').trim();
  const secretKey = String(overrides.secretKey ?? env.S3_SECRET_KEY ?? '').trim();
  const region = String(overrides.region ?? env.S3_REGION ?? DEFAULT_REGION).trim() || DEFAULT_REGION;
  const forcePathStyle = String(overrides.forcePathStyle ?? env.S3_FORCE_PATH_STYLE ?? 'true').toLowerCase() !== 'false';
  const missing = [];
  if (!endpoint) missing.push('S3_ENDPOINT');
  if (!accessKey) missing.push('S3_ACCESS_KEY');
  if (!secretKey) missing.push('S3_SECRET_KEY');
  if (missing.length > 0) {
    throw new S3ConfigError('S3 配置缺失：' + missing.join(', ') + '（如本机无 S3/MinIO，请使用 --skip-s3）');
  }
  return { endpoint, bucket, accessKey, secretKey, region, forcePathStyle };
}

async function loadSdk() {
  try {
    return await import('@aws-sdk/client-s3');
  } catch (error) {
    throw new S3ConfigError('未安装 @aws-sdk/client-s3，无法执行 S3 上传：' + String(error));
  }
}

/** 上传对象并做 HeadObject 大小校验；返回 {bucket,key,size,sha256} */
export async function uploadObject({ config, key, data, originalName, sha256 }) {
  const sdk = await loadSdk();
  const client = new sdk.S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    maxAttempts: 1,
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  });
  const contentType = guessContentType(originalName);
  try {
    await client.send(
      new sdk.PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        Metadata: { sha256, 'original-name': encodeURIComponent(originalName) },
      }),
    );
    const head = await client.send(new sdk.HeadObjectCommand({ Bucket: config.bucket, Key: key }));
    if (Number(head.ContentLength) !== data.length) {
      throw new Error('S3 上传校验失败：对象大小 ' + String(head.ContentLength) + ' 与本地 ' + data.length + ' 不一致');
    }
    return { bucket: config.bucket, key, size: data.length, sha256 };
  } catch (error) {
    // 失败时补偿删除，避免留下孤儿对象
    try {
      await client.send(new sdk.DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    } catch {
      // 补偿删除失败由对账任务处理
    }
    throw error;
  } finally {
    client.destroy?.();
  }
}

/** 删除对象（回滚补偿用，尽力而为） */
export async function tryDeleteObject({ config, key }) {
  try {
    const sdk = await loadSdk();
    const client = new sdk.S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: config.forcePathStyle,
      maxAttempts: 1,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    });
    try {
      await client.send(new sdk.DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    } finally {
      client.destroy?.();
    }
    return true;
  } catch {
    return false;
  }
}

/** 下载对象并返回 SHA-256 与大小（verify 用） */
export async function hashObject({ config, key }) {
  const sdk = await loadSdk();
  const client = new sdk.S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    maxAttempts: 1,
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  });
  try {
    const response = await client.send(new sdk.GetObjectCommand({ Bucket: config.bucket, Key: key }));
    const chunks = [];
    for await (const chunk of response.Body) chunks.push(Buffer.from(chunk));
    const buffer = Buffer.concat(chunks);
    return { sha256: createHash('sha256').update(buffer).digest('hex'), size: buffer.length };
  } finally {
    client.destroy?.();
  }
}
