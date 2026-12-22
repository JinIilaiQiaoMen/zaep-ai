/**
 * 服务端对象存储统一出口
 *
 * - S3ObjectStorage：S3/MinIO 适配器（上传/读取/删除/HeadObject/短时效预签名/列表）
 * - StorageObjectRepository：storage_objects 元数据仓库（幂等 upsert + tombstone）
 * - 临时文件：解析需要路径时只写 os.tmpdir() 并在 finally 清理
 * - 业务引用：storage_objects.business_ref 保存 document / knowledge-document 等引用
 */

export * from "./s3-client";
export * from "./object-repository";
export * from "./temp-files";

import { S3ObjectStorage, loadS3ConfigFromEnv, type StoredObject } from "./s3-client";
import {
  createDefaultStorageObjectRepository,
  type StorageObjectRecord,
  type StorageObjectRepository,
} from "./object-repository";

/**
 * 从环境变量创建默认 S3 适配器。
 * 配置了 DATABASE_URL 时同时挂载 storage_objects 仓库；未配置时只做对象存储操作。
 */
export function createS3ObjectStorageFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  repository: StorageObjectRepository | undefined = createDefaultStorageObjectRepository(),
): S3ObjectStorage {
  return new S3ObjectStorage(loadS3ConfigFromEnv(env), repository);
}

/** 业务记录引用 S3 对象时使用的稳定 URI（不是公开下载地址，仅内部引用） */
export function toStorageUri(bucket: string, key: string): string {
  return "s3://" + bucket + "/" + key;
}

/**
 * 上传完成、业务记录落库后，把业务引用写回 storage_objects。
 *
 * 必须在业务记录创建成功之后调用：refId 使用业务表主键。
 * 数据库不可用或记录写入失败直接抛错，由路由补偿删除对象并返回 5xx。
 */
export async function attachStorageBusinessRef(
  stored: StoredObject,
  refType: string,
  refId: string,
): Promise<StorageObjectRecord> {
  const type = (refType ?? "").trim();
  const id = (refId ?? "").trim();
  if (!type || !id) {
    throw new Error("业务引用必须同时提供 refType 与 refId");
  }
  const repository = createDefaultStorageObjectRepository();
  if (!repository) {
    throw new Error("未配置 DATABASE_URL，无法写入 storage_objects 业务引用");
  }
  return repository.upsert({
    id: stored.id,
    bucket: stored.bucket,
    key: stored.key,
    originalName: stored.originalName,
    contentType: stored.contentType,
    size: stored.size,
    sha256: stored.sha256,
    status: "active",
    refType: type,
    refId: id,
  });
}

/**
 * 补偿删除：业务落库失败时删除已上传对象并写 tombstone。
 * 补偿失败不覆盖原始错误（对象交由对账任务清理），仅记录日志。
 */
export async function rollbackStoredObject(
  storage: S3ObjectStorage,
  key: string,
): Promise<void> {
  try {
    await storage.deleteObject(key);
  } catch (error) {
    console.error(
      "[storage] 补偿删除对象失败，等待对账清理：",
      key,
      error instanceof Error ? error.message : String(error),
    );
  }
}
